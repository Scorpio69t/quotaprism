use crate::{
    check_credentialed_status, credentialed_http_error, CredentialedQuotaProvider,
    ProviderEvidenceCatalog,
};
use chrono::Utc;
use prism_core::{
    Period, ProviderCapabilities, ProviderMetadata, PublicError, QuotaSnapshot, QuotaWindow,
    SourceKind, Unit,
};
use prism_http::{HttpPolicy, HttpRequest, HttpTransport, SafeHttpClient};
use prism_security::SecretValue;
use serde_json::Value;
use std::sync::Arc;
use std::time::Duration;

const ENDPOINT: &str = "https://openrouter.ai/api/v1/key";

#[derive(Clone, Debug, PartialEq)]
pub struct OpenRouterKeyUsage {
    pub limit: Option<String>,
    pub limit_is_unlimited: bool,
    pub limit_remaining: Option<String>,
    pub usage: String,
    pub usage_daily: Option<String>,
    pub usage_weekly: Option<String>,
    pub usage_monthly: Option<String>,
    pub byok_usage: Option<String>,
    pub is_free_tier: Option<bool>,
    pub limit_reset: Option<String>,
    pub free_model_daily_requests: Option<FreeModelDailyRequests>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct FreeModelDailyRequests {
    pub used: String,
    pub limit: String,
    pub remaining: String,
}

pub struct OpenRouterProvider {
    transport: Arc<dyn HttpTransport>,
}

impl OpenRouterProvider {
    pub fn new() -> Result<Self, PublicError> {
        let policy = HttpPolicy::new(["openrouter.ai"], 512 * 1024, Duration::from_secs(15))
            .map_err(|error| credentialed_http_error("OpenRouter", error))?;
        let client = SafeHttpClient::new(policy)
            .map_err(|error| credentialed_http_error("OpenRouter", error))?;
        Ok(Self {
            transport: Arc::new(client),
        })
    }
}

impl CredentialedQuotaProvider for OpenRouterProvider {
    fn metadata(&self) -> ProviderMetadata {
        ProviderMetadata {
            id: "openrouter".into(),
            name: "OpenRouter".into(),
            description: "Read-only API key limits and usage".into(),
            demo: false,
            evidence: ProviderEvidenceCatalog::new().openrouter().clone(),
        }
    }

    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities {
            quota_read: true,
            balance_read: false,
        }
    }

    fn fetch_quota(&self, credential: &SecretValue) -> Result<QuotaSnapshot, PublicError> {
        let request = HttpRequest::get(ENDPOINT)
            .header("Authorization", format!("Bearer {}", credential.expose()));
        let response = self
            .transport
            .execute(request)
            .map_err(|error| credentialed_http_error("OpenRouter", error))?;
        check_credentialed_status("OpenRouter", "key usage", response.status)?;
        let payload: Value = serde_json::from_slice(&response.body).map_err(|_| schema_error())?;
        let usage = normalize_openrouter_key_usage(&payload)?;
        Ok(snapshot_from_usage(usage))
    }
}

pub fn normalize_openrouter_key_usage(payload: &Value) -> Result<OpenRouterKeyUsage, PublicError> {
    let data = payload
        .get("data")
        .and_then(Value::as_object)
        .ok_or_else(schema_error)?;
    let number = |name| match data.get(name) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::Number(value)) => {
            let raw = value.to_string();
            let amount = value.as_f64().ok_or_else(schema_error)?;
            if !amount.is_finite() || raw.starts_with('-') {
                return Err(schema_error());
            }
            Ok(Some(raw))
        }
        Some(_) => Err(schema_error()),
    };
    let limit_reset = match data.get("limit_reset") {
        None | Some(Value::Null) => None,
        Some(Value::String(value)) => Some(value.clone()),
        Some(_) => return Err(schema_error()),
    };
    let is_free_tier = match data.get("is_free_tier") {
        None | Some(Value::Null) => None,
        Some(Value::Bool(value)) => Some(*value),
        Some(_) => return Err(schema_error()),
    };
    let free_model_daily_requests = match data.get("free_model_daily_requests") {
        None | Some(Value::Null) => None,
        Some(Value::Object(requests)) => {
            let integer = |name| {
                requests
                    .get(name)
                    .and_then(Value::as_u64)
                    .map(|value| value.to_string())
                    .ok_or_else(schema_error)
            };
            Some(FreeModelDailyRequests {
                used: integer("used")?,
                limit: integer("limit")?,
                remaining: integer("remaining")?,
            })
        }
        Some(_) => return Err(schema_error()),
    };
    Ok(OpenRouterKeyUsage {
        limit: number("limit")?,
        limit_is_unlimited: matches!(data.get("limit"), Some(Value::Null)),
        limit_remaining: number("limit_remaining")?,
        usage: number("usage")?.ok_or_else(schema_error)?,
        usage_daily: number("usage_daily")?,
        usage_weekly: number("usage_weekly")?,
        usage_monthly: number("usage_monthly")?,
        byok_usage: number("byok_usage")?,
        is_free_tier,
        limit_reset,
        free_model_daily_requests,
    })
}

