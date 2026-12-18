use chrono::{Duration, Utc};
use prism_core::{
    AccountDetail, AccountSummary, AddAccountInput, AppSettings, Overview, ProviderSummary,
    PublicError, RefreshStatus, SourceKind, UpdateAccountInput,
};
use prism_providers::{
    CredentialedQuotaProvider, DeepSeekProvider, GlmCodingProvider, KimiCodeProvider,
    KimiOpenPlatformProvider, MimoBalanceProvider, MimoTokenPlanProvider, MiniMaxProvider,
    OpenRouterProvider, ProviderRegistry, Region,
};
use prism_scheduler::{RefreshControl, RefreshError, RefreshErrorKind, RefreshScheduler};
use prism_security::{SecretError, SecretRef, SecretStore, SecretValue};
use prism_storage::{SqliteStore, StorageError, StoredAccount};
use std::collections::HashMap;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, TryLockError};
use uuid::Uuid;

#[derive(Clone, Debug, Eq, Hash, PartialEq)]
struct NotificationKey {
    account_id: String,
    window_id: String,
    cycle_fingerprint: String,
    threshold: u8,
}

pub struct OverviewCache {
    snapshot: Mutex<Option<Overview>>,
    refresh_status: Mutex<RefreshStatus>,
    notifications: Mutex<HashMap<NotificationKey, ()>>,
    revision: AtomicU64,
}

impl Default for OverviewCache {
    fn default() -> Self {
        Self {
            snapshot: Mutex::new(None),
            refresh_status: Mutex::new(RefreshStatus {
                in_flight: false,
                last_attempt_at: None,
                last_success_at: None,
                retry_after: None,
                error: None,
                stale: false,
                revision: 0,
            }),
            notifications: Mutex::new(HashMap::new()),
            revision: AtomicU64::new(0),
        }
    }
}

impl OverviewCache {
    pub fn begin_refresh(&self) {
        let now = Utc::now();
        let revision = self.revision.fetch_add(1, Ordering::SeqCst) + 1;
        let mut status = self
            .refresh_status
            .lock()
            .expect("refresh status lock poisoned");
        status.in_flight = true;
        status.last_attempt_at = Some(now);
        status.revision = revision;
    }

    pub fn record_success(&self, overview: Overview) {
        let now = Utc::now();
        let revision = self.revision.fetch_add(1, Ordering::SeqCst) + 1;
        *self.snapshot.lock().expect("overview cache lock poisoned") = Some(overview);
        let mut status = self
            .refresh_status
            .lock()
            .expect("refresh status lock poisoned");
        status.in_flight = false;
        status.last_success_at = Some(now);
        status.retry_after = None;
        status.error = None;
        status.stale = false;
        status.revision = revision;
    }

    pub fn record_failure(&self, error: PublicError) {
        let now = Utc::now();
        let revision = self.revision.fetch_add(1, Ordering::SeqCst) + 1;
        let snapshot_exists = self
            .snapshot
            .lock()
            .expect("overview cache lock poisoned")
            .is_some();
        let mut status = self
            .refresh_status
            .lock()
            .expect("refresh status lock poisoned");
        status.in_flight = false;
        status.last_attempt_at = Some(now);
        status.error = Some(error);
        status.stale = snapshot_exists;
        status.revision = revision;
    }

    pub fn snapshot(&self) -> Option<Overview> {
        self.snapshot
            .lock()
            .expect("overview cache lock poisoned")
            .clone()
    }

    fn remember_snapshot(&self, overview: Overview) {
        *self.snapshot.lock().expect("overview cache lock poisoned") = Some(overview);
    }

    pub fn status(&self) -> RefreshStatus {
        self.refresh_status
            .lock()
            .expect("refresh status lock poisoned")
            .clone()
    }

    pub fn should_notify(
        &self,
        account_id: &str,
        window_id: &str,
        cycle_fingerprint: &str,
        threshold: u8,
    ) -> bool {
        let key = NotificationKey {
            account_id: account_id.to_string(),
            window_id: window_id.to_string(),
            cycle_fingerprint: cycle_fingerprint.to_string(),
            threshold,
        };
        self.notifications
            .lock()
            .expect("notification lock poisoned")
            .insert(key, ())
            .is_none()
    }
}

pub struct AccountService {
    store: Mutex<SqliteStore>,
    providers: ProviderRegistry,
    secrets: Arc<dyn SecretStore>,
    cache: OverviewCache,
    refresh_gate: Mutex<()>,
    scheduler: Arc<RefreshScheduler>,
}

impl AccountService {
    pub fn open(path: &Path, secrets: Arc<dyn SecretStore>) -> Result<Self, PublicError> {
        let store = SqliteStore::open(path).map_err(storage_public_error)?;
        let service = Self::with_default_providers(store, secrets)?;
        // Demo accounts are a session-only preview. Older builds seeded them
        // on startup; drop those leftovers so real installs start clean.
        service.purge_demo_accounts()?;
        Ok(service)
    }

    pub fn open_in_memory(secrets: Arc<dyn SecretStore>) -> Result<Self, PublicError> {
        let store = SqliteStore::open_in_memory().map_err(storage_public_error)?;
        Self::with_default_providers(store, secrets)
    }

    fn with_default_providers(
        store: SqliteStore,
        secrets: Arc<dyn SecretStore>,
    ) -> Result<Self, PublicError> {
        let providers: Vec<Arc<dyn CredentialedQuotaProvider>> = vec![
            Arc::new(OpenRouterProvider::new()?),
            Arc::new(DeepSeekProvider::new()?),
            Arc::new(MimoBalanceProvider::new()?),
            Arc::new(MimoTokenPlanProvider::new()?),
            Arc::new(MiniMaxProvider::new(Region::Cn)?),
            Arc::new(MiniMaxProvider::new(Region::Global)?),
            Arc::new(KimiCodeProvider::new(Region::Cn)?),
            Arc::new(KimiCodeProvider::new(Region::Global)?),
            Arc::new(KimiOpenPlatformProvider::new(Region::Cn)?),
            Arc::new(KimiOpenPlatformProvider::new(Region::Global)?),
            Arc::new(GlmCodingProvider::new(Region::Cn)?),
            Arc::new(GlmCodingProvider::new(Region::Global)?),
        ];
        Ok(Self::with_providers(store, secrets, providers))
    }

    fn with_providers(
        store: SqliteStore,
        secrets: Arc<dyn SecretStore>,
        providers: Vec<Arc<dyn CredentialedQuotaProvider>>,
    ) -> Self {
        Self {
            store: Mutex::new(store),
            providers: ProviderRegistry::with_credentialed(providers),
            secrets,
            cache: OverviewCache::default(),
            refresh_gate: Mutex::new(()),
            scheduler: Arc::new(RefreshScheduler::system()),
        }
    }

