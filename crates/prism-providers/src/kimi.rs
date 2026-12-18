use crate::{
    check_credentialed_status, credentialed_http_error, invalid_response, no_active_plan,
    parse_reset_time, CredentialedQuotaProvider, ProviderEvidenceCatalog, Region,
};
use chrono::{DateTime, Utc};
use prism_core::{
    Balance, BalanceKind, Period, ProviderCapabilities, ProviderEvidence, ProviderMetadata,
    PublicError, QuotaSnapshot, QuotaWindow, SourceKind, Unit,
};
use prism_http::{HttpPolicy, HttpRequest, HttpTransport, SafeHttpClient};
use prism_security::SecretValue;
use serde_json::Value;
use std::sync::Arc;
use std::time::Duration;

const CODE_PROVIDER: &str = "Kimi Code";
const CODE_CN_ENDPOINT: &str = "https://api.kimi.com/coding/v1/usages";
const CODE_GLOBAL_ENDPOINT: &str = "https://api.kimi.ai/coding/v1/usages";
const OPEN_PLATFORM_PROVIDER: &str = "Kimi Open Platform";
const OPEN_PLATFORM_CN_ENDPOINT: &str = "https://api.moonshot.cn/v1/users/me/balance";
const OPEN_PLATFORM_GLOBAL_ENDPOINT: &str = "https://api.moonshot.ai/v1/users/me/balance";

#[derive(Clone, Debug, PartialEq)]
pub struct KimiCodeWindow {
    pub used_percent: f64,
    pub remaining_percent: f64,
    pub reset_at: Option<DateTime<Utc>>,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct KimiCodeUsage {
    pub five_hour: Option<KimiCodeWindow>,
    pub weekly: Option<KimiCodeWindow>,
    pub monthly_total: Option<KimiCodeWindow>,
    pub monthly_code: Option<KimiCodeWindow>,
}

pub struct KimiCodeProvider {
    region: Region,
    transport: Arc<dyn HttpTransport>,
}

impl KimiCodeProvider {
    pub fn new(region: Region) -> Result<Self, PublicError> {
        let host = match region {
            Region::Cn => "api.kimi.com",
            Region::Global => "api.kimi.ai",
        };
        let policy = HttpPolicy::new([host], 512 * 1024, Duration::from_secs(15))
            .map_err(|error| credentialed_http_error(CODE_PROVIDER, error))?;
        let client = SafeHttpClient::new(policy)
            .map_err(|error| credentialed_http_error(CODE_PROVIDER, error))?;
        Ok(Self {
            region,
            transport: Arc::new(client),
        })
    }

    fn endpoint(&self) -> &'static str {
        match self.region {
            Region::Cn => CODE_CN_ENDPOINT,
            Region::Global => CODE_GLOBAL_ENDPOINT,
        }
    }

    fn provider_id(&self) -> String {
        format!("kimi-code-{}", self.region.suffix())
    }

    fn display_name(&self) -> String {
        format!("{CODE_PROVIDER} ({})", self.region.label())
    }
}

impl CredentialedQuotaProvider for KimiCodeProvider {
    fn metadata(&self) -> ProviderMetadata {
        ProviderMetadata {
            id: self.provider_id(),
            name: self.display_name(),
            description: "Read-only Kimi Code quota windows".into(),
            demo: false,
            evidence: ProviderEvidenceCatalog::new().kimi_code().clone(),
        }
    }

    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities {
            quota_read: true,
            balance_read: false,
        }
    }

    fn fetch_quota(&self, credential: &SecretValue) -> Result<QuotaSnapshot, PublicError> {
        let request = HttpRequest::get(self.endpoint())
            .header("Authorization", format!("Bearer {}", credential.expose()))
            .header("Accept", "application/json");
        let response = self
            .transport
            .execute(request)
            .map_err(|error| credentialed_http_error(CODE_PROVIDER, error))?;
        check_credentialed_status(CODE_PROVIDER, "Kimi Code usage", response.status)?;
        let payload: Value =
            serde_json::from_slice(&response.body).map_err(|_| invalid_response(CODE_PROVIDER))?;
        Ok(snapshot_from_usage(normalize_kimi_code_usage(&payload)?))
    }
}

fn number_value(value: &Value) -> Option<f64> {
    let number = match value {
        Value::String(text) => text.trim().parse::<f64>().ok()?,
        Value::Number(number) => number.as_f64()?,
        _ => return None,
    };
    number.is_finite().then_some(number)
}

