#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use chrono::{Local, Timelike};
use prism_app::AccountService;
use prism_core::{
    AccountDetail, AccountSnapshot, AccountSummary, AddAccountInput, AppSettings, Overview,
    ProviderSummary, PublicError, RefreshStatus, SourceKind, UpdateAccountInput,
};
use prism_security::KeyringSecretStore;
use std::sync::{
    atomic::{AtomicBool, AtomicU64, Ordering},
    Arc,
};
use std::time::{Duration, Instant};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent, TrayIconId},
    Emitter, Manager, PhysicalPosition, PhysicalSize, State, WindowEvent,
};
use tauri_plugin_notification::NotificationExt;

const TRAY_ID: &str = "quotaprism";

struct PanelState {
    pinned: AtomicBool,
    hover_generation: AtomicU64,
}

struct AccountAppState(Arc<AccountService>);

struct TrayMenuState {
    open: MenuItem<tauri::Wry>,
    refresh: MenuItem<tauri::Wry>,
    quit: MenuItem<tauri::Wry>,
}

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
fn get_settings(state: State<'_, AccountAppState>) -> AppSettings {
    state.0.settings()
}

#[tauri::command]
fn update_settings(
    app: tauri::AppHandle,
    state: State<'_, AccountAppState>,
    settings: AppSettings,
) -> Result<AppSettings, PublicError> {
    let saved = state.0.update_settings(settings)?;
    app.emit("settings://changed", &saved)
        .map_err(public_error)?;
    apply_tray_language(&app, &saved.language);
    refresh_tray_tooltip(&app, &state.0);
    Ok(saved)
}

#[tauri::command]
async fn refresh(app: tauri::AppHandle) -> Result<(), PublicError> {
    let service = app.state::<AccountAppState>().0.clone();
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || perform_refresh(&handle, service.as_ref(), None))
        .await
        .map_err(|_| worker_error())?
}