fn snapshot_from_usage(usage: OpenRouterKeyUsage) -> QuotaSnapshot {
    let limit_label = if usage.limit_is_unlimited {
        "Key credit limit · unlimited"
    } else {
        match usage.limit_reset.as_deref() {
            Some("daily") => "Key credit limit · daily",
            Some("weekly") => "Key credit limit · weekly",
            Some("monthly") => "Key credit limit · monthly",
            _ => "Key credit limit",
        }
    };
    let period = match (usage.limit_is_unlimited, usage.limit_reset.as_deref()) {
        (false, Some("daily" | "weekly" | "monthly")) => Period::Fixed,
        _ => Period::Unknown,
    };
    let mut windows = vec![QuotaWindow {
        window_id: "key-limit".into(),
        label: limit_label.into(),
        unit: Unit::Credit,
        period,
        used: None,
        remaining: usage.limit_remaining,
        limit: usage.limit,
        used_percent: None,
        remaining_percent: None,
        reset_at: None,
        next_recovery_at: None,
    }];
    for (id, label, value, period) in [
        (
            "usage-total",
            "Usage · all time",
            Some(usage.usage),
            Period::Unknown,
        ),
        (
            "usage-daily",
            "Usage · today (UTC)",
            usage.usage_daily,
            Period::Fixed,
        ),
        (
            "usage-weekly",
            "Usage · this week (UTC)",
            usage.usage_weekly,
            Period::Fixed,
        ),
        (
            "usage-monthly",
            "Usage · this month (UTC)",
            usage.usage_monthly,
            Period::Fixed,
        ),
    ] {
        if let Some(value) = value {
            windows.push(QuotaWindow {
                window_id: id.into(),
                label: label.into(),
                unit: Unit::Credit,
                period,
                used: Some(value),
                remaining: None,
                limit: None,
                used_percent: None,
                remaining_percent: None,
                reset_at: None,
                next_recovery_at: None,
            });
        }
    }
    if let Some(requests) = usage.free_model_daily_requests {
        windows.push(QuotaWindow {
            window_id: "free-model-daily".into(),
            label: "Free-model tier allowance · daily (UTC)".into(),
            unit: Unit::Request,
            period: Period::Fixed,
            used: Some(requests.used),
            remaining: Some(requests.remaining),
            limit: Some(requests.limit),
            used_percent: None,
            remaining_percent: None,
            reset_at: None,
            next_recovery_at: None,
        });
    }
    QuotaSnapshot {
        observed_at: Utc::now(),
        source: SourceKind::OfficialApi,
        windows,
        balances: Vec::new(),
        balance_sufficient: None,
    }
}