    #[cfg(test)]
    fn with_provider(
        store: SqliteStore,
        secrets: Arc<dyn SecretStore>,
        provider: Arc<dyn CredentialedQuotaProvider>,
    ) -> Self {
        Self::with_providers(store, secrets, vec![provider])
    }

    pub fn list_providers(&self) -> Vec<ProviderSummary> {
        self.providers.summaries()
    }

    pub fn settings(&self) -> AppSettings {
        let Ok(store) = self.store.lock() else {
            return AppSettings::default();
        };
        match store.load_setting(SETTINGS_KEY) {
            Ok(Some(json)) => serde_json::from_str::<AppSettings>(&json)
                .ok()
                .filter(|settings| validate_settings(settings).is_ok())
                .unwrap_or_default(),
            _ => AppSettings::default(),
        }
    }

    pub fn update_settings(&self, settings: AppSettings) -> Result<AppSettings, PublicError> {
        validate_settings(&settings)?;
        let json = serde_json::to_string(&settings).map_err(|_| PublicError {
            code: "settings_storage_error".into(),
            message: "Settings could not be serialized".into(),
        })?;
        let store = self.store.lock().map_err(lock_error)?;
        store
            .save_setting(SETTINGS_KEY, &json)
            .map_err(storage_public_error)?;
        Ok(settings)
    }

    pub fn list_accounts(&self) -> Result<Vec<AccountSummary>, PublicError> {
        let store = self.store.lock().map_err(lock_error)?;
        store
            .list_stored_accounts()
            .map(|accounts| accounts.into_iter().map(to_account_summary).collect())
            .map_err(storage_public_error)
    }

    pub fn add_account(&self, input: AddAccountInput) -> Result<AccountSummary, PublicError> {
        if input.alias.trim().is_empty() {
            return Err(PublicError {
                code: "invalid_account_alias".into(),
                message: "Account alias cannot be empty".into(),
            });
        }
        let provider = self
            .providers
            .get(&input.provider_id)
            .ok_or_else(|| PublicError {
                code: if self
                    .providers
                    .get_credentialed(&input.provider_id)
                    .is_some()
                {
                    "credential_required"
                } else {
                    "provider_not_found"
                }
                .into(),
                message: "Provider requires a supported connection method".into(),
            })?;
        let metadata = provider.metadata();
        let account = StoredAccount {
            account_id: format!("account-{}", Uuid::new_v4()),
            provider_id: metadata.id,
            provider_name: metadata.name,
            alias: input.alias.trim().to_string(),
            credential_ref: None,
            enabled: true,
            created_at: Utc::now(),
        };
        let store = self.store.lock().map_err(lock_error)?;
        store.save_account(&account).map_err(storage_public_error)?;
        Ok(to_account_summary(account))
    }

    pub fn connect_credentialed(
        &self,
        provider_id: &str,
        alias: String,
        api_key: String,
    ) -> Result<AccountSummary, PublicError> {
        let alias = alias.trim();
        if alias.is_empty() || alias.chars().count() > 100 {
            return Err(PublicError {
                code: "invalid_account_alias".into(),
                message: "Account alias must contain 1-100 characters".into(),
            });
        }
        if api_key.is_empty()
            || api_key.len() > 4096
            || api_key
                .chars()
                .any(|character| character.is_whitespace() || character.is_control())
        {
            return Err(PublicError {
                code: "invalid_credential".into(),
                message: "API key must be 1-4096 bytes and contain no whitespace".into(),
            });
        }
        let credential = SecretValue::new(api_key).map_err(secret_public_error)?;
        let provider = self
            .providers
            .get_credentialed(provider_id)
            .ok_or_else(|| PublicError {
                code: "provider_not_found".into(),
                message: "Account provider is unavailable".into(),
            })?;
        let snapshot = provider.fetch_quota(&credential)?;
        let account_id = format!("account-{}", Uuid::new_v4());
        let reference =
            SecretRef::new(format!("account:{account_id}")).map_err(secret_public_error)?;
        let metadata = provider.metadata();
        let account = StoredAccount {
            account_id,
            provider_id: metadata.id,
            provider_name: metadata.name,
            alias: alias.to_string(),
            credential_ref: Some(reference.as_str().to_string()),
            enabled: true,
            created_at: Utc::now(),
        };
        self.secrets
            .set(&reference, &credential)
            .map_err(secret_public_error)?;
        let save_result = self.store.lock().map_err(lock_error).and_then(|store| {
            store
                .save_account_with_snapshot(&account, &snapshot)
                .map_err(storage_public_error)
        });
        if let Err(save_error) = save_result {
            return match self.secrets.delete(&reference) {
                Ok(()) | Err(SecretError::NotFound) => Err(save_error),
                Err(_) => Err(PublicError {
                    code: "secret_cleanup_failed".into(),
                    message: format!(
                        "Could not save the account or remove its credential. Remove entry {reference} from the QuotaPrism credential store."
                    ),
                }),
            };
        }
        Ok(to_account_summary(account))
    }

    pub fn update_account(
        &self,
        account_id: &str,
        input: UpdateAccountInput,
    ) -> Result<AccountSummary, PublicError> {
        if input
            .alias
            .as_deref()
            .is_some_and(|alias| alias.trim().is_empty())
        {
            return Err(PublicError {
                code: "invalid_account_alias".into(),
                message: "Account alias cannot be empty".into(),
            });
        }
        let alias = input.alias.as_deref().map(str::trim);
        let store = self.store.lock().map_err(lock_error)?;
        let updated = store
            .update_account(account_id, alias, input.enabled)
            .map_err(storage_public_error)?;
        if !updated {
            return Err(account_not_found(account_id));
        }
        store
            .get_stored_account(account_id)
            .map_err(storage_public_error)?
            .map(to_account_summary)
            .ok_or_else(|| account_not_found(account_id))
    }

    /// Single-account read model for the detail page (R2-account-detail).
    ///
    /// Returns `account_not_found` when the id is unknown. The summary is the
    /// same `AccountSummary` `list_accounts` exposes (credentialRef is a
    /// non-sensitive reference); the snapshot is whatever is stored — `None`
    /// before the first successful refresh — and the evidence comes from the
    /// provider registry by provider id. No secret material is involved.
    pub fn get_account(&self, account_id: &str) -> Result<AccountDetail, PublicError> {
        let store = self.store.lock().map_err(lock_error)?;
        let stored = store
            .get_stored_account(account_id)
            .map_err(storage_public_error)?
            .ok_or_else(|| account_not_found(account_id))?;
        let snapshot = store
            .get_account(account_id)
            .map_err(storage_public_error)?
            .map(|account| account.snapshot);
        drop(store);
        let evidence = self
            .providers
            .summaries()
            .into_iter()
            .find(|provider| provider.id == stored.provider_id)
            .map(|provider| provider.evidence);
        Ok(AccountDetail {
            summary: to_account_summary(stored),
            snapshot,
            evidence,
        })
    }

