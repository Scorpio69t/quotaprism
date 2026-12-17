use crate::{
    check_credentialed_status, credentialed_http_error, invalid_response, millis_to_utc,
    no_active_plan, provider_business_error, CredentialedQuotaProvider, ProviderEvidenceCatalog,
    Region,
};
use chrono::{DateTime, Utc};
use prism_core::{
    Period, ProviderCapabilities, ProviderMetadata, PublicError, QuotaSnapshot, QuotaWindow,
    SourceKind, Unit,
};
use prism_http::{HttpPolicy, HttpRequest, HttpTransport, SafeHttpClient};
use prism_security::SecretValue;
use serde_json::Value;
use std::sync::Arc;
use std::time::Duration;

const PROVIDER: &str = "GLM Coding Plan";
const CN_ENDPOINT: &str = "https://open.bigmodel.cn/api/monitor/usage/quota/limit";
const GLOBAL_ENDPOINT: &str = "https://api.z.ai/api/monitor/usage/quota/limit";

#[derive(Clone, Debug, PartialEq)]
pub struct GlmCodingWindow {
    pub used_percent: f64,
    pub remaining_percent: f64,
    pub reset_at: Option<DateTime<Utc>>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct GlmCodingUsage {
    pub five_hour: Option<GlmCodingWindow>,
    pub weekly: Option<GlmCodingWindow>,
    pub mcp_monthly: Option<GlmCodingWindow>,
}

pub struct GlmCodingProvider {
    region: Region,
    transport: Arc<dyn HttpTransport>,
}

impl GlmCodingProvider {
    pub fn new(region: Region) -> Result<Self, PublicError> {
        let host = match region {
            Region::Cn => "open.bigmodel.cn",
            Region::Global => "api.z.ai",
        };
        let policy = HttpPolicy::new([host], 512 * 1024, Duration::from_secs(15))
            .map_err(|error| credentialed_http_error(PROVIDER, error))?;
        let client = SafeHttpClient::new(policy)
            .map_err(|error| credentialed_http_error(PROVIDER, error))?;
        Ok(Self {
            region,
            transport: Arc::new(client),
        })
    }

    fn endpoint(&self) -> &'static str {
        match self.region {
            Region::Cn => CN_ENDPOINT,
            Region::Global => GLOBAL_ENDPOINT,
        }
    }
}

impl CredentialedQuotaProvider for GlmCodingProvider {
    fn metadata(&self) -> ProviderMetadata {
        ProviderMetadata {
            id: format!("glm-coding-{}", self.region.suffix()),
            name: format!("{PROVIDER} ({})", self.region.label()),
            description: "Read-only GLM Coding Plan quota percentages".into(),
            demo: false,
            evidence: ProviderEvidenceCatalog::new().glm().clone(),
        }
    }

    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities {
            quota_read: true,
            balance_read: false,
        }
    }

    fn fetch_quota(&self, credential: &SecretValue) -> Result<QuotaSnapshot, PublicError> {
        // The GLM quota endpoint expects the raw API key without a Bearer prefix.
        let request = HttpRequest::get(self.endpoint())
            .header("Authorization", credential.expose())
            .header("Content-Type", "application/json")
            .header("Accept-Language", "en-US,en");
        let response = self
            .transport
            .execute(request)
            .map_err(|error| credentialed_http_error(PROVIDER, error))?;
        check_credentialed_status(PROVIDER, "Coding Plan quota", response.status)?;
        let payload: Value =
            serde_json::from_slice(&response.body).map_err(|_| invalid_response(PROVIDER))?;
        Ok(snapshot_from_usage(normalize_glm_coding_usage(&payload)?))
    }
}

fn mentions_missing_coding_plan(message: &str) -> bool {
    let lower = message.to_lowercase();
    let compact: String = lower
        .chars()
        .filter(|character| !character.is_whitespace() && *character != '_' && *character != '-')
        .collect();
    compact.contains("codingplan")
        && [
            "不存在",
            "没有",
            "未开通",
            "not exist",
            "not found",
            "not have",
            "doesn't have",
            "no coding plan",
            "not subscribed",
        ]
        .iter()
        .any(|keyword| lower.contains(keyword))
}

fn percentage(item: &Value) -> Result<f64, PublicError> {
    let value = item
        .get("percentage")
        .and_then(Value::as_f64)
        .ok_or_else(|| invalid_response(PROVIDER))?;
    if !value.is_finite() || !(0.0..=100.0).contains(&value) {
        return Err(invalid_response(PROVIDER));
    }
    Ok(value)
}

fn reset_at(item: &Value) -> Option<DateTime<Utc>> {
    item.get("nextResetTime")
        .and_then(Value::as_i64)
        .and_then(millis_to_utc)
}

fn window(used_percent: f64, reset_at: Option<DateTime<Utc>>) -> GlmCodingWindow {
    GlmCodingWindow {
        used_percent,
        remaining_percent: 100.0 - used_percent,
        reset_at,
    }
}

