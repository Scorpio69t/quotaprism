#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use prism_app::AccountService;
use prism_core::{
    AccountDetail, AccountSummary, AddAccountInput, Overview, ProviderSummary, PublicError,
    RefreshStatus, UpdateAccountInput,
};
use prism_security::KeyringSecretStore;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, PhysicalPosition, PhysicalSize, State, WindowEvent,
};

struct PanelState {
    pinned: AtomicBool,
}

struct AccountAppState(Arc<AccountService>);

fn public_error(error: impl std::fmt::Display) -> PublicError {
    PublicError {
        code: "window_error".into(),
        message: error.to_string(),
    }
}

#[tauri::command]
async fn get_overview(state: State<'_, AccountAppState>) -> Result<Overview, PublicError> {
    let service = state.0.clone();
    tauri::async_runtime::spawn_blocking(move || service.get_overview())
        .await
        .map_err(|_| worker_error())?
}

#[tauri::command]
fn get_refresh_status(state: State<'_, AccountAppState>) -> Result<RefreshStatus, PublicError> {
    Ok(state.0.refresh_status())
}

#[tauri::command]
async fn refresh(app: tauri::AppHandle) -> Result<(), PublicError> {
    let service = app.state::<AccountAppState>().0.clone();
    let worker = service.clone();
    let notifier = app.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        worker.refresh_accounts_with_status(|status| {
            notifier
                .emit("refresh://state", status)
                .map_err(public_error)
        })
    })
    .await
    .map_err(|_| worker_error())?;
    app.emit("refresh://state", service.refresh_status())
        .map_err(public_error)?;
    app.emit("quota://updated", ()).map_err(public_error)?;
    result.map(|_| ())
}

#[tauri::command]
fn list_providers(state: State<'_, AccountAppState>) -> Result<Vec<ProviderSummary>, PublicError> {
    Ok(state.0.list_providers())
}

#[tauri::command]
fn list_accounts(state: State<'_, AccountAppState>) -> Result<Vec<AccountSummary>, PublicError> {
    state.0.list_accounts()
}

#[tauri::command]
fn get_account(
    state: State<'_, AccountAppState>,
    account_id: String,
) -> Result<AccountDetail, PublicError> {
    state.0.get_account(&account_id)
}

#[tauri::command]
fn add_account(
    app: tauri::AppHandle,
    state: State<'_, AccountAppState>,
    input: AddAccountInput,
) -> Result<AccountSummary, PublicError> {
    let result = state.0.add_account(input);
    if result.is_ok() {
        app.emit("accounts://changed", ()).map_err(public_error)?;
    }
    result
}

#[tauri::command]
async fn connect_openrouter(
    app: tauri::AppHandle,
    state: State<'_, AccountAppState>,
    alias: String,
    api_key: String,
) -> Result<AccountSummary, PublicError> {
    connect_credentialed(app, state.0.clone(), "openrouter", alias, api_key).await
}

#[tauri::command]
async fn connect_deepseek(
    app: tauri::AppHandle,
    state: State<'_, AccountAppState>,
    alias: String,
    api_key: String,
) -> Result<AccountSummary, PublicError> {
    connect_credentialed(app, state.0.clone(), "deepseek", alias, api_key).await
}

async fn connect_credentialed(
    app: tauri::AppHandle,
    service: Arc<AccountService>,
    provider_id: &'static str,
    alias: String,
    api_key: String,
) -> Result<AccountSummary, PublicError> {
    let result = tauri::async_runtime::spawn_blocking(move || {
        service.connect_credentialed(provider_id, alias, api_key)
    })
    .await
    .map_err(|_| worker_error())?;
    if result.is_ok() {
        app.emit("accounts://changed", ())
            .map_err(|_| PublicError {
                code: "event_error".into(),
                message:
                    "Account was connected, but views could not be notified; reload the window"
                        .into(),
            })?;
    }
    result
}

#[tauri::command]
fn update_account(
    app: tauri::AppHandle,
    state: State<'_, AccountAppState>,
    account_id: String,
    input: UpdateAccountInput,
) -> Result<AccountSummary, PublicError> {
    let result = state.0.update_account(&account_id, input);
    if result.is_ok() {
        app.emit("accounts://changed", ()).map_err(public_error)?;
    }
    result
}