    pub fn remove_account(&self, account_id: &str) -> Result<bool, PublicError> {
        let store = self.store.lock().map_err(lock_error)?;
        let account = store
            .get_stored_account(account_id)
            .map_err(storage_public_error)?
            .ok_or_else(|| account_not_found(account_id))?;
        if let Some(reference) = account.credential_ref.as_deref() {
            let reference = SecretRef::new(reference).map_err(secret_public_error)?;
            match self.secrets.delete(&reference) {
                Ok(()) => {}
                Err(SecretError::NotFound) => {}
                Err(error) => return Err(secret_public_error(error)),
            }
        }
        store
            .delete_account(account_id)
            .map_err(storage_public_error)
    }

    fn seed_demo(&self) -> Result<(), PublicError> {
        let overview = self.providers.fetch_demo_overview()?;
        let store = self.store.lock().map_err(lock_error)?;
        for account in &overview.accounts {
            if store
                .get_stored_account(&account.account_id)
                .map_err(storage_public_error)?
                .is_none()
            {
                store
                    .save_account(&StoredAccount {
                        account_id: account.account_id.clone(),
                        provider_id: "demo".into(),
                        provider_name: account.provider_name.clone(),
                        alias: account.alias.clone(),
                        credential_ref: None,
                        enabled: true,
                        created_at: account.snapshot.observed_at,
                    })
                    .map_err(storage_public_error)?;
            }
            store
                .save_account_snapshot(account)
                .map_err(storage_public_error)?;
        }
        Ok(())
    }

    fn purge_demo_accounts(&self) -> Result<(), PublicError> {
        let store = self.store.lock().map_err(lock_error)?;
        let demo_ids: Vec<String> = store
            .list_stored_accounts()
            .map_err(storage_public_error)?
            .into_iter()
            .filter(|account| account.provider_id == "demo")
            .map(|account| account.account_id)
            .collect();
        for account_id in demo_ids {
            store
                .delete_account(&account_id)
                .map_err(storage_public_error)?;
        }
        Ok(())
    }

    /// Explicit opt-in for the offline demo fixtures. Real installs stay empty
    /// until the user asks for demo data; nothing is seeded implicitly.
    pub fn load_demo(&self) -> Result<Overview, PublicError> {
        self.seed_demo()?;
        self.get_overview()
    }

    /// Remove every demo fixture account (and its snapshot) on request.
    pub fn remove_demo(&self) -> Result<Overview, PublicError> {
        self.purge_demo_accounts()?;
        self.get_overview()
    }

    fn collect_overview(&self) -> Result<Overview, PublicError> {
        let store = self.store.lock().map_err(lock_error)?;
        let stored = store.list_stored_accounts().map_err(storage_public_error)?;
        let mut accounts = Vec::new();
        for account in stored.into_iter().filter(|account| account.enabled) {
            if let Some(snapshot) = store
                .get_account(&account.account_id)
                .map_err(storage_public_error)?
            {
                accounts.push(snapshot);
            }
        }
        // Unknown is not zero: an empty overview is not "all demo" (vacuous
        // all() would have returned true and mislabelled a fresh install).
        let demo = !accounts.is_empty()
            && accounts
                .iter()
                .all(|account| matches!(account.snapshot.source, SourceKind::Demo));
        Ok(Overview { demo, accounts })
    }

    pub fn get_overview(&self) -> Result<Overview, PublicError> {
        match self.collect_overview() {
            Ok(overview) => {
                self.cache.remember_snapshot(overview.clone());
                Ok(overview)
            }
            Err(error) => {
                self.cache.record_failure(error.clone());
                Err(error)
            }
        }
    }

    pub fn refresh_accounts(&self) -> Result<Overview, PublicError> {
        self.refresh_accounts_with_status(|_| Ok(()))
    }

    pub fn refresh_accounts_with_status(
        &self,
        on_started: impl FnOnce(&RefreshStatus) -> Result<(), PublicError>,
    ) -> Result<Overview, PublicError> {
        let _guard = match self.refresh_gate.try_lock() {
            Ok(guard) => guard,
            Err(TryLockError::WouldBlock) => {
                return Err(PublicError {
                    code: "refresh_in_progress".into(),
                    message: "A refresh is already in progress".into(),
                })
            }
            Err(TryLockError::Poisoned(error)) => return Err(lock_error(error)),
        };
        self.cache.begin_refresh();
        let result = on_started(&self.cache.status()).and_then(|()| self.refresh_accounts_inner());
        match &result {
            Ok(overview) => self.cache.record_success(overview.clone()),
            Err(error) => self.cache.record_failure(error.clone()),
        }
        result
    }

    pub fn refresh_account(&self, account_id: &str) -> Result<Overview, PublicError> {
        self.refresh_account_with_status(account_id, |_| Ok(()))
    }

    pub fn refresh_account_with_status(
        &self,
        account_id: &str,
        on_started: impl FnOnce(&RefreshStatus) -> Result<(), PublicError>,
    ) -> Result<Overview, PublicError> {
        let _guard = match self.refresh_gate.try_lock() {
            Ok(guard) => guard,
            Err(TryLockError::WouldBlock) => {
                return Err(PublicError {
                    code: "refresh_in_progress".into(),
                    message: "A refresh is already in progress".into(),
                })
            }
            Err(TryLockError::Poisoned(error)) => return Err(lock_error(error)),
        };
        self.cache.begin_refresh();
        let result =
            on_started(&self.cache.status()).and_then(|()| self.refresh_account_inner(account_id));
        match &result {
            Ok(overview) => self.cache.record_success(overview.clone()),
            Err(error) => self.cache.record_failure(error.clone()),
        }
        result
    }

    fn refresh_account_inner(&self, account_id: &str) -> Result<Overview, PublicError> {
        let account = self
            .store
            .lock()
            .map_err(lock_error)?
            .list_stored_accounts()
            .map_err(storage_public_error)?
            .into_iter()
            .find(|account| account.account_id == account_id)
            .ok_or_else(|| account_not_found(account_id))?;
        if account.provider_id != "demo" && account.enabled {
            if let Err(mut error) = self.refresh_with_scheduler(&account) {
                error.message = format!("{}: {}", account.alias, error.message);
                return Err(error);
            }
        }
        let overview = self.collect_overview()?;
        self.cache.remember_snapshot(overview.clone());
        Ok(overview)
    }