/// Normalizes `GET /api/monitor/usage/quota/limit`. `unit: 3` entries are the
/// 5-hour window, `unit: 6` entries are weekly; unrecognized token buckets fall
/// back to reset-time ordering. `TIME_LIMIT` is the monthly MCP allowance.
pub fn normalize_glm_coding_usage(payload: &Value) -> Result<GlmCodingUsage, PublicError> {
    if payload.get("success").and_then(Value::as_bool) != Some(true) {
        let message = payload
            .get("msg")
            .and_then(Value::as_str)
            .unwrap_or_default();
        if mentions_missing_coding_plan(message) {
            return Err(no_active_plan(PROVIDER));
        }
        return Err(provider_business_error(PROVIDER));
    }
    let data = payload
        .get("data")
        .and_then(Value::as_object)
        .ok_or_else(|| invalid_response(PROVIDER))?;
    let mut five_hour: Option<GlmCodingWindow> = None;
    let mut weekly: Option<GlmCodingWindow> = None;
    let mut mcp_monthly: Option<GlmCodingWindow> = None;
    let mut unclassified: Vec<(Option<i64>, GlmCodingWindow)> = Vec::new();
    if let Some(limits) = data.get("limits").and_then(Value::as_array) {
        for item in limits {
            let limit_type = item.get("type").and_then(Value::as_str).unwrap_or("");
            if limit_type.eq_ignore_ascii_case("TIME_LIMIT") {
                if mcp_monthly.is_none() {
                    let used = percentage(item)?;
                    mcp_monthly = Some(window(used, reset_at(item)));
                }
                continue;
            }
            if !(limit_type.eq_ignore_ascii_case("TOKENS_LIMIT")
                || limit_type.eq_ignore_ascii_case("CREDIT_LIMIT"))
            {
                continue;
            }
            let used = percentage(item)?;
            let reset_ms = item.get("nextResetTime").and_then(Value::as_i64);
            let entry = window(used, reset_ms.and_then(millis_to_utc));
            match item.get("unit").and_then(Value::as_i64) {
                Some(3) if five_hour.is_none() => five_hour = Some(entry),
                Some(6) if weekly.is_none() => weekly = Some(entry),
                Some(3 | 6) => {}
                _ => unclassified.push((reset_ms, entry)),
            }
        }
    }
    unclassified.sort_by_key(|(reset, _)| (reset.is_some(), reset.unwrap_or(i64::MIN)));
    let mut fallback = unclassified.into_iter().map(|(_, entry)| entry);
    if five_hour.is_none() {
        five_hour = fallback.next();
    }
    if weekly.is_none() {
        weekly = fallback.next();
    }
    if five_hour.is_none() && weekly.is_none() && mcp_monthly.is_none() {
        return Err(no_active_plan(PROVIDER));
    }
    Ok(GlmCodingUsage {
        five_hour,
        weekly,
        mcp_monthly,
    })
}