#[tauri::command]
async fn remove_account(
    app: tauri::AppHandle,
    state: State<'_, AccountAppState>,
    account_id: String,
) -> Result<bool, PublicError> {
    let service = state.0.clone();
    let result = tauri::async_runtime::spawn_blocking(move || service.remove_account(&account_id))
        .await
        .map_err(|_| worker_error())?;
    if result.is_ok() {
        app.emit("accounts://changed", ())
            .map_err(|_| PublicError {
                code: "event_error".into(),
                message: "Account was removed, but views could not be notified; reload the window"
                    .into(),
            })?;
    }
    result
}

#[tauri::command]
async fn load_demo(
    app: tauri::AppHandle,
    state: State<'_, AccountAppState>,
) -> Result<Overview, PublicError> {
    demo_command(app, state.0.clone(), |service| service.load_demo()).await
}

#[tauri::command]
async fn remove_demo(
    app: tauri::AppHandle,
    state: State<'_, AccountAppState>,
) -> Result<Overview, PublicError> {
    demo_command(app, state.0.clone(), |service| service.remove_demo()).await
}

async fn demo_command(
    app: tauri::AppHandle,
    service: Arc<AccountService>,
    operation: impl FnOnce(&AccountService) -> Result<Overview, PublicError> + Send + 'static,
) -> Result<Overview, PublicError> {
    let result = tauri::async_runtime::spawn_blocking(move || operation(&service))
        .await
        .map_err(|_| worker_error())?;
    if result.is_ok() {
        app.emit("accounts://changed", ())
            .map_err(|_| PublicError {
                code: "event_error".into(),
                message: "Demo data changed, but views could not be notified; reload the window"
                    .into(),
            })?;
    }
    result
}

fn worker_error() -> PublicError {
    PublicError {
        code: "worker_error".into(),
        message: "The background operation could not complete".into(),
    }
}

#[tauri::command]
fn set_panel_pinned(state: State<'_, PanelState>, pinned: bool) {
    state.pinned.store(pinned, Ordering::SeqCst);
}

#[tauri::command]
fn hide_panel(app: tauri::AppHandle) -> Result<(), PublicError> {
    window(&app, "panel")?.hide().map_err(public_error)
}

#[tauri::command]
fn show_dashboard(app: tauri::AppHandle) -> Result<(), PublicError> {
    window(&app, "panel")?.hide().map_err(public_error)?;
    let main = window(&app, "main")?;
    main.show().map_err(public_error)?;
    main.unminimize().map_err(public_error)?;
    main.set_focus().map_err(public_error)
}

fn window(app: &tauri::AppHandle, label: &str) -> Result<tauri::WebviewWindow, PublicError> {
    app.get_webview_window(label)
        .ok_or_else(|| public_error(format!("Window '{label}' is unavailable")))
}

fn toggle_panel(
    app: &tauri::AppHandle,
    position: PhysicalPosition<f64>,
) -> Result<(), PublicError> {
    let panel = window(app, "panel")?;
    if panel.is_visible().map_err(public_error)? {
        return panel.hide().map_err(public_error);
    }
    let monitors = panel.available_monitors().map_err(public_error)?;
    let monitor = monitors
        .iter()
        .find(|monitor| {
            let origin = monitor.position();
            let size = monitor.size();
            position.x >= f64::from(origin.x)
                && position.y >= f64::from(origin.y)
                && position.x < f64::from(origin.x) + f64::from(size.width)
                && position.y < f64::from(origin.y) + f64::from(size.height)
        })
        .ok_or_else(|| public_error("No monitor found for the tray"))?;
    let area = monitor.work_area();
    let scale = monitor.scale_factor();
    let width = (400.0 * scale).round().min(f64::from(area.size.width)) as u32;
    let height = (580.0 * scale).round().min(f64::from(area.size.height)) as u32;
    let left = area.position.x;
    let top = area.position.y;
    let right = left + area.size.width as i32;
    let bottom = top + area.size.height as i32;
    let (x, y) = panel_position(
        (left, top, right, bottom),
        (width as i32, height as i32),
        (position.x as i32, position.y as i32),
    );
    panel
        .set_size(PhysicalSize::new(width, height))
        .map_err(public_error)?;
    panel
        .set_position(PhysicalPosition::new(x, y))
        .map_err(public_error)?;
    panel.show().map_err(public_error)?;
    panel.set_focus().map_err(public_error)
}