    fn refresh_accounts_inner(&self) -> Result<Overview, PublicError> {
        let accounts = self
            .store
            .lock()
            .map_err(lock_error)?
            .list_stored_accounts()
            .map_err(storage_public_error)?;
        let mut first_error = None;
        for account in accounts
            .into_iter()
            .filter(|account| account.enabled && account.provider_id != "demo")
        {
            if let Err(mut error) = self.refresh_with_scheduler(&account) {
                error.message = format!("{}: {}", account.alias, error.message);
                if first_error.is_none() {
                    first_error = Some(error);
                }
            }
        }
        let overview = self.collect_overview()?;
        self.cache.remember_snapshot(overview.clone());
        match first_error {
            Some(error) => Err(error),
            None => Ok(overview),
        }
    }

    fn refresh_with_scheduler(&self, account: &StoredAccount) -> Result<(), PublicError> {
        let control = RefreshControl::default();
        let outcome = self.scheduler.refresh(&account.account_id, &control, || {
            self.refresh_one(account)
                .map_err(scheduler_error_from_public)
        });
        match outcome.error {
            None => Ok(()),
            Some(error)
                if matches!(
                    error.kind,
                    RefreshErrorKind::Skipped | RefreshErrorKind::Cancelled
                ) =>
            {
                Ok(())
            }
            Some(error) => Err(public_error_from_refresh_error(error)),
        }
    }

    fn refresh_one(&self, account: &StoredAccount) -> Result<(), PublicError> {
        let provider = self
            .providers
            .get_credentialed(&account.provider_id)
            .ok_or_else(|| PublicError {
                code: "provider_not_found".into(),
                message: "Account provider is unavailable".into(),
            })?;
        let reference = account
            .credential_ref
            .as_deref()
            .ok_or(SecretError::NotFound)
            .and_then(SecretRef::new)
            .map_err(secret_public_error)?;
        let credential = self.secrets.get(&reference).map_err(secret_public_error)?;
        let snapshot = provider.fetch_quota(&credential)?;
        self.store
            .lock()
            .map_err(lock_error)?
            .save_existing_snapshot(&account.account_id, &snapshot)
            .map_err(storage_public_error)
    }

    pub fn refresh_status(&self) -> RefreshStatus {
        self.cache.status()
    }

    pub fn should_notify(
        &self,
        account_id: &str,
        window_id: &str,
        cycle_fingerprint: &str,
        threshold: u8,
    ) -> bool {
        self.cache
            .should_notify(account_id, window_id, cycle_fingerprint, threshold)
    }
}

fn to_account_summary(account: StoredAccount) -> AccountSummary {
    AccountSummary {
        account_id: account.account_id,
        provider_id: account.provider_id,
        provider_name: account.provider_name,
        alias: account.alias,
        credential_ref: account.credential_ref,
        enabled: account.enabled,
        created_at: account.created_at,
    }
}

const SETTINGS_KEY: &str = "app_settings";

fn validate_settings(settings: &AppSettings) -> Result<(), PublicError> {
    let invalid = || PublicError {
        code: "invalid_settings".into(),
        message: "Settings values are out of range".into(),
    };
    if !matches!(settings.language.as_str(), "zh" | "en") {
        return Err(invalid());
    }
    if !matches!(settings.theme.as_str(), "system" | "light" | "dark") {
        return Err(invalid());
    }
    if !matches!(settings.refresh_interval_secs, 0 | 60 | 300 | 900) {
        return Err(invalid());
    }
    if !(1..=100).contains(&settings.low_threshold) {
        return Err(invalid());
    }
    Ok(())
}

fn scheduler_error_from_public(error: PublicError) -> RefreshError {
    let message = error.message;
    match error.code.as_str() {
        "auth_required" => RefreshError::auth(message),
        "permission_denied" => RefreshError::permission(message),
        "rate_limited" => RefreshError::rate_limit(Duration::minutes(1), message),
        "network_error" => RefreshError::network(message),
        "timeout" => RefreshError::timeout(message),
        "invalid_provider_response" => RefreshError::schema(message),
        "provider_not_found" => RefreshError::unsupported(message),
        "storage_error"
        | "secret_store_error"
        | "credential_missing"
        | "invalid_secret_reference" => RefreshError::storage(message),
        _ => RefreshError::unknown(message),
    }
}

fn public_error_from_refresh_error(error: RefreshError) -> PublicError {
    let code = match error.kind {
        RefreshErrorKind::Auth => "auth_required",
        RefreshErrorKind::Permission => "permission_denied",
        RefreshErrorKind::RateLimit => "rate_limited",
        RefreshErrorKind::Network => "network_error",
        RefreshErrorKind::Timeout => "timeout",
        RefreshErrorKind::Schema => "invalid_provider_response",
        RefreshErrorKind::Unsupported => "unsupported",
        RefreshErrorKind::Storage => "storage_error",
        RefreshErrorKind::Cancelled => "cancelled",
        RefreshErrorKind::Skipped => "refresh_skipped",
        RefreshErrorKind::Unknown => "provider_error",
    };
    PublicError {
        code: code.into(),
        message: error.message,
    }
}

fn account_not_found(account_id: &str) -> PublicError {
    PublicError {
        code: "account_not_found".into(),
        message: format!("Account '{account_id}' was not found"),
    }
}

fn lock_error(_: impl std::fmt::Display) -> PublicError {
    PublicError {
        code: "service_lock_error".into(),
        message: "Account service became unavailable".into(),
    }
}

fn storage_public_error(error: StorageError) -> PublicError {
    PublicError {
        code: "storage_error".into(),
        message: error.to_string(),
    }
}

