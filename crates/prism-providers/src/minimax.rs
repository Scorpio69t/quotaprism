use crate::{
    auth_rejected, check_credentialed_status, credentialed_http_error, invalid_response,
    millis_to_utc, no_active_plan, permission_denied, provider_business_error,
    CredentialedQuotaProvider, ProviderEvidenceCatalog, Region,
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

const PROVIDER: &str = "MiniMax";
const CN_ENDPOINT: &str = "https://api.minimax.cn/backend/account/token_plan/remains_percent";
const GLOBAL_ENDPOINT: &str = "https://api.minimax.io/backend/account/token_plan/remains_percent";

#[derive(Clone, Debug, PartialEq)]
pub struct MiniMaxWindow {
    pub used_percent: f64,
    pub remaining_percent: f64,
    pub reset_at: Option<DateTime<Utc>>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct MiniMaxUsage {
    pub five_hour: Option<MiniMaxWindow>,
    pub weekly: Option<MiniMaxWindow>,
}

pub struct MiniMaxProvider {
    region: Region,
    transport: Arc<dyn HttpTransport>,
}

impl MiniMaxProvider {
    pub fn new(region: Region) -> Result<Self, PublicError> {
        let host = match region {
            Region::Cn => "api.minimax.cn",
            Region::Global => "api.minimax.io",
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

impl CredentialedQuotaProvider for MiniMaxProvider {
    fn metadata(&self) -> ProviderMetadata {
        ProviderMetadata {
            id: format!("minimax-{}", self.region.suffix()),
            name: format!("MiniMax M Plan ({})", self.region.label()),
            description: "Read-only MiniMax M Plan usage percentages".into(),
            demo: false,
            evidence: ProviderEvidenceCatalog::new().minimax().clone(),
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
            .header("Authorization", format!("Bearer {}", credential.expose()));
        let response = self
            .transport
            .execute(request)
            .map_err(|error| credentialed_http_error(PROVIDER, error))?;
        check_credentialed_status(PROVIDER, "M Plan usage", response.status)?;
        let payload: Value =
            serde_json::from_slice(&response.body).map_err(|_| invalid_response(PROVIDER))?;
        Ok(snapshot_from_usage(normalize_minimax_usage(&payload)?))
    }
}

fn percent_value(value: &Value) -> Option<f64> {
    let parsed = match value {
        Value::String(text) => text.trim().strip_suffix('%')?.trim().parse::<f64>().ok()?,
        Value::Number(number) => number.as_f64()?,
        _ => return None,
    };
    (parsed.is_finite() && (0.0..=100.0).contains(&parsed)).then_some(parsed)
}

fn bucket(
    item: &Value,
    prefix: &str,
    reset_field: &str,
) -> Result<Option<MiniMaxWindow>, PublicError> {
    let status = item.get(format!("{prefix}_status")).and_then(Value::as_i64);
    if status == Some(3) {
        return Ok(None);
    }
    let used = item
        .get(format!("{prefix}_used_percent"))
        .and_then(percent_value)
        .ok_or_else(|| invalid_response(PROVIDER))?;
    let total = item
        .get(format!("{prefix}_total_percent"))
        .and_then(percent_value)
        .ok_or_else(|| invalid_response(PROVIDER))?;
    if total <= 0.0 || used > total {
        return Err(invalid_response(PROVIDER));
    }
    let used_percent = used / total * 100.0;
    let reset_at = item
        .get(reset_field)
        .and_then(Value::as_i64)
        .and_then(millis_to_utc);
    Ok(Some(MiniMaxWindow {
        used_percent,
        remaining_percent: 100.0 - used_percent,
        reset_at,
    }))
}

/// Normalizes `GET /backend/account/token_plan/remains_percent`. Only the
/// `general` pool is read; status 3 means that window does not apply to the
/// current plan and is omitted instead of being shown as 100% remaining.
pub fn normalize_minimax_usage(payload: &Value) -> Result<MiniMaxUsage, PublicError> {
    if let Some(base) = payload.get("base_resp") {
        let status_code = base.get("status_code").and_then(Value::as_i64);
        match status_code {
            Some(0) => {}
            Some(1016) => return Err(auth_rejected(PROVIDER)),
            Some(1003) => return Err(permission_denied(PROVIDER, "M Plan usage")),
            Some(_) => return Err(provider_business_error(PROVIDER)),
            None => return Err(invalid_response(PROVIDER)),
        }
    }
    let remains = payload
        .get("model_remains")
        .and_then(Value::as_array)
        .ok_or_else(|| invalid_response(PROVIDER))?;
    let Some(general) = remains
        .iter()
        .find(|item| item.get("model_name").and_then(Value::as_str) == Some("general"))
    else {
        return Err(no_active_plan(PROVIDER));
    };
    let five_hour = bucket(general, "current_interval", "end_time")?;
    let weekly = bucket(general, "current_weekly", "weekly_end_time")?;
    if five_hour.is_none() && weekly.is_none() {
        return Err(no_active_plan(PROVIDER));
    }
    Ok(MiniMaxUsage { five_hour, weekly })
}

fn window(window_id: &str, label: &str, period: Period, window: MiniMaxWindow) -> QuotaWindow {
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

fn snapshot_from_usage(usage: MiniMaxUsage) -> QuotaSnapshot {
    let mut windows = Vec::new();
    if let Some(five_hour) = usage.five_hour {
        windows.push(window(
            "five-hour",
            "5-hour window",
            Period::Rolling { seconds: 18_000 },
            five_hour,
        ));
    }
    if let Some(weekly) = usage.weekly {
        windows.push(window("weekly", "Weekly window", Period::Fixed, weekly));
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

    fn provider(region: Region, status: u16, body: &str) -> (MiniMaxProvider, Arc<FakeTransport>) {
        let transport = FakeTransport::new(status, body);
        (
            MiniMaxProvider {
                region,
                transport: transport.clone(),
            },
            transport,
        )
    }

    #[test]
    fn official_fixture_normalizes_five_hour_and_weekly_percentages() {
        let payload: Value = serde_json::from_str(include_str!(
            "../../../fixtures/providers/minimax/remains-percent.json"
        ))
        .unwrap();
        let usage = normalize_minimax_usage(&payload).unwrap();
        let five_hour = usage.five_hour.unwrap();
        assert!((five_hour.used_percent - 8.0).abs() < 1e-9);
        assert!((five_hour.remaining_percent - 92.0).abs() < 1e-9);
        assert_eq!(
            five_hour.reset_at.unwrap().to_rfc3339(),
            "2026-12-08T12:00:15.319+00:00"
        );
        let weekly = usage.weekly.unwrap();
        assert!((weekly.used_percent - 19.0).abs() < 1e-9);
        assert!((weekly.remaining_percent - 81.0).abs() < 1e-9);
        assert_eq!(
            weekly.reset_at.unwrap().to_rfc3339(),
            "2026-12-14T18:52:32.477+00:00"
        );
    }

    #[test]
    fn status_three_omits_the_window_and_zero_percent_is_preserved() {
        let payload: Value = serde_json::from_str(
            r#"{"model_remains":[{"model_name":"general","current_interval_used_percent":"0%","current_interval_total_percent":"100%","current_interval_status":1,"end_time":1796731215319,"current_weekly_used_percent":"100%","current_weekly_total_percent":"100%","current_weekly_status":2,"weekly_end_time":1797274352477}],"base_resp":{"status_code":0,"status_msg":"success"}}"#,
        )
        .unwrap();
        let usage = normalize_minimax_usage(&payload).unwrap();
        assert_eq!(usage.five_hour.as_ref().unwrap().used_percent, 0.0);
        assert_eq!(usage.weekly.as_ref().unwrap().used_percent, 100.0);
        assert_eq!(usage.weekly.as_ref().unwrap().remaining_percent, 0.0);

        let scale: Value = serde_json::from_str(
            r#"{"model_remains":[{"model_name":"general","current_interval_used_percent":"8%","current_interval_total_percent":"100%","current_interval_status":3,"end_time":1796731215319,"current_weekly_used_percent":"40%","current_weekly_total_percent":"100%","current_weekly_status":1,"weekly_end_time":1797274352477}],"base_resp":{"status_code":0,"status_msg":"success"}}"#,
        )
        .unwrap();
        let usage = normalize_minimax_usage(&scale).unwrap();
        assert!(usage.five_hour.is_none());
        assert_eq!(usage.weekly.unwrap().used_percent, 40.0);
    }

    #[test]
    fn business_errors_map_to_honest_codes() {
        for (code, expected) in [
            (1016, "auth_required"),
            (1003, "permission_denied"),
            (999, "provider_error"),
        ] {
            let payload = serde_json::json!({
                "model_remains": [],
                "base_resp": {"status_code": code, "status_msg": "synthetic-secret"}
            });
            let error = normalize_minimax_usage(&payload).unwrap_err();
            assert_eq!(error.code, expected);
            assert!(!format!("{error:?}").contains("synthetic"));
        }
        let payload: Value = serde_json::from_str(
            r#"{"model_remains":[{"model_name":"general","current_interval_used_percent":"120%","current_interval_total_percent":"100%","current_interval_status":1}],"base_resp":{"status_code":0}}"#,
        )
        .unwrap();
        assert_eq!(
            normalize_minimax_usage(&payload).unwrap_err().code,
            "invalid_provider_response"
        );
        let payload: Value = serde_json::from_str(
            r#"{"model_remains":[{"model_name":"general","current_interval_used_percent":"8%","current_interval_total_percent":"100%","current_interval_status":3,"current_weekly_status":3}],"base_resp":{"status_code":0}}"#,
        )
        .unwrap();
        assert_eq!(
            normalize_minimax_usage(&payload).unwrap_err().code,
            "no_active_plan"
        );
    }

    #[test]
    fn fetch_uses_regional_endpoint_and_bearer_token() {
        let (cn, transport) = provider(
            Region::Cn,
            200,
            include_str!("../../../fixtures/providers/minimax/remains-percent.json"),
        );
        let snapshot = cn
            .fetch_quota(&SecretValue::new("synthetic-minimax-key").unwrap())
            .unwrap();
        let request = transport.request.lock().unwrap();
        let request = request.as_ref().unwrap();
        assert_eq!(request.url, CN_ENDPOINT);
        assert_eq!(
            request.headers.get("Authorization").map(String::as_str),
            Some("Bearer synthetic-minimax-key")
        );
        assert_eq!(snapshot.windows.len(), 2);
        assert_eq!(snapshot.windows[0].label, "5-hour window");
        assert!(matches!(snapshot.windows[0].unit, Unit::Percent));
        assert_eq!(snapshot.windows[1].label, "Weekly window");
        assert_eq!(snapshot.balance_sufficient, None);

        let (global, transport) = provider(
            Region::Global,
            200,
            include_str!("../../../fixtures/providers/minimax/remains-percent.json"),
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
    fn http_401_is_auth_required_without_echoing_body() {
        let (provider, _) = provider(Region::Cn, 401, "synthetic-secret");
        let error = provider
            .fetch_quota(&SecretValue::new("synthetic-minimax-key").unwrap())
            .unwrap_err();
        assert_eq!(error.code, "auth_required");
        assert!(!format!("{error:?}").contains("synthetic"));
    }

    #[test]
    #[ignore = "requires an explicitly authorized MINIMAX_CN_API_KEY and makes a read-only network request"]
    fn authorized_minimax_cn_live_smoke() {
        let key = std::env::var("MINIMAX_CN_API_KEY").unwrap_or_else(|_| {
            panic!("Set MINIMAX_CN_API_KEY in this process before running the live smoke")
        });
        let credential = SecretValue::new(key).expect("The supplied API key must not be empty");
        let snapshot = MiniMaxProvider::new(Region::Cn)
            .expect("MiniMax client configuration failed")
            .fetch_quota(&credential)
            .expect("Authorized MiniMax M Plan usage read failed");
        assert!(matches!(snapshot.source, SourceKind::OfficialApi));
        assert!(!snapshot.windows.is_empty());
    }

    #[test]
    #[ignore = "requires an explicitly authorized MINIMAX_GLOBAL_API_KEY and makes a read-only network request"]
    fn authorized_minimax_global_live_smoke() {
        let key = std::env::var("MINIMAX_GLOBAL_API_KEY").unwrap_or_else(|_| {
            panic!("Set MINIMAX_GLOBAL_API_KEY in this process before running the live smoke")
        });
        let credential = SecretValue::new(key).expect("The supplied API key must not be empty");
        let snapshot = MiniMaxProvider::new(Region::Global)
            .expect("MiniMax client configuration failed")
            .fetch_quota(&credential)
            .expect("Authorized MiniMax M Plan usage read failed");
        assert!(matches!(snapshot.source, SourceKind::OfficialApi));
        assert!(!snapshot.windows.is_empty());
    }
}