fn window_from_counts(detail: &Value) -> Option<KimiCodeWindow> {
    let limit = number_value(detail.get("limit")?)?;
    let remaining = number_value(detail.get("remaining")?)?;
    if limit <= 0.0 || remaining < 0.0 || remaining > limit {
        return None;
    }
    let used = limit - remaining;
    Some(KimiCodeWindow {
        used_percent: used / limit * 100.0,
        remaining_percent: remaining / limit * 100.0,
        reset_at: parse_reset_time(detail.get("resetTime")),
    })
}

fn window_from_ratio(entry: &Value) -> Option<KimiCodeWindow> {
    let ratio = number_value(entry.get("used_ratio")?)?;
    if !(0.0..=1.0).contains(&ratio) {
        return None;
    }
    let used_percent = ratio * 100.0;
    Some(KimiCodeWindow {
        used_percent,
        remaining_percent: 100.0 - used_percent,
        reset_at: parse_reset_time(entry.get("reset_time")),
    })
}

/// Normalizes both documented-by-tooling Kimi Code usage shapes: the legacy
/// `limits[].detail` + top-level `usage` counts, and the newer `usages` object
/// whose `limit_5h`/`limit_7d`/`limit_month_*` entries carry a 0-1 ratio.
pub fn normalize_kimi_code_usage(payload: &Value) -> Result<KimiCodeUsage, PublicError> {
    let mut usage = KimiCodeUsage::default();
    if let Some(limits) = payload.get("limits").and_then(Value::as_array) {
        for limit in limits {
            if usage.five_hour.is_some() {
                break;
            }
            if let Some(detail) = limit.get("detail") {
                usage.five_hour = window_from_counts(detail);
            }
        }
    }
    if usage.weekly.is_none() {
        if let Some(top_level) = payload.get("usage") {
            usage.weekly = window_from_counts(top_level);
        }
    }
    if let Some(usages) = payload.get("usages").and_then(Value::as_object) {
        for (field, slot) in [
            ("limit_5h", 0),
            ("limit_7d", 1),
            ("limit_month_total", 2),
            ("limit_month_code", 3),
        ] {
            let Some(entry) = usages.get(field) else {
                continue;
            };
            let Some(window) = window_from_ratio(entry) else {
                continue;
            };
            match slot {
                0 if usage.five_hour.is_none() => usage.five_hour = Some(window),
                1 if usage.weekly.is_none() => usage.weekly = Some(window),
                2 if usage.monthly_total.is_none() => usage.monthly_total = Some(window),
                3 if usage.monthly_code.is_none() => usage.monthly_code = Some(window),
                _ => {}
            }
        }
    }
    if usage.five_hour.is_none()
        && usage.weekly.is_none()
        && usage.monthly_total.is_none()
        && usage.monthly_code.is_none()
    {
        return Err(no_active_plan(CODE_PROVIDER));
    }
    Ok(usage)
}

fn percent_window(
    window_id: &str,
    label: &str,
    period: Period,
    window: KimiCodeWindow,
) -> QuotaWindow {
    QuotaWindow {
        window_id: window_id.into(),
        label: label.into(),
        unit: Unit::Percent,
        period,
        used: None,
        remaining: None,
        limit: None,
        used_percent: Some(window.used_percent),
        remaining_percent: Some(window.remaining_percent),
        reset_at: window.reset_at,
        next_recovery_at: None,
    }
}

fn snapshot_from_usage(usage: KimiCodeUsage) -> QuotaSnapshot {
    let mut windows = Vec::new();
    for (window_id, label, period, window) in [
        (
            "five-hour",
            "5-hour window",
            Period::Rolling { seconds: 18_000 },
            usage.five_hour,
        ),
        ("weekly", "Weekly window", Period::Fixed, usage.weekly),
        (
            "monthly-total",
            "Monthly total quota",
            Period::Fixed,
            usage.monthly_total,
        ),
        (
            "monthly-code",
            "Monthly Code quota",
            Period::Fixed,
            usage.monthly_code,
        ),
    ] {
        if let Some(window) = window {
            windows.push(percent_window(window_id, label, period, window));
        }
    }
    QuotaSnapshot {
        observed_at: Utc::now(),
        source: SourceKind::OfficialApi,
        windows,
        balances: Vec::new(),
        balance_sufficient: None,
    }
}

pub struct KimiOpenPlatformProvider {
    region: Region,
    transport: Arc<dyn HttpTransport>,
}