fn secret_public_error(error: SecretError) -> PublicError {
    let (code, message) = match error {
        SecretError::NotFound => (
            "credential_missing",
            "Credential not found; remove and reconnect the account",
        ),
        SecretError::EmptySecret => ("invalid_credential", "API key cannot be empty"),
        SecretError::InvalidReference => (
            "invalid_secret_reference",
            "Credential reference is invalid",
        ),
        SecretError::OsStore | SecretError::UnsupportedPlatform => (
            "secret_store_error",
            "OS credential store is unavailable; unlock it and retry",
        ),
    };
    PublicError {
        code: code.into(),
        message: message.into(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use prism_core::{
        Balance, BalanceKind, Period, ProviderCapabilities, ProviderMetadata, QuotaProvider,
        QuotaSnapshot, QuotaWindow, Unit,
    };
    use prism_providers::ProviderEvidenceCatalog;
    use prism_security::{MockSecretStore, SecretRef, SecretValue};
    use std::collections::VecDeque;
    use std::sync::atomic::AtomicUsize;
    use std::sync::mpsc;

    fn openrouter_metadata() -> ProviderMetadata {
        ProviderMetadata {
            id: "openrouter".into(),
            name: "OpenRouter".into(),
            description: "Test provider".into(),
            demo: false,
            evidence: ProviderEvidenceCatalog::new().openrouter().clone(),
        }
    }

    fn snapshot(remaining: &str) -> QuotaSnapshot {
        QuotaSnapshot {
            observed_at: Utc::now(),
            source: SourceKind::OfficialApi,
            windows: vec![QuotaWindow {
                window_id: "key-limit".into(),
                label: "Key credit limit".into(),
                unit: Unit::Credit,
                period: Period::Unknown,
                used: None,
                remaining: Some(remaining.into()),
                limit: Some("100".into()),
                used_percent: None,
                remaining_percent: None,
                reset_at: None,
                next_recovery_at: None,
            }],
            balances: Vec::new(),
            balance_sufficient: None,
        }
    }

    struct FakeProvider {
        responses: Mutex<VecDeque<Result<QuotaSnapshot, PublicError>>>,
    }

    impl FakeProvider {
        fn new(responses: Vec<Result<QuotaSnapshot, PublicError>>) -> Self {
            Self {
                responses: Mutex::new(responses.into()),
            }
        }
    }

    impl CredentialedQuotaProvider for FakeProvider {
        fn metadata(&self) -> ProviderMetadata {
            openrouter_metadata()
        }

        fn capabilities(&self) -> ProviderCapabilities {
            ProviderCapabilities {
                quota_read: true,
                balance_read: false,
            }
        }

        fn fetch_quota(&self, _: &SecretValue) -> Result<QuotaSnapshot, PublicError> {
            self.responses.lock().unwrap().pop_front().unwrap()
        }
    }

    fn authentication_error() -> PublicError {
        PublicError {
            code: "auth_required".into(),
            message: "OpenRouter rejected the API key".into(),
        }
    }

    fn test_service(
        secrets: Arc<dyn SecretStore>,
        provider: Arc<dyn CredentialedQuotaProvider>,
    ) -> AccountService {
        AccountService::with_provider(SqliteStore::open_in_memory().unwrap(), secrets, provider)
    }

    fn remaining(overview: &Overview, account_id: &str) -> String {
        overview
            .accounts
            .iter()
            .find(|account| account.account_id == account_id)
            .unwrap()
            .snapshot
            .windows[0]
            .remaining
            .clone()
            .unwrap()
    }

    #[test]
    fn connects_reopens_and_removes_without_persisting_the_secret() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("accounts.sqlite");
        let secrets = Arc::new(MockSecretStore::new());
        let provider = Arc::new(FakeProvider::new(vec![Ok(snapshot("42.125"))]));
        let service = AccountService::with_provider(
            SqliteStore::open(&path).unwrap(),
            secrets.clone(),
            provider.clone(),
        );
        let account = service
            .connect_credentialed(
                "openrouter",
                "Personal".into(),
                "synthetic-private-key".into(),
            )
            .unwrap();
        assert_eq!(
            remaining(&service.get_overview().unwrap(), &account.account_id),
            "42.125"
        );
        assert!(!format!("{account:?}").contains("synthetic-private-key"));
        let reference = SecretRef::new(account.credential_ref.as_deref().unwrap()).unwrap();
        assert_eq!(
            secrets.get(&reference).unwrap().expose(),
            "synthetic-private-key"
        );
        drop(service);

        let bytes = std::fs::read(&path).unwrap();
        assert!(!bytes
            .windows(b"synthetic-private-key".len())
            .any(|window| window == b"synthetic-private-key"));
        let reopened = AccountService::with_provider(
            SqliteStore::open(&path).unwrap(),
            secrets.clone(),
            provider,
        );
        assert_eq!(
            remaining(&reopened.get_overview().unwrap(), &account.account_id),
            "42.125"
        );
        assert!(reopened.remove_account(&account.account_id).unwrap());
        assert!(matches!(
            secrets.get(&reference),
            Err(SecretError::NotFound)
        ));
        assert!(reopened
            .get_overview()
            .unwrap()
            .accounts
            .iter()
            .all(|item| item.account_id != account.account_id));
    }

    #[test]
    fn deepseek_and_openrouter_accounts_use_separate_credentials_and_refresh_independently() {
        struct BalanceProvider {
            calls: AtomicUsize,
        }
        impl CredentialedQuotaProvider for BalanceProvider {
            fn metadata(&self) -> ProviderMetadata {
                ProviderMetadata {
                    id: "deepseek".into(),
                    name: "DeepSeek".into(),
                    description: "Test provider".into(),
                    demo: false,
                    evidence: ProviderEvidenceCatalog::new().deepseek().clone(),
                }
            }

            fn capabilities(&self) -> ProviderCapabilities {
                ProviderCapabilities {
                    quota_read: false,
                    balance_read: true,
                }
            }

            fn fetch_quota(&self, credential: &SecretValue) -> Result<QuotaSnapshot, PublicError> {
                assert_eq!(credential.expose(), "synthetic-deepseek-key");
                let amount = if self.calls.fetch_add(1, Ordering::SeqCst) == 0 {
                    "5.1234"
                } else {
                    "4.1234"
                };
                Ok(QuotaSnapshot {
                    observed_at: Utc::now(),
                    source: SourceKind::OfficialApi,
                    windows: Vec::new(),
                    balances: vec![Balance {
                        amount: Some(amount.into()),
                        currency: "CNY".into(),
                        kind: Some(BalanceKind::Total),
                    }],
                    balance_sufficient: Some(true),
                })
            }
        }

        let secrets = Arc::new(MockSecretStore::new());
        let service = AccountService::with_providers(
            SqliteStore::open_in_memory().unwrap(),
            secrets.clone(),
            vec![
                Arc::new(FakeProvider::new(vec![
                    Ok(snapshot("42")),
                    Ok(snapshot("41")),
                ])),
                Arc::new(BalanceProvider {
                    calls: AtomicUsize::new(0),
                }),
            ],
        );
        let deepseek = service
            .connect_credentialed(
                "deepseek",
                "DeepSeek account".into(),
                "synthetic-deepseek-key".into(),
            )
            .unwrap();
        let openrouter = service
            .connect_credentialed(
                "openrouter",
                "OpenRouter account".into(),
                "synthetic-openrouter-key".into(),
            )
            .unwrap();
        let reference = SecretRef::new(deepseek.credential_ref.as_deref().unwrap()).unwrap();
        let overview = service.refresh_accounts().unwrap();
        let balance = &overview
            .accounts
            .iter()
            .find(|account| account.account_id == deepseek.account_id)
            .unwrap()
            .snapshot
            .balances[0];
        assert_eq!(balance.amount.as_deref(), Some("4.1234"));
        assert_eq!(balance.kind, Some(BalanceKind::Total));
        assert_eq!(remaining(&overview, &openrouter.account_id), "41");
        assert!(!format!("{overview:?}").contains("synthetic-deepseek-key"));

        assert!(service.remove_account(&deepseek.account_id).unwrap());
        assert!(matches!(
            secrets.get(&reference),
            Err(SecretError::NotFound)
        ));
        assert!(service
            .list_accounts()
            .unwrap()
            .iter()
            .any(|account| account.account_id == openrouter.account_id));
    }

    #[test]
    fn refresh_failure_preserves_cache_and_a_later_success_recovers() {
        let provider = Arc::new(FakeProvider::new(vec![
            Ok(snapshot("42")),
            Err(authentication_error()),
            Ok(snapshot("20")),
        ]));
        let service = test_service(Arc::new(MockSecretStore::new()), provider);
        let account = service
            .connect_credentialed("openrouter", "Personal".into(), "synthetic-key".into())
            .unwrap();
        service.get_overview().unwrap();
        assert_eq!(
            service.refresh_accounts().unwrap_err().code,
            "auth_required"
        );
        assert!(service.refresh_status().stale);
        assert_eq!(
            remaining(&service.get_overview().unwrap(), &account.account_id),
            "42"
        );
        assert!(service.refresh_status().stale);
        assert_eq!(
            remaining(&service.refresh_accounts().unwrap(), &account.account_id),
            "20"
        );
        assert!(!service.refresh_status().stale);
        assert!(service.refresh_status().error.is_none());
    }

    #[test]
    fn one_failed_account_does_not_block_another() {
        let provider = Arc::new(FakeProvider::new(vec![
            Ok(snapshot("40")),
            Ok(snapshot("60")),
            Err(authentication_error()),
            Ok(snapshot("30")),
        ]));
        let service = test_service(Arc::new(MockSecretStore::new()), provider);
        let first = service
            .connect_credentialed("openrouter", "First".into(), "synthetic-key-1".into())
            .unwrap();
        let second = service
            .connect_credentialed("openrouter", "Second".into(), "synthetic-key-2".into())
            .unwrap();
        service.get_overview().unwrap();
        assert_eq!(
            service.refresh_accounts().unwrap_err().code,
            "auth_required"
        );
        let overview = service.get_overview().unwrap();
        let values = [
            remaining(&overview, &first.account_id),
            remaining(&overview, &second.account_id),
        ];
        assert!(values.contains(&"30".to_string()));
        assert!(values.contains(&"40".to_string()) || values.contains(&"60".to_string()));
        assert!(service.refresh_status().stale);
    }

    #[test]
    fn authentication_or_credential_store_failure_does_not_add_an_account() {
        struct UnavailableStore;
        impl SecretStore for UnavailableStore {
            fn set(&self, _: &SecretRef, _: &SecretValue) -> Result<(), SecretError> {
                Err(SecretError::OsStore)
            }
            fn get(&self, _: &SecretRef) -> Result<SecretValue, SecretError> {
                Err(SecretError::OsStore)
            }
            fn delete(&self, _: &SecretRef) -> Result<(), SecretError> {
                Err(SecretError::OsStore)
            }
        }
        let provider = Arc::new(FakeProvider::new(vec![
            Err(authentication_error()),
            Ok(snapshot("42")),
        ]));
        let service = test_service(Arc::new(UnavailableStore), provider);
        assert_eq!(
            service
                .connect_credentialed("openrouter", "Personal".into(), "synthetic-key".into())
                .unwrap_err()
                .code,
            "auth_required"
        );
        assert_eq!(
            service
                .connect_credentialed("openrouter", "Personal".into(), "synthetic-key".into())
                .unwrap_err()
                .code,
            "secret_store_error"
        );
        assert!(service.list_accounts().unwrap().is_empty());
    }

    #[test]
    fn concurrent_refresh_is_rejected_and_deleted_accounts_stay_deleted() {
        struct BlockingProvider {
            calls: AtomicUsize,
            started: mpsc::Sender<()>,
            resume: Mutex<mpsc::Receiver<()>>,
        }
        impl CredentialedQuotaProvider for BlockingProvider {
            fn metadata(&self) -> ProviderMetadata {
                openrouter_metadata()
            }
            fn capabilities(&self) -> ProviderCapabilities {
                ProviderCapabilities {
                    quota_read: true,
                    balance_read: false,
                }
            }
            fn fetch_quota(&self, _: &SecretValue) -> Result<QuotaSnapshot, PublicError> {
                if self.calls.fetch_add(1, Ordering::SeqCst) != 0 {
                    self.started.send(()).unwrap();
                    self.resume.lock().unwrap().recv().unwrap();
                }
                Ok(snapshot("42"))
            }
        }
        let (started_tx, started_rx) = mpsc::channel();
        let (resume_tx, resume_rx) = mpsc::channel();
        let provider = Arc::new(BlockingProvider {
            calls: AtomicUsize::new(0),
            started: started_tx,
            resume: Mutex::new(resume_rx),
        });
        let service = Arc::new(test_service(Arc::new(MockSecretStore::new()), provider));
        let account = service
            .connect_credentialed("openrouter", "Personal".into(), "synthetic-key".into())
            .unwrap();
        let worker_service = service.clone();
        let (status_tx, status_rx) = mpsc::channel();
        let worker = std::thread::spawn(move || {
            worker_service.refresh_accounts_with_status(|status| {
                status_tx.send(status.clone()).unwrap();
                Ok(())
            })
        });
        assert!(status_rx.recv().unwrap().in_flight);
        started_rx.recv().unwrap();
        assert_eq!(
            service.refresh_accounts().unwrap_err().code,
            "refresh_in_progress"
        );
        assert!(service.remove_account(&account.account_id).unwrap());
        resume_tx.send(()).unwrap();
        assert!(worker.join().unwrap().is_err());
        assert!(service
            .list_accounts()
            .unwrap()
            .iter()
            .all(|item| item.account_id != account.account_id));
    }

    #[test]
    fn failed_refresh_retains_last_successful_overview() {
        let cache = OverviewCache::default();
        let overview = prism_providers::DemoProvider.fetch_overview().unwrap();
        cache.record_success(overview.clone());
        cache.record_failure(PublicError {
            code: "network_error".into(),
            message: "offline".into(),
        });
        assert!(cache.snapshot().unwrap().demo);
        let status = cache.status();
        assert!(status.stale);
        assert_eq!(status.error.unwrap().code, "network_error");
        assert!(!status.in_flight);
    }

    #[test]
    fn refresh_start_notification_failure_is_reported_without_fetching() {
        let service = AccountService::open_in_memory(Arc::new(MockSecretStore::new())).unwrap();
        service.get_overview().unwrap();
        let result = service.refresh_accounts_with_status(|status| {
            assert!(status.in_flight);
            Err(PublicError {
                code: "event_error".into(),
                message: "Could not notify windows".into(),
            })
        });
        assert_eq!(result.unwrap_err().code, "event_error");
        let status = service.refresh_status();
        assert!(!status.in_flight);
        assert!(status.stale);
        assert_eq!(status.error.unwrap().code, "event_error");
    }

    #[test]
    fn notification_dedup_isolated_by_account_window_cycle_and_threshold() {
        let cache = OverviewCache::default();
        assert!(cache.should_notify("a", "window", "cycle-1", 15));
        assert!(!cache.should_notify("a", "window", "cycle-1", 15));
        assert!(cache.should_notify("a", "window", "cycle-1", 10));
        assert!(cache.should_notify("a", "window", "cycle-2", 15));
        assert!(cache.should_notify("b", "window", "cycle-1", 15));
    }

    #[test]
    fn demo_is_explicit_opt_in_and_never_auto_seeded() {
        let secrets = Arc::new(MockSecretStore::new());
        let service = AccountService::open_in_memory(secrets).unwrap();
        let providers = service.list_providers();
        let ids: Vec<&str> = providers
            .iter()
            .map(|provider| provider.id.as_str())
            .collect();
        assert_eq!(
            ids,
            [
                "deepseek",
                "demo",
                "glm-coding-cn",
                "glm-coding-global",
                "kimi-code-cn",
                "kimi-code-global",
                "kimi-open-platform-cn",
                "kimi-open-platform-global",
                "mimo-balance",
                "mimo-token-plan",
                "minimax-cn",
                "minimax-global",
                "openrouter",
            ]
        );
        let deepseek = providers.iter().find(|p| p.id == "deepseek").unwrap();
        assert!(!deepseek.quota_read);
        assert!(deepseek.balance_read);
        let token_plan = providers
            .iter()
            .find(|p| p.id == "mimo-token-plan")
            .unwrap();
        assert!(token_plan.quota_read);
        assert!(!token_plan.balance_read);

        // A fresh install starts empty: neither overview nor refresh seeds demo.
        let initial = service.get_overview().unwrap();
        assert!(initial.accounts.is_empty());
        assert!(!initial.demo, "an empty overview is not demo data");
        let refreshed = service.refresh_accounts().unwrap();
        assert!(refreshed.accounts.is_empty());
        assert!(service.list_accounts().unwrap().is_empty());
        let status = service.refresh_status();
        assert!(!status.in_flight);
        assert!(!status.stale);
        assert!(status.last_success_at.is_some());

        // Demo only appears after an explicit load_demo call.
        let demo = service.load_demo().unwrap();
        assert_eq!(demo.accounts.len(), 3);
        assert!(demo.demo);
        assert_eq!(service.list_accounts().unwrap().len(), 3);

        // Refresh keeps the loaded demo accounts (they are stored fixtures).
        let after_refresh = service.refresh_accounts().unwrap();
        assert_eq!(after_refresh.accounts.len(), 3);

        // remove_demo clears all demo accounts and their snapshots.
        let clean = service.remove_demo().unwrap();
        assert!(clean.accounts.is_empty());
        assert!(!clean.demo);
        assert!(service.list_accounts().unwrap().is_empty());
    }

    #[test]
    fn reopening_a_real_database_clears_legacy_demo_accounts() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("accounts.sqlite");
        let demo = prism_providers::DemoProvider.fetch_overview().unwrap();
        {
            let store = SqliteStore::open(&path).unwrap();
            for account in &demo.accounts {
                store
                    .save_account(&StoredAccount {
                        account_id: account.account_id.clone(),
                        provider_id: "demo".into(),
                        provider_name: account.provider_name.clone(),
                        alias: account.alias.clone(),
                        credential_ref: None,
                        enabled: true,
                        created_at: account.snapshot.observed_at,
                    })
                    .unwrap();
                store.save_account_snapshot(account).unwrap();
            }
            store
                .save_account(&StoredAccount {
                    account_id: "account-real".into(),
                    provider_id: "openrouter".into(),
                    provider_name: "OpenRouter".into(),
                    alias: "Real".into(),
                    credential_ref: None,
                    enabled: true,
                    created_at: Utc::now(),
                })
                .unwrap();
        }

        let service = AccountService::open(&path, Arc::new(MockSecretStore::new())).unwrap();
        let accounts = service.list_accounts().unwrap();
        assert_eq!(accounts.len(), 1);
        assert_eq!(accounts[0].account_id, "account-real");
        assert_eq!(
            service.get_account("demo-1").unwrap_err().code,
            "account_not_found"
        );
    }

    #[test]
    fn account_update_is_isolated_and_remove_is_consistent() {
        let secrets = Arc::new(MockSecretStore::new());
        let service = AccountService::open_in_memory(secrets.clone()).unwrap();
        let first = service
            .add_account(AddAccountInput {
                provider_id: "demo".into(),
                alias: "First".into(),
            })
            .unwrap();
        let second = service
            .add_account(AddAccountInput {
                provider_id: "demo".into(),
                alias: "Second".into(),
            })
            .unwrap();

        let updated = service
            .update_account(
                &first.account_id,
                UpdateAccountInput {
                    alias: Some("Renamed".into()),
                    enabled: Some(false),
                },
            )
            .unwrap();
        assert_eq!(updated.alias, "Renamed");
        assert!(!updated.enabled);

        let unchanged = service
            .list_accounts()
            .unwrap()
            .into_iter()
            .find(|account| account.account_id == second.account_id)
            .unwrap();
        assert_eq!(unchanged.alias, "Second");
        assert!(unchanged.enabled);

        assert!(service.remove_account(&first.account_id).unwrap());
        assert!(matches!(
            service.remove_account(&first.account_id),
            Err(PublicError { ref code, .. }) if code == "account_not_found"
        ));
    }

    #[test]
    fn demo_refresh_preserves_user_account_alias() {
        let secrets = Arc::new(MockSecretStore::new());
        let service = AccountService::open_in_memory(secrets).unwrap();
        service.load_demo().unwrap();
        let account = service.list_accounts().unwrap().into_iter().next().unwrap();
        let updated = service
            .update_account(
                &account.account_id,
                UpdateAccountInput {
                    alias: Some("My renamed account".into()),
                    enabled: None,
                },
            )
            .unwrap();
        assert_eq!(updated.alias, "My renamed account");

        service.refresh_accounts().unwrap();
        let after_refresh = service
            .list_accounts()
            .unwrap()
            .into_iter()
            .find(|item| item.account_id == account.account_id)
            .unwrap();
        assert_eq!(after_refresh.alias, "My renamed account");
    }

    #[test]
    fn remove_account_removes_matching_secret_reference() {
        let secrets = Arc::new(MockSecretStore::new());
        let service = AccountService::open_in_memory(secrets.clone()).unwrap();
        let reference = SecretRef::new("account:demo").unwrap();
        secrets
            .set(&reference, &SecretValue::new("private").unwrap())
            .unwrap();

        let account = StoredAccount {
            account_id: "secure-account".into(),
            provider_id: "demo".into(),
            provider_name: "Offline Demo".into(),
            alias: "Secure".into(),
            credential_ref: Some(reference.as_str().into()),
            enabled: true,
            created_at: Utc::now(),
        };
        {
            let store = service.store.lock().unwrap();
            store.save_account(&account).unwrap();
        }

        assert!(service.remove_account("secure-account").unwrap());
        assert!(matches!(
            secrets.get(&reference),
            Err(prism_security::SecretError::NotFound)
        ));
    }

    #[test]
    fn get_account_returns_summary_snapshot_and_evidence() {
        let secrets = Arc::new(MockSecretStore::new());
        let service = AccountService::open_in_memory(secrets).unwrap();
        // demo fixtures are opt-in; loading them stores snapshots for details
        service.load_demo().unwrap();

        let detail = service.get_account("demo-1").unwrap();
        assert_eq!(detail.summary.account_id, "demo-1");
        assert_eq!(detail.summary.provider_id, "demo");
        assert!(detail.summary.enabled);
        let snapshot = detail.snapshot.expect("demo account carries a snapshot");
        assert!(matches!(snapshot.source, SourceKind::Demo));
        let evidence = detail.evidence.expect("demo provider has evidence");
        assert!(matches!(
            evidence.status,
            prism_core::ProviderEvidenceStatus::Verified
        ));
    }

    #[test]
    fn get_account_reports_unknown_ids_as_account_not_found() {
        let secrets = Arc::new(MockSecretStore::new());
        let service = AccountService::open_in_memory(secrets).unwrap();
        let error = service.get_account("account-missing").unwrap_err();
        assert_eq!(error.code, "account_not_found");
    }

    #[test]
    fn get_account_reports_a_missing_snapshot_before_first_refresh() {
        let secrets = Arc::new(MockSecretStore::new());
        let service = AccountService::open_in_memory(secrets).unwrap();
        let account = service
            .add_account(AddAccountInput {
                provider_id: "demo".into(),
                alias: "Manual".into(),
            })
            .unwrap();

        let detail = service.get_account(&account.account_id).unwrap();
        assert_eq!(detail.summary.alias, "Manual");
        // nothing has refreshed yet — the snapshot is honestly absent, not zeroed
        assert!(detail.snapshot.is_none());
        assert!(detail.evidence.is_some());
    }

    #[test]
    fn get_account_exposes_only_the_credential_reference() {
        let secrets = Arc::new(MockSecretStore::new());
        let provider = Arc::new(FakeProvider::new(vec![Ok(snapshot("68.0"))]));
        let service = test_service(secrets, provider);
        let account = service
            .connect_credentialed(
                "openrouter",
                "Personal".into(),
                "synthetic-private-key".into(),
            )
            .unwrap();

        let detail = service.get_account(&account.account_id).unwrap();
        // the only credential-shaped field is the non-sensitive reference that
        // list_accounts already exposes — never the key itself
        assert_eq!(detail.summary.credential_ref, account.credential_ref);
        assert_eq!(
            detail.summary.credential_ref.as_deref(),
            Some(format!("account:{}", account.account_id).as_str())
        );
        assert!(detail.snapshot.is_some());
    }

    #[test]
    fn settings_default_to_chinese_and_persist_across_reopen() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("settings.sqlite");
        let defaults = AppSettings::default();
        assert_eq!(defaults.language, "zh");
        assert_eq!(defaults.theme, "system");
        assert_eq!(defaults.refresh_interval_secs, 300);
        assert_eq!(defaults.low_threshold, 15);
        assert!(defaults.notifications_enabled);
        assert!(!defaults.quiet_hours);
        assert!(!defaults.tray_hint_seen);
        {
            let service = AccountService::open(&path, Arc::new(MockSecretStore::new())).unwrap();
            assert_eq!(service.settings(), defaults);
            let updated = AppSettings {
                language: "en".into(),
                theme: "light".into(),
                refresh_interval_secs: 900,
                low_threshold: 25,
                notifications_enabled: false,
                quiet_hours: true,
                tray_hint_seen: true,
            };
            assert_eq!(service.update_settings(updated.clone()).unwrap(), updated);
        }
        let reopened = AccountService::open(&path, Arc::new(MockSecretStore::new())).unwrap();
        assert_eq!(reopened.settings().language, "en");
        assert_eq!(reopened.settings().theme, "light");
        assert_eq!(reopened.settings().refresh_interval_secs, 900);
        assert_eq!(reopened.settings().low_threshold, 25);
        assert!(!reopened.settings().notifications_enabled);
        assert!(reopened.settings().quiet_hours);
        assert!(reopened.settings().tray_hint_seen);
    }

    #[test]
    fn invalid_settings_are_rejected_without_overwriting_saved_values() {
        let service = AccountService::open_in_memory(Arc::new(MockSecretStore::new())).unwrap();
        for invalid in [
            AppSettings {
                language: "fr".into(),
                ..AppSettings::default()
            },
            AppSettings {
                theme: "sepia".into(),
                ..AppSettings::default()
            },
            AppSettings {
                refresh_interval_secs: 7,
                ..AppSettings::default()
            },
            AppSettings {
                low_threshold: 0,
                ..AppSettings::default()
            },
            AppSettings {
                low_threshold: 101,
                ..AppSettings::default()
            },
        ] {
            assert_eq!(
                service.update_settings(invalid).unwrap_err().code,
                "invalid_settings"
            );
        }
        assert_eq!(service.settings(), AppSettings::default());
    }

    #[test]
    fn refresh_account_only_touches_the_target_account_and_rejects_unknown_ids() {
        let secrets = Arc::new(MockSecretStore::new());
        let provider = Arc::new(FakeProvider::new(vec![
            Ok(snapshot("10")),
            Ok(snapshot("20")),
            Ok(snapshot("11")),
        ]));
        let service = test_service(secrets, provider);
        let first = service
            .connect_credentialed("openrouter", "First".into(), "synthetic-key-1".into())
            .unwrap();
        let second = service
            .connect_credentialed("openrouter", "Second".into(), "synthetic-key-2".into())
            .unwrap();

        let overview = service.refresh_account(&first.account_id).unwrap();
        assert_eq!(remaining(&overview, &first.account_id), "11");
        assert_eq!(remaining(&overview, &second.account_id), "20");
        assert_eq!(
            service.refresh_account("account-missing").unwrap_err().code,
            "account_not_found"
        );
    }
}