fn schema_error() -> PublicError {
    PublicError {
        code: "invalid_provider_response".into(),
        message: "OpenRouter key usage response is invalid".into(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use prism_http::{HttpError, HttpResponse};
    use std::sync::Mutex;

    struct FakeTransport {
        status: u16,
        body: Vec<u8>,
        request: Mutex<Option<HttpRequest>>,
    }

    impl HttpTransport for FakeTransport {
        fn execute(&self, request: HttpRequest) -> Result<HttpResponse, HttpError> {
            *self.request.lock().unwrap() = Some(request);
            Ok(HttpResponse {
                status: self.status,
                body: self.body.clone(),
                content_type: Some("application/json".into()),
            })
        }
    }

    fn provider(status: u16, body: &str) -> (OpenRouterProvider, Arc<FakeTransport>) {
        let transport = Arc::new(FakeTransport {
            status,
            body: body.as_bytes().to_vec(),
            request: Mutex::new(None),
        });
        (
            OpenRouterProvider {
                transport: transport.clone(),
            },
            transport,
        )
    }

    #[test]
    fn fetch_uses_only_official_endpoint_and_preserves_credit_precision() {
        let body = include_str!("../../../fixtures/providers/openrouter/key-usage.json");
        let (provider, transport) = provider(200, body);
        let snapshot = provider
            .fetch_quota(&SecretValue::new("synthetic-key").unwrap())
            .unwrap();
        let request = transport.request.lock().unwrap();
        let request = request.as_ref().unwrap();
        assert_eq!(request.url, ENDPOINT);
        assert_eq!(
            request.headers.get("Authorization").map(String::as_str),
            Some("Bearer synthetic-key")
        );
        assert_eq!(
            snapshot.windows[0].remaining.as_deref(),
            Some("406.543434502")
        );
        assert_eq!(snapshot.windows[0].limit.as_deref(), Some("500"));
        assert_eq!(snapshot.windows[0].used, None);
        assert_eq!(snapshot.windows[0].remaining_percent, None);
        assert_eq!(snapshot.windows[1].used.as_deref(), Some("420.006262049"));
        assert!(snapshot.balances.is_empty());
        let serialized = serde_json::to_string(&snapshot).unwrap();
        assert!(!serialized.contains("synthetic-key"));
        assert!(!serialized.contains("<OPENROUTER_API_KEY>"));
    }

    #[test]
    fn missing_fields_remain_unknown_and_free_requests_are_separate() {
        let body = r#"{"data":{"limit":null,"limit_remaining":null,"usage":0.000000000123456789,"free_model_daily_requests":{"used":1004,"limit":1000,"remaining":0}}}"#;
        let (fixture_provider, _) = provider(200, body);
        let snapshot = fixture_provider
            .fetch_quota(&SecretValue::new("synthetic-key").unwrap())
            .unwrap();
        assert_eq!(snapshot.windows[0].remaining, None);
        assert_eq!(snapshot.windows[0].label, "Key credit limit · unlimited");
        assert_eq!(
            snapshot.windows[1].used.as_deref(),
            Some("0.000000000123456789")
        );
        assert_eq!(snapshot.windows.len(), 3);
        assert!(matches!(snapshot.windows[2].unit, Unit::Request));
        assert_eq!(snapshot.windows[2].used.as_deref(), Some("1004"));
        assert_eq!(snapshot.windows[2].remaining.as_deref(), Some("0"));
        assert_eq!(snapshot.windows[2].used_percent, None);

        let (provider, _) = provider(200, r#"{"data":{"usage":0}}"#);
        let missing_limit = provider
            .fetch_quota(&SecretValue::new("synthetic-key").unwrap())
            .unwrap();
        assert_eq!(missing_limit.windows[0].label, "Key credit limit");
    }

    #[test]
    #[ignore = "requires an explicitly authorized OPENROUTER_API_KEY and makes a read-only network request"]
    fn authorized_openrouter_live_smoke() {
        let key = std::env::var("OPENROUTER_API_KEY")
            .expect("Set OPENROUTER_API_KEY in this process before running the live smoke");
        let credential = SecretValue::new(key).expect("The supplied API key must not be empty");
        let snapshot = OpenRouterProvider::new()
            .expect("OpenRouter client configuration failed")
            .fetch_quota(&credential)
            .expect("Authorized OpenRouter quota read failed");
        assert!(matches!(snapshot.source, SourceKind::OfficialApi));
        assert!(snapshot
            .windows
            .iter()
            .any(|window| window.window_id == "key-limit"));
        assert!(snapshot
            .windows
            .iter()
            .any(|window| window.window_id == "usage-total"));
    }

    #[test]
    fn failures_are_classified_without_returning_response_or_key() {
        for (status, code) in [
            (401, "auth_required"),
            (403, "permission_denied"),
            (429, "rate_limited"),
            (500, "upstream_unavailable"),
        ] {
            let (provider, _) = provider(status, "synthetic-secret-in-response");
            let error = provider
                .fetch_quota(&SecretValue::new("synthetic-key").unwrap())
                .unwrap_err();
            assert_eq!(error.code, code);
            assert!(!format!("{error:?}").contains("synthetic"));
        }
        for body in [
            "not json",
            r#"{"data":{"usage":-1}}"#,
            r#"{"data":{"usage":0,"limit":"not a number"}}"#,
            r#"{"data":{"limit":0}}"#,
        ] {
            let (provider, _) = provider(200, body);
            assert_eq!(
                provider
                    .fetch_quota(&SecretValue::new("synthetic-key").unwrap())
                    .unwrap_err()
                    .code,
                "invalid_provider_response"
            );
        }
    }
}