impl KimiOpenPlatformProvider {
    pub fn new(region: Region) -> Result<Self, PublicError> {
        let host = match region {
            Region::Cn => "api.moonshot.cn",
            Region::Global => "api.moonshot.ai",
        };
        let policy = HttpPolicy::new([host], 512 * 1024, Duration::from_secs(15))
            .map_err(|error| credentialed_http_error(OPEN_PLATFORM_PROVIDER, error))?;
        let client = SafeHttpClient::new(policy)
            .map_err(|error| credentialed_http_error(OPEN_PLATFORM_PROVIDER, error))?;
        Ok(Self {
            region,
            transport: Arc::new(client),
        })
    }

    fn endpoint(&self) -> &'static str {
        match self.region {
            Region::Cn => OPEN_PLATFORM_CN_ENDPOINT,
            Region::Global => OPEN_PLATFORM_GLOBAL_ENDPOINT,
        }
    }

    fn currency(&self) -> &'static str {
        match self.region {
            Region::Cn => "CNY",
            Region::Global => "USD",
        }
    }

    fn evidence(&self) -> ProviderEvidence {
        let catalog = ProviderEvidenceCatalog::new();
        match self.region {
            Region::Cn => catalog.kimi_open_platform().domestic.clone(),
            Region::Global => catalog.kimi_open_platform().global.clone(),
        }
    }
}