fn percent_window(
    window_id: &str,
    label: &str,
    period: Period,
    window: GlmCodingWindow,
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

fn snapshot_from_usage(usage: GlmCodingUsage) -> QuotaSnapshot {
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
            "mcp-monthly",
            "MCP usage · monthly",
            Period::Fixed,
            usage.mcp_monthly,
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::FakeTransport;

    fn provider(
        region: Region,
        status: u16,
        body: &str,
    ) -> (GlmCodingProvider, Arc<FakeTransport>) {
        let transport = FakeTransport::new(status, body);
        (
            GlmCodingProvider {
                region,
                transport: transport.clone(),
            },
            transport,
        )
    }

    #[test]
    fn official_fixture_normalizes_five_hour_weekly_and_mcp_windows() {
        let payload: Value = serde_json::from_str(include_str!(
            "../../../fixtures/providers/glm-coding/quota-limit.json"
        ))
        .unwrap();
        let usage = normalize_glm_coding_usage(&payload).unwrap();
        let five_hour = usage.five_hour.unwrap();
        assert_eq!(five_hour.used_percent, 12.5);
        assert_eq!(five_hour.remaining_percent, 87.5);
        assert!(five_hour.reset_at.is_some());
        let weekly = usage.weekly.unwrap();
        assert_eq!(weekly.used_percent, 42.0);
        assert_eq!(weekly.remaining_percent, 58.0);
        let mcp = usage.mcp_monthly.unwrap();
        assert_eq!(mcp.used_percent, 30.0);
    }

    #[test]
    fn missing_unit_falls_back_to_reset_time_order() {
        let payload: Value = serde_json::from_str(
            r#"{"success":true,"data":{"limits":[{"type":"TOKENS_LIMIT","percentage":70,"nextResetTime":2000},{"type":"TOKENS_LIMIT","percentage":10,"nextResetTime":1000}]}}"#,
        )
        .unwrap();
        let usage = normalize_glm_coding_usage(&payload).unwrap();
        assert_eq!(usage.five_hour.unwrap().used_percent, 10.0);
        assert_eq!(usage.weekly.unwrap().used_percent, 70.0);
        assert!(usage.mcp_monthly.is_none());
    }

    #[test]
    fn no_plan_and_business_errors_are_not_zeroed_or_leaked() {
        let no_plan: Value = serde_json::from_str(
            r#"{"code":500,"msg":"当前用户不存在coding plan","success":false}"#,
        )
        .unwrap();
        assert_eq!(
            normalize_glm_coding_usage(&no_plan).unwrap_err().code,
            "no_active_plan"
        );
        let english: Value = serde_json::from_str(
            r#"{"success":false,"msg":"This user does not have a coding plan"}"#,
        )
        .unwrap();
        assert_eq!(
            normalize_glm_coding_usage(&english).unwrap_err().code,
            "no_active_plan"
        );
        let secret: Value =
            serde_json::from_str(r#"{"success":false,"msg":"synthetic-secret"}"#).unwrap();
        let error = normalize_glm_coding_usage(&secret).unwrap_err();
        assert_eq!(error.code, "provider_error");
        assert!(!format!("{error:?}").contains("synthetic"));
        let invalid: Value = serde_json::from_str(
            r#"{"success":true,"data":{"limits":[{"type":"TOKENS_LIMIT","unit":3,"percentage":150}]}}"#,
        )
        .unwrap();
        assert_eq!(
            normalize_glm_coding_usage(&invalid).unwrap_err().code,
            "invalid_provider_response"
        );
        let empty: Value =
            serde_json::from_str(r#"{"success":true,"data":{"limits":[]}}"#).unwrap();
        assert_eq!(
            normalize_glm_coding_usage(&empty).unwrap_err().code,
            "no_active_plan"
        );
    }

    #[test]
    fn fetch_sends_raw_authorization_header_without_bearer() {
        let (cn, transport) = provider(
            Region::Cn,
            200,
            include_str!("../../../fixtures/providers/glm-coding/quota-limit.json"),
        );
        let snapshot = cn
            .fetch_quota(&SecretValue::new("synthetic-glm-key").unwrap())
            .unwrap();
        let request = transport.request.lock().unwrap();
        let request = request.as_ref().unwrap();
        assert_eq!(request.url, CN_ENDPOINT);
        assert_eq!(
            request.headers.get("Authorization").map(String::as_str),
            Some("synthetic-glm-key")
        );
        assert_eq!(
            request.headers.get("Content-Type").map(String::as_str),
            Some("application/json")
        );
        assert_eq!(snapshot.windows.len(), 3);
        assert_eq!(snapshot.windows[0].label, "5-hour window");
        assert_eq!(snapshot.windows[2].label, "MCP usage · monthly");

        let (global, transport) = provider(
            Region::Global,
            200,
            include_str!("../../../fixtures/providers/glm-coding/quota-limit.json"),
        );
        global
            .fetch_quota(&SecretValue::new("synthetic-global-key").unwrap())
            .unwrap();
        assert_eq!(
            transport.request.lock().unwrap().as_ref().unwrap().url,
            GLOBAL_ENDPOINT
        );
    }

    #[test]
    fn http_403_is_permission_denied_without_echoing_the_key() {
        let (provider, _) = provider(Region::Cn, 403, "synthetic-secret");
        let error = provider
            .fetch_quota(&SecretValue::new("synthetic-glm-key").unwrap())
            .unwrap_err();
        assert_eq!(error.code, "permission_denied");
        assert!(!format!("{error:?}").contains("synthetic"));
    }

    #[test]
    #[ignore = "requires an explicitly authorized GLM_CODING_CN_API_KEY and makes a read-only network request"]
    fn authorized_glm_coding_cn_live_smoke() {
        let key = std::env::var("GLM_CODING_CN_API_KEY").unwrap_or_else(|_| {
            panic!("Set GLM_CODING_CN_API_KEY in this process before running the live smoke")
        });
        let credential = SecretValue::new(key).expect("The supplied API key must not be empty");
        let snapshot = GlmCodingProvider::new(Region::Cn)
            .expect("GLM Coding Plan client configuration failed")
            .fetch_quota(&credential)
            .expect("Authorized GLM Coding Plan usage read failed");
        assert!(matches!(snapshot.source, SourceKind::OfficialApi));
        assert!(!snapshot.windows.is_empty());
    }

    #[test]
    #[ignore = "requires an explicitly authorized GLM_CODING_GLOBAL_API_KEY and makes a read-only network request"]
    fn authorized_glm_coding_global_live_smoke() {
        let key = std::env::var("GLM_CODING_GLOBAL_API_KEY").unwrap_or_else(|_| {
            panic!("Set GLM_CODING_GLOBAL_API_KEY in this process before running the live smoke")
        });
        let credential = SecretValue::new(key).expect("The supplied API key must not be empty");
        let snapshot = GlmCodingProvider::new(Region::Global)
            .expect("GLM Coding Plan client configuration failed")
            .fetch_quota(&credential)
            .expect("Authorized GLM Coding Plan usage read failed");
        assert!(matches!(snapshot.source, SourceKind::OfficialApi));
        assert!(!snapshot.windows.is_empty());
    }
}