fn panel_position(
    (left, top, right, bottom): (i32, i32, i32, i32),
    (width, height): (i32, i32),
    (x, y): (i32, i32),
) -> (i32, i32) {
    let centered_x = (x - width / 2).clamp(left, right - width);
    let centered_y = (y - height / 2).clamp(top, bottom - height);
    let distances = [
        (x - left).abs(),
        (x - right).abs(),
        (y - top).abs(),
        (y - bottom).abs(),
    ];
    let nearest = distances
        .iter()
        .enumerate()
        .min_by_key(|(_, distance)| *distance)
        .map(|(index, _)| index);
    match nearest {
        Some(0) => (left, centered_y),
        Some(1) => (right - width, centered_y),
        Some(2) => (centered_x, top),
        _ => (centered_x, bottom - height),
    }
}

fn log_result(result: Result<(), PublicError>) {
    if let Err(error) = result {
        eprintln!("{error}");
    }
}

fn main() {
    let result = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            log_result(show_dashboard(app.clone()));
        }))
        .manage(PanelState {
            pinned: AtomicBool::new(false),
        })
        .invoke_handler(tauri::generate_handler![
            get_overview,
            refresh,
            get_refresh_status,
            list_providers,
            list_accounts,
            get_account,
            add_account,
            connect_openrouter,
            connect_deepseek,
            update_account,
            remove_account,
            load_demo,
            remove_demo,
            set_panel_pinned,
            hide_panel,
            show_dashboard
        ])
        .on_window_event(|window, event| match event {
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                if let Err(error) = window.hide() {
                    eprintln!("Failed to hide window: {error}");
                }
            }
            WindowEvent::Focused(false)
                if window.label() == "panel"
                    && !window.state::<PanelState>().pinned.load(Ordering::SeqCst) =>
            {
                if let Err(error) = window.hide() {
                    eprintln!("Failed to hide panel: {error}");
                }
            }
            _ => {}
        })
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .map_err(|error| error.to_string())?;
            std::fs::create_dir_all(&data_dir).map_err(|error| error.to_string())?;
            let database = data_dir.join("quotaprism.sqlite");
            let secrets =
                Arc::new(KeyringSecretStore::new("QuotaPrism").map_err(|error| error.to_string())?);
            let service =
                AccountService::open(&database, secrets).map_err(|error| error.to_string())?;
            app.manage(AccountAppState(Arc::new(service)));
            let open = MenuItem::with_id(app, "open", "Open dashboard", true, None::<&str>)?;
            let refresh_item =
                MenuItem::with_id(app, "refresh", "Refresh accounts", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &refresh_item, &quit])?;
            let icon = app
                .default_window_icon()
                .cloned()
                .ok_or("Missing application icon")?;
            TrayIconBuilder::new()
                .icon(icon)
                .tooltip("QuotaPrism")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "open" => log_result(show_dashboard(app.clone())),
                    "refresh" => {
                        let app = app.clone();
                        tauri::async_runtime::spawn(async move {
                            log_result(refresh(app).await);
                        });
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        position,
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        log_result(toggle_panel(tray.app_handle(), position));
                    }
                })
                .build(app)?;
            Ok(())
        })
        .run(tauri::generate_context!());
    if let Err(error) = result {
        eprintln!("Failed to run QuotaPrism: {error}");
        std::process::exit(1);
    }
}

#[cfg(test)]
mod tests {
    use super::panel_position;

    #[test]
    fn panel_anchors_to_each_taskbar_edge_and_stays_in_work_area() {
        let area = (0, 0, 1920, 1040);
        assert_eq!(panel_position(area, (400, 580), (1800, 1060)), (1520, 460));
        assert_eq!(panel_position(area, (400, 580), (960, -20)), (760, 0));
        assert_eq!(panel_position(area, (400, 580), (-20, 500)), (0, 210));
        assert_eq!(panel_position(area, (400, 580), (1940, 500)), (1520, 210));
    }
}