impl CredentialedQuotaProvider for KimiOpenPlatformProvider {
    fn metadata(&self) -> ProviderMetadata {
        ProviderMetadata {
            id: format!("kimi-open-platform-{}", self.region.suffix()),
            name: format!("{OPEN_PLATFORM_PROVIDER} ({})", self.region.label()),
            description: "Read-only Kimi Open Platform balance".into(),
            demo: false,
            evidence: self.evidence(),
        }
    }

    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities {
            quota_read: false,
            balance_read: true,
        }
    }

    fn fetch_quota(&self, credential: &SecretValue) -> Result<QuotaSnapshot, PublicError> {
        let request = HttpRequest::get(self.endpoint())
            .header("Authorization", format!("Bearer {}", credential.expose()))
            .header("Accept", "application/json");
        let response = self
            .transport
            .execute(request)
            .map_err(|error| credentialed_http_error(OPEN_PLATFORM_PROVIDER, error))?;
        check_credentialed_status(OPEN_PLATFORM_PROVIDER, "account balance", response.status)?;
        let payload: Value = serde_json::from_slice(&response.body)
            .map_err(|_| invalid_response(OPEN_PLATFORM_PROVIDER))?;
        let balance = crate::normalize_kimi_open_platform_balance(&payload, self.currency())?;
        Ok(QuotaSnapshot {
            observed_at: Utc::now(),
            source: SourceKind::OfficialApi,
            windows: Vec::new(),
            balances: vec![
                Balance {
                    amount: Some(balance.available),
                    currency: balance.currency.clone(),
                    kind: Some(BalanceKind::Total),
                },
                Balance {
                    amount: Some(balance.voucher),
                    currency: balance.currency.clone(),
                    kind: Some(BalanceKind::Granted),
                },
                Balance {
                    amount: Some(balance.cash),
                    currency: balance.currency,
                    kind: Some(BalanceKind::ToppedUp),
                },
            ],
            balance_sufficient: None,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::millis_to_utc;
    use crate::test_support::FakeTransport;

    fn code_provider(
        region: Region,
        status: u16,
        body: &str,
    ) -> (KimiCodeProvider, Arc<FakeTransport>) {
        let transport = FakeTransport::new(status, body);
        (
            KimiCodeProvider {
                region,
                transport: transport.clone(),
            },
            transport,
        )
    }

    #[test]
    fn legacy_limits_and_usage_counts_normalize_to_percent_windows() {
        let payload: Value = serde_json::from_str(include_str!(
            "../../../fixtures/providers/kimi-code/usages-legacy.json"
        ))
        .unwrap();
        let usage = normalize_kimi_code_usage(&payload).unwrap();
        let five_hour = usage.five_hour.unwrap();
        assert!((five_hour.used_percent - 33.0).abs() < 1e-9);
        assert!((five_hour.remaining_percent - 67.0).abs() < 1e-9);
        assert_eq!(
            five_hour.reset_at.unwrap().to_rfc3339(),
            "2026-12-17T12:00:00+00:00"
        );
        let weekly = usage.weekly.unwrap();
        assert!((weekly.used_percent - 60.0).abs() < 1e-9);
        assert!((weekly.remaining_percent - 40.0).abs() < 1e-9);
        assert!(usage.monthly_total.is_none());
        assert!(usage.monthly_code.is_none());
    }

    #[test]
    fn ratio_shape_normalizes_all_four_windows() {
        let payload: Value = serde_json::from_str(include_str!(
            "../../../fixtures/providers/kimi-code/usages-ratio.json"
        ))
        .unwrap();
        let usage = normalize_kimi_code_usage(&payload).unwrap();
        assert!((usage.five_hour.unwrap().used_percent - 12.0).abs() < 1e-9);
        assert!((usage.weekly.as_ref().unwrap().used_percent - 50.0).abs() < 1e-9);
        assert!((usage.monthly_total.unwrap().used_percent - 25.0).abs() < 1e-9);
        assert!((usage.monthly_code.unwrap().used_percent - 10.0).abs() < 1e-9);
        assert_eq!(
            usage.weekly.unwrap().reset_at.unwrap().to_rfc3339(),
            "2026-12-20T00:00:00+00:00"
        );
    }

    #[test]
    fn invalid_or_empty_usage_is_rejected_not_zero() {
        let mut payload: Value =
            serde_json::from_str(r#"{"usages":{"limit_5h":{"used_ratio":1.5}}}"#).unwrap();
        assert_eq!(
            normalize_kimi_code_usage(&payload).unwrap_err().code,
            "no_active_plan"
        );
        payload = serde_json::from_str(r#"{"usages":{}}"#).unwrap();
        assert_eq!(
            normalize_kimi_code_usage(&payload).unwrap_err().code,
            "no_active_plan"
        );
        payload = serde_json::from_str(
            r#"{"limits":[{"detail":{"limit":"0","remaining":"0","resetTime":"2026-12-17T12:00:00Z"}}]}"#,
        )
        .unwrap();
        assert_eq!(
            normalize_kimi_code_usage(&payload).unwrap_err().code,
            "no_active_plan"
        );
    }

    #[test]
    fn fetch_uses_regional_endpoint_and_bearer_token() {
        let (provider, transport) = code_provider(
            Region::Cn,
            200,
            include_str!("../../../fixtures/providers/kimi-code/usages-ratio.json"),
        );
        let snapshot = provider
            .fetch_quota(&SecretValue::new("synthetic-kimi-key").unwrap())
            .unwrap();
        let request = transport.request.lock().unwrap();
        let request = request.as_ref().unwrap();
        assert_eq!(request.url, CODE_CN_ENDPOINT);
        assert_eq!(
            request.headers.get("Authorization").map(String::as_str),
            Some("Bearer synthetic-kimi-key")
        );
        assert!(matches!(snapshot.source, SourceKind::OfficialApi));
        assert_eq!(snapshot.windows.len(), 4);
        assert_eq!(snapshot.windows[0].window_id, "five-hour");
        assert!(matches!(snapshot.windows[0].unit, Unit::Percent));
        assert!(matches!(
            snapshot.windows[0].period,
            Period::Rolling { seconds: 18_000 }
        ));
        assert!(snapshot.balances.is_empty());
        assert_eq!(snapshot.balance_sufficient, None);

        let (global, transport) = code_provider(
            Region::Global,
            200,
            include_str!("../../../fixtures/providers/kimi-code/usages-legacy.json"),
        );
        global
            .fetch_quota(&SecretValue::new("synthetic-global-key").unwrap())
            .unwrap();
        assert_eq!(
            transport.request.lock().unwrap().as_ref().unwrap().url,
            CODE_GLOBAL_ENDPOINT
        );
    }

    #[test]
    fn http_failures_are_classified_without_echoing_the_key() {
        let (provider, _) = code_provider(Region::Cn, 401, "synthetic-secret-in-body");
        let error = provider
            .fetch_quota(&SecretValue::new("synthetic-kimi-key").unwrap())
            .unwrap_err();
        assert_eq!(error.code, "auth_required");
        assert!(!format!("{error:?}").contains("synthetic"));
    }

    #[test]
    fn open_platform_balance_maps_to_three_balance_kinds_and_currency() {
        let transport = FakeTransport::new(
            200,
            include_str!("../../../fixtures/providers/kimi-open-platform/balance-cn.json"),
        );
        let provider = KimiOpenPlatformProvider {
            region: Region::Cn,
            transport: transport.clone(),
        };
        let snapshot = provider
            .fetch_quota(&SecretValue::new("synthetic-kimi-key").unwrap())
            .unwrap();
        let request = transport.request.lock().unwrap();
        let request = request.as_ref().unwrap();
        assert_eq!(request.url, OPEN_PLATFORM_CN_ENDPOINT);
        assert_eq!(
            request.headers.get("Authorization").map(String::as_str),
            Some("Bearer synthetic-kimi-key")
        );
        assert_eq!(snapshot.balances.len(), 3);
        assert_eq!(snapshot.balances[0].kind, Some(BalanceKind::Total));
        assert_eq!(snapshot.balances[0].amount.as_deref(), Some("49.58894"));
        assert_eq!(snapshot.balances[0].currency, "CNY");
        assert_eq!(snapshot.balances[1].kind, Some(BalanceKind::Granted));
        assert_eq!(snapshot.balances[1].amount.as_deref(), Some("46.58893"));
        assert_eq!(snapshot.balances[2].kind, Some(BalanceKind::ToppedUp));
        assert_eq!(snapshot.balances[2].amount.as_deref(), Some("3.00001"));
        assert_eq!(snapshot.balance_sufficient, None);
        assert!(snapshot.windows.is_empty());

        let metadata = KimiOpenPlatformProvider {
            region: Region::Global,
            transport: FakeTransport::new(200, "{}"),
        }
        .metadata();
        assert_eq!(metadata.id, "kimi-open-platform-global");
        assert_eq!(metadata.name, "Kimi Open Platform (Global)");
        assert!(metadata
            .evidence
            .source_url
            .as_deref()
            .unwrap()
            .contains("platform.kimi.ai"));
    }

    #[test]
    #[ignore = "requires an explicitly authorized KIMI_CODE_CN_API_KEY and makes a read-only network request"]
    fn authorized_kimi_code_cn_live_smoke() {
        let key = std::env::var("KIMI_CODE_CN_API_KEY").unwrap_or_else(|_| {
            panic!("Set KIMI_CODE_CN_API_KEY in this process before running the live smoke")
        });
        let credential = SecretValue::new(key).expect("The supplied API key must not be empty");
        let snapshot = KimiCodeProvider::new(Region::Cn)
            .expect("Kimi Code client configuration failed")
            .fetch_quota(&credential)
            .expect("Authorized Kimi Code usage read failed");
        assert!(matches!(snapshot.source, SourceKind::OfficialApi));
        assert!(!snapshot.windows.is_empty());
    }

    #[test]
    #[ignore = "requires an explicitly authorized KIMI_CODE_GLOBAL_API_KEY and makes a read-only network request"]
    fn authorized_kimi_code_global_live_smoke() {
        let key = std::env::var("KIMI_CODE_GLOBAL_API_KEY").unwrap_or_else(|_| {
            panic!("Set KIMI_CODE_GLOBAL_API_KEY in this process before running the live smoke")
        });
        let credential = SecretValue::new(key).expect("The supplied API key must not be empty");
        let snapshot = KimiCodeProvider::new(Region::Global)
            .expect("Kimi Code client configuration failed")
            .fetch_quota(&credential)
            .expect("Authorized Kimi Code usage read failed");
        assert!(matches!(snapshot.source, SourceKind::OfficialApi));
        assert!(!snapshot.windows.is_empty());
    }

    #[test]
    #[ignore = "requires an explicitly authorized KIMI_OPEN_PLATFORM_CN_API_KEY and makes a read-only network request"]
    fn authorized_kimi_open_platform_cn_live_smoke() {
        let key = std::env::var("KIMI_OPEN_PLATFORM_CN_API_KEY").unwrap_or_else(|_| {
            panic!(
                "Set KIMI_OPEN_PLATFORM_CN_API_KEY in this process before running the live smoke"
            )
        });
        let credential = SecretValue::new(key).expect("The supplied API key must not be empty");
        let snapshot = KimiOpenPlatformProvider::new(Region::Cn)
            .expect("Kimi Open Platform client configuration failed")
            .fetch_quota(&credential)
            .expect("Authorized Kimi Open Platform balance read failed");
        assert_eq!(snapshot.balances.len(), 3);
    }

    #[test]
    #[ignore = "requires an explicitly authorized KIMI_OPEN_PLATFORM_GLOBAL_API_KEY and makes a read-only network request"]
    fn authorized_kimi_open_platform_global_live_smoke() {
        let key = std::env::var("KIMI_OPEN_PLATFORM_GLOBAL_API_KEY").unwrap_or_else(|_| {
            panic!(
                "Set KIMI_OPEN_PLATFORM_GLOBAL_API_KEY in this process before running the live smoke"
            )
        });
        let credential = SecretValue::new(key).expect("The supplied API key must not be empty");
        let snapshot = KimiOpenPlatformProvider::new(Region::Global)
            .expect("Kimi Open Platform client configuration failed")
            .fetch_quota(&credential)
            .expect("Authorized Kimi Open Platform balance read failed");
        assert_eq!(snapshot.balances.len(), 3);
    }

    #[test]
    fn millis_helper_is_utc() {
        assert_eq!(
            millis_to_utc(1_796_731_215_319).unwrap().to_rfc3339(),
            "2026-12-08T12:00:15.319+00:00"
        );
    }
}