#[tauri::command]
async fn refresh_account(
    app: tauri::AppHandle,
    state: State<'_, AccountAppState>,
    account_id: String,
) -> Result<(), PublicError> {
    let service = state.0.clone();
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        perform_refresh(&handle, service.as_ref(), Some(&account_id))
    })
    .await
    .map_err(|_| worker_error())?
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
    let worker = service.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        worker.connect_credentialed(provider_id, alias, api_key)
    })
    .await
    .map_err(|_| worker_error())?;
    if result.is_ok() {
        refresh_tray_tooltip(&app, service.as_ref());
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
    let worker = service.clone();
    let result = tauri::async_runtime::spawn_blocking(move || worker.remove_account(&account_id))
        .await
        .map_err(|_| worker_error())?;
    if result.is_ok() {
        refresh_tray_tooltip(&app, service.as_ref());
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
    let worker = service.clone();
    let result = tauri::async_runtime::spawn_blocking(move || operation(&worker))
        .await
        .map_err(|_| worker_error())?;
    if result.is_ok() {
        refresh_tray_tooltip(&app, service.as_ref());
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
    bump_hover_generation(&app);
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

#[tauri::command]
fn open_main_view(app: tauri::AppHandle, view: String) -> Result<(), PublicError> {
    if !matches!(view.as_str(), "overview" | "settings" | "connect") {
        return Err(PublicError {
            code: "invalid_view".into(),
            message: "Unknown main window view".into(),
        });
    }
    show_dashboard(app.clone())?;
    app.emit_to("main", "navigate://view", view)
        .map_err(public_error)
}

fn window(app: &tauri::AppHandle, label: &str) -> Result<tauri::WebviewWindow, PublicError> {
    app.get_webview_window(label)
        .ok_or_else(|| public_error(format!("Window '{label}' is unavailable")))
}

fn bump_hover_generation(app: &tauri::AppHandle) {
    if let Some(state) = app.try_state::<PanelState>() {
        state.hover_generation.fetch_add(1, Ordering::SeqCst);
    }
}

fn show_panel(
    app: &tauri::AppHandle,
    position: PhysicalPosition<f64>,
    focus: bool,
) -> Result<tauri::WebviewWindow, PublicError> {
    let panel = window(app, "panel")?;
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
    if focus {
        panel.set_focus().map_err(public_error)?;
    }
    Ok(panel)
}

fn toggle_panel(
    app: &tauri::AppHandle,
    position: PhysicalPosition<f64>,
) -> Result<(), PublicError> {
    bump_hover_generation(app);
    let panel = window(app, "panel")?;
    if panel.is_visible().map_err(public_error)? {
        // A hover-opened panel has not taken focus yet; the first click keeps
        // it open (and makes it keyboard-usable) instead of dismissing it.
        if !panel.is_focused().map_err(public_error)? {
            return panel.set_focus().map_err(public_error);
        }
        return panel.hide().map_err(public_error);
    }
    show_panel(app, position, true).map(|_| ())
}

/// Hovering the tray icon opens the panel without stealing focus (after a
/// short dwell so sweeping across the tray does not flash windows). A watcher
/// keeps it open while the pointer is on the icon or inside the panel, and
/// hides it once the pointer has been elsewhere for a moment. Clicking into
/// the panel focuses it; from then on the normal focus-loss rule hides it.
fn schedule_hover_open(
    app: tauri::AppHandle,
    position: PhysicalPosition<f64>,
    icon_rect: tauri::Rect,
) {
    let generation = app
        .state::<PanelState>()
        .hover_generation
        .fetch_add(1, Ordering::SeqCst)
        + 1;
    let _ = std::thread::Builder::new()
        .name("tray-hover-open".into())
        .spawn(move || {
            std::thread::sleep(Duration::from_millis(180));
            if app
                .state::<PanelState>()
                .hover_generation
                .load(Ordering::SeqCst)
                != generation
            {
                return;
            }
            let Ok(panel) = window(&app, "panel") else {
                return;
            };
            if panel.is_visible().unwrap_or(false) {
                return;
            }
            if show_panel(&app, position, false).is_err() {
                return;
            }
            let mut outside_since: Option<Instant> = None;
            loop {
                std::thread::sleep(Duration::from_millis(80));
                let state = app.state::<PanelState>();
                if state.pinned.load(Ordering::SeqCst) {
                    return;
                }
                let Ok(panel) = window(&app, "panel") else {
                    return;
                };
                if !panel.is_visible().unwrap_or(false) || panel.is_focused().unwrap_or(false) {
                    return;
                }
                let (Ok(cursor), Ok(origin), Ok(size)) = (
                    app.cursor_position(),
                    panel.outer_position(),
                    panel.outer_size(),
                ) else {
                    return;
                };
                let in_panel = cursor.x >= f64::from(origin.x)
                    && cursor.y >= f64::from(origin.y)
                    && cursor.x < f64::from(origin.x) + f64::from(size.width)
                    && cursor.y < f64::from(origin.y) + f64::from(size.height);
                let icon_position = icon_rect.position.to_physical::<f64>(1.0);
                let icon_size = icon_rect.size.to_physical::<f64>(1.0);
                let icon_left = icon_position.x - 4.0;
                let icon_top = icon_position.y - 4.0;
                let icon_right = icon_position.x + icon_size.width + 4.0;
                let icon_bottom = icon_position.y + icon_size.height + 4.0;
                let in_icon = cursor.x >= icon_left
                    && cursor.y >= icon_top
                    && cursor.x < icon_right
                    && cursor.y < icon_bottom;
                if in_panel || in_icon {
                    outside_since = None;
                } else {
                    let since = *outside_since.get_or_insert_with(Instant::now);
                    if since.elapsed() >= Duration::from_millis(420) {
                        let _ = panel.hide();
                        return;
                    }
                }
            }
        });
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

/* ---------- refresh runtime, notifications, tray ---------- */

/// Runs one refresh (all enabled accounts, or a single account) and publishes
/// the resulting events, tray tooltip, and low-quota notifications. Shared by
/// the manual commands, tray menu, and the background scheduler thread.
fn perform_refresh(
    app: &tauri::AppHandle,
    service: &AccountService,
    account_id: Option<&str>,
) -> Result<(), PublicError> {
    let notifier = app.clone();
    let on_started = |status: &RefreshStatus| {
        notifier
            .emit("refresh://state", status)
            .map_err(public_error)
    };
    let result = match account_id {
        Some(id) => service
            .refresh_account_with_status(id, on_started)
            .map(|_| ()),
        None => service.refresh_accounts_with_status(on_started).map(|_| ()),
    };
    let _ = app.emit("refresh://state", service.refresh_status());
    let _ = app.emit("quota://updated", ());
    if let Ok(overview) = service.get_overview() {
        if result.is_ok() {
            notify_low_accounts(app, service, &overview);
        }
        update_tray_tooltip(app, service, &overview);
    }
    result
}

fn spawn_refresh_scheduler(app: tauri::AppHandle, service: Arc<AccountService>) {
    let _ = std::thread::Builder::new()
        .name("quotaprism-refresh-scheduler".into())
        .spawn(move || {
            let mut first_run = true;
            let mut last_run = Instant::now();
            loop {
                let settings = service.settings();
                let interval = settings.refresh_interval_secs;
                let due = first_run
                    || (interval > 0 && last_run.elapsed() >= Duration::from_secs(interval as u64));
                if due {
                    match perform_refresh(&app, service.as_ref(), None) {
                        Ok(()) => {
                            first_run = false;
                            last_run = Instant::now();
                        }
                        Err(error) if error.code == "refresh_in_progress" => {}
                        Err(_) => {
                            first_run = false;
                            last_run = Instant::now();
                        }
                    }
                }
                std::thread::sleep(Duration::from_secs(1));
            }
        });
}

fn account_is_low(account: &AccountSnapshot, threshold: u8) -> bool {
    let threshold = f64::from(threshold);
    if account.snapshot.windows.iter().any(|window| {
        window
            .remaining_percent
            .is_some_and(|percent| percent <= threshold)
    }) {
        return true;
    }
    account.snapshot.windows.is_empty() && account.snapshot.balance_sufficient == Some(false)
}

fn quiet_hours_now() -> bool {
    let hour = Local::now().hour();
    !(8..23).contains(&hour)
}

fn notify_low_accounts(app: &tauri::AppHandle, service: &AccountService, overview: &Overview) {
    let settings = service.settings();
    if !settings.notifications_enabled {
        return;
    }
    if settings.quiet_hours && quiet_hours_now() {
        return;
    }
    let zh = settings.language == "zh";
    let threshold = settings.low_threshold;
    for account in &overview.accounts {
        if matches!(account.snapshot.source, SourceKind::Demo) {
            continue;
        }
        for window in &account.snapshot.windows {
            let Some(percent) = window.remaining_percent else {
                continue;
            };
            if percent > f64::from(threshold) {
                continue;
            }
            let cycle = window
                .reset_at
                .map(|value| value.to_rfc3339())
                .or_else(|| window.next_recovery_at.map(|value| value.to_rfc3339()))
                .unwrap_or_else(|| "unknown".to_string());
            if service.should_notify(&account.account_id, &window.window_id, &cycle, threshold) {
                let rounded = percent.round() as i64;
                let (title, body) = if zh {
                    (
                        "QuotaPrism · 低额度提醒".to_string(),
                        format!(
                            "{}（{}）· {} 剩余约 {}%，低于 {}% 预警阈值",
                            account.provider_name, account.alias, window.label, rounded, threshold
                        ),
                    )
                } else {
                    (
                        "QuotaPrism · Low quota alert".to_string(),
                        format!(
                            "{} ({}) · {} has about {}% remaining, below the {}% threshold",
                            account.provider_name, account.alias, window.label, rounded, threshold
                        ),
                    )
                };
                let _ = app.notification().builder().title(title).body(body).show();
            }
        }
        if account.snapshot.windows.is_empty()
            && account.snapshot.balance_sufficient == Some(false)
            && service.should_notify(&account.account_id, "balance", "balance", threshold)
        {
            let (title, body) = if zh {
                (
                    "QuotaPrism · 余额提醒".to_string(),
                    format!(
                        "{}（{}）报告的余额不足以继续调用 API",
                        account.provider_name, account.alias
                    ),
                )
            } else {
                (
                    "QuotaPrism · Balance alert".to_string(),
                    format!(
                        "{} ({}) reports an insufficient balance for API calls",
                        account.provider_name, account.alias
                    ),
                )
            };
            let _ = app.notification().builder().title(title).body(body).show();
        }
    }
}

fn tray_tooltip_text(settings: &AppSettings, overview: &Overview) -> String {
    let accounts = overview.accounts.len();
    let low = overview
        .accounts
        .iter()
        .filter(|account| account_is_low(account, settings.low_threshold))
        .count();
    if settings.language == "zh" {
        if accounts == 0 {
            "QuotaPrism · 暂无账户".into()
        } else if low > 0 {
            format!("QuotaPrism · {accounts} 个账户 · {low} 个低额度预警")
        } else {
            format!("QuotaPrism · {accounts} 个账户")
        }
    } else if accounts == 0 {
        "QuotaPrism · No accounts".into()
    } else if low > 0 {
        format!(
            "QuotaPrism · {accounts} account{} · {low} low quota alert{}",
            if accounts == 1 { "" } else { "s" },
            if low == 1 { "" } else { "s" }
        )
    } else {
        format!(
            "QuotaPrism · {accounts} account{}",
            if accounts == 1 { "" } else { "s" }
        )
    }
}

fn update_tray_tooltip(app: &tauri::AppHandle, service: &AccountService, overview: &Overview) {
    let Some(tray) = app.tray_by_id(&TrayIconId::new(TRAY_ID)) else {
        return;
    };
    let tooltip = tray_tooltip_text(&service.settings(), overview);
    let _ = tray.set_tooltip(Some(tooltip));
}

fn refresh_tray_tooltip(app: &tauri::AppHandle, service: &AccountService) {
    if let Ok(overview) = service.get_overview() {
        update_tray_tooltip(app, service, &overview);
    }
}

fn tray_menu_labels(language: &str) -> (&'static str, &'static str, &'static str) {
    if language == "zh" {
        ("打开仪表盘", "刷新全部账户", "退出")
    } else {
        ("Open dashboard", "Refresh accounts", "Quit")
    }
}

fn apply_tray_language(app: &tauri::AppHandle, language: &str) {
    let Some(menu) = app.try_state::<TrayMenuState>() else {
        return;
    };
    let (open, refresh, quit) = tray_menu_labels(language);
    let _ = menu.open.set_text(open);
    let _ = menu.refresh.set_text(refresh);
    let _ = menu.quit.set_text(quit);
}

fn tray_hint_copy(language: &str) -> (&'static str, &'static str) {
    if language == "zh" {
        (
            "QuotaPrism 仍在托盘运行",
            "Windows 11 可能把新图标收在任务栏右下角的 ^ 溢出区。点击 ^ 找到 QuotaPrism，并可把它拖到任务栏常驻。",
        )
    } else {
        (
            "QuotaPrism is still running in the tray",
            "Windows 11 may hide new tray icons behind the ^ overflow area. Click ^ to find QuotaPrism and drag it onto the taskbar.",
        )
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
        .plugin(tauri_plugin_notification::init())
        .manage(PanelState {
            pinned: AtomicBool::new(false),
            hover_generation: AtomicU64::new(0),
        })
        .invoke_handler(tauri::generate_handler![
            get_overview,
            refresh,
            refresh_account,
            get_refresh_status,
            get_settings,
            update_settings,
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
            show_dashboard,
            open_main_view
        ])
        .on_window_event(|window, event| match event {
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                if window.label() == "main" {
                    if let Some(state) = window.try_state::<AccountAppState>() {
                        let settings = state.0.settings();
                        if !settings.tray_hint_seen {
                            let (title, body) = tray_hint_copy(&settings.language);
                            let _ = window
                                .app_handle()
                                .notification()
                                .builder()
                                .title(title)
                                .body(body)
                                .show();
                        }
                    }
                }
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
            let service = Arc::new(
                AccountService::open(&database, secrets).map_err(|error| error.to_string())?,
            );
            app.manage(AccountAppState(service.clone()));

            let settings = service.settings();
            let (open_label, refresh_label, quit_label) = tray_menu_labels(&settings.language);
            let open = MenuItem::with_id(app, "open", open_label, true, None::<&str>)?;
            let refresh_item =
                MenuItem::with_id(app, "refresh", refresh_label, true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", quit_label, true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &refresh_item, &quit])?;
            let icon = app
                .default_window_icon()
                .cloned()
                .ok_or("Missing application icon")?;
            TrayIconBuilder::with_id(TrayIconId::new(TRAY_ID))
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
                .on_tray_icon_event(|tray, event| match event {
                    TrayIconEvent::Click {
                        position,
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } => {
                        log_result(toggle_panel(tray.app_handle(), position));
                    }
                    TrayIconEvent::Enter { position, rect, .. } => {
                        schedule_hover_open(tray.app_handle().clone(), position, rect);
                    }
                    TrayIconEvent::Leave { .. } => {
                        bump_hover_generation(tray.app_handle());
                    }
                    _ => {}
                })
                .build(app)?;
            app.manage(TrayMenuState {
                open,
                refresh: refresh_item,
                quit,
            });
            refresh_tray_tooltip(app.handle(), service.as_ref());
            spawn_refresh_scheduler(app.handle().clone(), service);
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
    use super::*;
    use prism_core::{AccountSnapshot, Period, QuotaSnapshot, QuotaWindow, Unit};

    fn window(remaining_percent: Option<f64>) -> AccountSnapshot {
        AccountSnapshot {
            account_id: "account-1".into(),
            provider_name: "Provider".into(),
            alias: "Personal".into(),
            snapshot: QuotaSnapshot {
                observed_at: chrono::Utc::now(),
                source: SourceKind::OfficialApi,
                windows: vec![QuotaWindow {
                    window_id: "main".into(),
                    label: "Main".into(),
                    unit: Unit::Request,
                    period: Period::Fixed,
                    used: None,
                    remaining: None,
                    limit: None,
                    used_percent: None,
                    remaining_percent,
                    reset_at: None,
                    next_recovery_at: None,
                }],
                balances: Vec::new(),
                balance_sufficient: None,
            },
        }
    }

    #[test]
    fn panel_anchors_to_each_taskbar_edge_and_stays_in_work_area() {
        let area = (0, 0, 1920, 1040);
        assert_eq!(panel_position(area, (400, 580), (1800, 1060)), (1520, 460));
        assert_eq!(panel_position(area, (400, 580), (960, -20)), (760, 0));
        assert_eq!(panel_position(area, (400, 580), (-20, 500)), (0, 210));
        assert_eq!(panel_position(area, (400, 580), (1940, 500)), (1520, 210));
    }

    #[test]
    fn tray_menu_labels_follow_language() {
        assert_eq!(tray_menu_labels("zh").0, "打开仪表盘");
        assert_eq!(tray_menu_labels("en").0, "Open dashboard");
        assert_eq!(tray_menu_labels("zh").2, "退出");
    }

    #[test]
    fn tray_tooltip_reports_low_quota_accounts_and_counts() {
        let settings = AppSettings::default();
        let mut low = window(Some(12.0));
        let normal = window(Some(68.0));
        low.account_id = "low".into();
        let overview = Overview {
            demo: false,
            accounts: vec![low, normal],
        };
        let tooltip = tray_tooltip_text(&settings, &overview);
        assert!(tooltip.contains("2 个账户"));
        assert!(tooltip.contains("1 个低额度预警"));
        let empty = Overview {
            demo: false,
            accounts: Vec::new(),
        };
        assert_eq!(
            tray_tooltip_text(&settings, &empty),
            "QuotaPrism · 暂无账户"
        );
        let english = AppSettings {
            language: "en".into(),
            ..AppSettings::default()
        };
        assert_eq!(
            tray_tooltip_text(&english, &empty),
            "QuotaPrism · No accounts"
        );
    }

    #[test]
    fn low_account_rule_matches_lowest_percent_and_insufficient_balance() {
        let mut account = window(Some(12.0));
        assert!(account_is_low(&account, 15));
        assert!(!account_is_low(&account, 10));
        account.snapshot.windows.clear();
        account.snapshot.balance_sufficient = Some(false);
        assert!(account_is_low(&account, 15));
        account.snapshot.balance_sufficient = Some(true);
        assert!(!account_is_low(&account, 15));
    }

    #[test]
    fn tray_hint_copy_is_localized() {
        assert!(tray_hint_copy("zh").1.contains("^"));
        assert!(tray_hint_copy("en").0.contains("tray"));
    }
}
