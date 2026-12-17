use crate::{
    check_credentialed_status, credentialed_http_error, invalid_response, optional_decimal_field,
    CredentialedQuotaProvider, ProviderEvidenceCatalog,
};
use chrono::{DateTime, NaiveDateTime, Utc};
use prism_core::{
    quota_percent, Balance, BalanceKind, Period, ProviderCapabilities, ProviderMetadata,
    PublicError, QuotaSnapshot, QuotaWindow, SourceKind, Unit,
};
use prism_http::{HttpPolicy, HttpRequest, HttpTransport, SafeHttpClient};
use prism_security::SecretValue;
use serde_json::Value;
use std::collections::HashSet;
use std::sync::Arc;
use std::time::Duration;

const BALANCE_PROVIDER: &str = "Xiaomi MiMo Balance";
const TOKEN_PLAN_PROVIDER: &str = "Xiaomi MiMo Token Plan";
const BALANCE_ENDPOINT: &str = "https://api.xiaomimimo.com/v1/platform/balance";
const TOKEN_PLAN_ENDPOINT: &str = "https://token-plan-cn.xiaomimimo.com/v1/platform/token_plan";

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MimoBalance {
    pub is_available: bool,
    pub balance_infos: Vec<MimoBalanceInfo>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MimoBalanceInfo {
    pub currency: String,
    pub cash_balance: Option<String>,
    pub gift_balance: Option<String>,
    pub frozen_balance: Option<String>,
    pub credit_limit: Option<String>,
    pub credit_available: Option<String>,
    pub total_available: Option<String>,
}

pub struct MimoBalanceProvider {
    transport: Arc<dyn HttpTransport>,
}

impl MimoBalanceProvider {
    pub fn new() -> Result<Self, PublicError> {
        let policy = HttpPolicy::new(["api.xiaomimimo.com"], 512 * 1024, Duration::from_secs(15))
            .map_err(|error| credentialed_http_error(BALANCE_PROVIDER, error))?;
        let client = SafeHttpClient::new(policy)
            .map_err(|error| credentialed_http_error(BALANCE_PROVIDER, error))?;
        Ok(Self {
            transport: Arc::new(client),
        })
    }
}

impl CredentialedQuotaProvider for MimoBalanceProvider {
    fn metadata(&self) -> ProviderMetadata {
        ProviderMetadata {
            id: "mimo-balance".into(),
            name: BALANCE_PROVIDER.into(),
            description: "Read-only Xiaomi MiMo API balance".into(),
            demo: false,
            evidence: ProviderEvidenceCatalog::new().mimo_balance().clone(),
        }
    }

    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities {
            quota_read: false,
            balance_read: true,
        }
    }

    fn fetch_quota(&self, credential: &SecretValue) -> Result<QuotaSnapshot, PublicError> {
        let request = HttpRequest::get(BALANCE_ENDPOINT)
            .header("Authorization", format!("Bearer {}", credential.expose()));
        let response = self
            .transport
            .execute(request)
            .map_err(|error| credentialed_http_error(BALANCE_PROVIDER, error))?;
        check_credentialed_status(BALANCE_PROVIDER, "account balance", response.status)?;
        let payload: Value = serde_json::from_slice(&response.body)
            .map_err(|_| invalid_response(BALANCE_PROVIDER))?;
        Ok(snapshot_from_balance(normalize_mimo_balance(&payload)?))
    }
}

pub fn normalize_mimo_balance(payload: &Value) -> Result<MimoBalance, PublicError> {
    if let Some(object) = payload.get("object") {
        if object.as_str() != Some("balance") {
            return Err(invalid_response(BALANCE_PROVIDER));
        }
    }
    let is_available = payload
        .get("is_available")
        .and_then(Value::as_bool)
        .ok_or_else(|| invalid_response(BALANCE_PROVIDER))?;
    let infos = payload
        .get("balance_infos")
        .and_then(Value::as_array)
        .ok_or_else(|| invalid_response(BALANCE_PROVIDER))?;
    let mut currencies = HashSet::new();
    let mut balance_infos = Vec::with_capacity(infos.len());
    for info in infos {
        let object = info
            .as_object()
            .ok_or_else(|| invalid_response(BALANCE_PROVIDER))?;
        let currency = object
            .get("currency")
            .and_then(Value::as_str)
            .filter(|currency| {
                currency.len() == 3 && currency.bytes().all(|byte| byte.is_ascii_uppercase())
            })
            .ok_or_else(|| invalid_response(BALANCE_PROVIDER))?;
        if !currencies.insert(currency.to_string()) {
            return Err(invalid_response(BALANCE_PROVIDER));
        }
        balance_infos.push(MimoBalanceInfo {
            currency: currency.to_string(),
            cash_balance: optional_decimal_field(object, "cash_balance", BALANCE_PROVIDER)?,
            gift_balance: optional_decimal_field(object, "gift_balance", BALANCE_PROVIDER)?,
            frozen_balance: optional_decimal_field(object, "frozen_balance", BALANCE_PROVIDER)?,
            credit_limit: optional_decimal_field(object, "credit_limit", BALANCE_PROVIDER)?,
            credit_available: optional_decimal_field(object, "credit_available", BALANCE_PROVIDER)?,
            total_available: optional_decimal_field(object, "total_available", BALANCE_PROVIDER)?,
        });
    }
    Ok(MimoBalance {
        is_available,
        balance_infos,
    })
}

fn snapshot_from_balance(balance: MimoBalance) -> QuotaSnapshot {
    let mut balances = Vec::new();
    for info in balance.balance_infos {
        for (kind, amount) in [
            (BalanceKind::Total, info.total_available),
            (BalanceKind::Granted, info.gift_balance),
            (BalanceKind::ToppedUp, info.cash_balance),
        ] {
            balances.push(Balance {
                amount,
                currency: info.currency.clone(),
                kind: Some(kind),
            });
        }
    }
    QuotaSnapshot {
        observed_at: Utc::now(),
        source: SourceKind::OfficialApi,
        windows: Vec::new(),
        balances,
        balance_sufficient: Some(balance.is_available),
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MimoTokenPlan {
    pub plan_code: Option<String>,
    pub period_start_at: Option<DateTime<Utc>>,
    pub period_end_at: Option<DateTime<Utc>>,
    pub total_credits: u64,
    pub used_credits: u64,
    pub remaining_credits: u64,
}

pub struct MimoTokenPlanProvider {
    transport: Arc<dyn HttpTransport>,
}

impl MimoTokenPlanProvider {
    pub fn new() -> Result<Self, PublicError> {
        let policy = HttpPolicy::new(
            ["token-plan-cn.xiaomimimo.com"],
            512 * 1024,
            Duration::from_secs(15),
        )
        .map_err(|error| credentialed_http_error(TOKEN_PLAN_PROVIDER, error))?;
        let client = SafeHttpClient::new(policy)
            .map_err(|error| credentialed_http_error(TOKEN_PLAN_PROVIDER, error))?;
        Ok(Self {
            transport: Arc::new(client),
        })
    }
}

impl CredentialedQuotaProvider for MimoTokenPlanProvider {
    fn metadata(&self) -> ProviderMetadata {
        ProviderMetadata {
            id: "mimo-token-plan".into(),
            name: TOKEN_PLAN_PROVIDER.into(),
            description: "Read-only Xiaomi MiMo Token Plan credits".into(),
            demo: false,
            evidence: ProviderEvidenceCatalog::new().mimo_token_plan().clone(),
        }
    }

    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities {
            quota_read: true,
            balance_read: false,
        }
    }

    fn fetch_quota(&self, credential: &SecretValue) -> Result<QuotaSnapshot, PublicError> {
        let request = HttpRequest::get(TOKEN_PLAN_ENDPOINT)
            .header("Authorization", format!("Bearer {}", credential.expose()))
            .header("Accept", "application/json");
        let response = self
            .transport
            .execute(request)
            .map_err(|error| credentialed_http_error(TOKEN_PLAN_PROVIDER, error))?;
        check_credentialed_status(TOKEN_PLAN_PROVIDER, "Token Plan credits", response.status)?;
        let payload: Value = serde_json::from_slice(&response.body)
            .map_err(|_| invalid_response(TOKEN_PLAN_PROVIDER))?;
        let plan = normalize_mimo_token_plan(&payload)?;
        snapshot_from_token_plan(plan)
    }
}

fn parse_period_time(period: Option<&Value>, field: &str) -> Option<DateTime<Utc>> {
    let text = period?.get(field)?.as_str()?.trim();
    NaiveDateTime::parse_from_str(text, "%Y-%m-%d %H:%M:%S")
        .ok()
        .map(|naive| naive.and_utc())
}

pub fn normalize_mimo_token_plan(payload: &Value) -> Result<MimoTokenPlan, PublicError> {
    if let Some(object) = payload.get("object") {
        if object.as_str() != Some("token_plan") {
            return Err(invalid_response(TOKEN_PLAN_PROVIDER));
        }
    }
    let quota = payload
        .get("quota")
        .and_then(Value::as_object)
        .ok_or_else(|| invalid_response(TOKEN_PLAN_PROVIDER))?;
    let integer = |field: &str| {
        quota
            .get(field)
            .and_then(Value::as_u64)
            .ok_or_else(|| invalid_response(TOKEN_PLAN_PROVIDER))
    };
    let total_credits = integer("total_credits")?;
    let used_credits = integer("used_credits")?;
    let remaining_credits = integer("remaining_credits")?;
    if used_credits > total_credits || remaining_credits > total_credits {
        return Err(invalid_response(TOKEN_PLAN_PROVIDER));
    }
    let period = payload.get("period");
    Ok(MimoTokenPlan {
        plan_code: payload
            .get("plan_code")
            .and_then(Value::as_str)
            .map(str::to_string),
        period_start_at: parse_period_time(period, "start_at"),
        period_end_at: parse_period_time(period, "end_at"),
        total_credits,
        used_credits,
        remaining_credits,
    })
}

fn snapshot_from_token_plan(plan: MimoTokenPlan) -> Result<QuotaSnapshot, PublicError> {
    let (used_percent, remaining_percent) = if plan.total_credits > 0 {
        (
            quota_percent(Some(plan.used_credits), Some(plan.total_credits), None)?,
            quota_percent(Some(plan.remaining_credits), Some(plan.total_credits), None)?,
        )
    } else {
        (None, None)
    };
    Ok(QuotaSnapshot {
        observed_at: Utc::now(),
        source: SourceKind::OfficialApi,
        windows: vec![QuotaWindow {
            window_id: "token-plan-period".into(),
            label: "Token Plan credits".into(),
            unit: Unit::Credit,
            period: Period::Fixed,
            used: Some(plan.used_credits.to_string()),
            remaining: Some(plan.remaining_credits.to_string()),
            limit: Some(plan.total_credits.to_string()),
            used_percent,
            remaining_percent,
            reset_at: plan.period_end_at,
            next_recovery_at: None,
        }],
        balances: Vec::new(),
        balance_sufficient: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::FakeTransport;

    #[test]
    fn balance_fixture_preserves_decimal_strings_and_currency() {
        let payload: Value = serde_json::from_str(include_str!(
            "../../../fixtures/providers/mimo/balance.json"
        ))
        .unwrap();
        let balance = normalize_mimo_balance(&payload).unwrap();
        assert!(balance.is_available);
        let info = &balance.balance_infos[0];
        assert_eq!(info.currency, "CNY");
        assert_eq!(info.cash_balance.as_deref(), Some("10.50"));
        assert_eq!(info.gift_balance.as_deref(), Some("5.00"));
        assert_eq!(info.total_available.as_deref(), Some("15.50"));
        assert_eq!(info.frozen_balance.as_deref(), Some("1.00"));
    }

    #[test]
    fn balance_fetch_maps_total_granted_and_topped_up() {
        let transport = FakeTransport::new(
            200,
            include_str!("../../../fixtures/providers/mimo/balance.json"),
        );
        let provider = MimoBalanceProvider {
            transport: transport.clone(),
        };
        let snapshot = provider
            .fetch_quota(&SecretValue::new("synthetic-mimo-key").unwrap())
            .unwrap();
        let request = transport.request.lock().unwrap();
        let request = request.as_ref().unwrap();
        assert_eq!(request.url, BALANCE_ENDPOINT);
        assert_eq!(
            request.headers.get("Authorization").map(String::as_str),
            Some("Bearer synthetic-mimo-key")
        );
        assert_eq!(snapshot.balance_sufficient, Some(true));
        assert!(snapshot.windows.is_empty());
        assert_eq!(snapshot.balances.len(), 3);
        assert_eq!(snapshot.balances[0].kind, Some(BalanceKind::Total));
        assert_eq!(snapshot.balances[0].amount.as_deref(), Some("15.50"));
        assert_eq!(snapshot.balances[0].currency, "CNY");
        assert_eq!(snapshot.balances[1].kind, Some(BalanceKind::Granted));
        assert_eq!(snapshot.balances[1].amount.as_deref(), Some("5.00"));
        assert_eq!(snapshot.balances[2].kind, Some(BalanceKind::ToppedUp));
        assert_eq!(snapshot.balances[2].amount.as_deref(), Some("10.50"));
    }

    #[test]
    fn invalid_balance_payloads_are_rejected() {
        for body in [
            r#"{"object":"token_plan","is_available":true,"balance_infos":[]}"#,
            r#"{"is_available":true,"balance_infos":[{"currency":"CNY","total_available":"-1.00"}]}"#,
            r#"{"is_available":true,"balance_infos":[{"currency":"CNY","total_available":"1e9"}]}"#,
            r#"{"is_available":true,"balance_infos":[{"currency":"invalid"}]}"#,
            r#"{"is_available":true,"balance_infos":[{"currency":"CNY"},{"currency":"CNY"}]}"#,
            r#"{"is_available":"yes","balance_infos":[]}"#,
        ] {
            let payload: Value = serde_json::from_str(body).unwrap();
            assert_eq!(
                normalize_mimo_balance(&payload).unwrap_err().code,
                "invalid_provider_response"
            );
        }
    }

    #[test]
    fn token_plan_fixture_normalizes_credits_and_utc_period() {
        let payload: Value = serde_json::from_str(include_str!(
            "../../../fixtures/providers/mimo/token-plan.json"
        ))
        .unwrap();
        let plan = normalize_mimo_token_plan(&payload).unwrap();
        assert_eq!(plan.plan_code.as_deref(), Some("mimo-example-monthly"));
        assert_eq!(plan.total_credits, 1000);
        assert_eq!(plan.used_credits, 250);
        assert_eq!(plan.remaining_credits, 750);
        assert_eq!(
            plan.period_start_at.unwrap().to_rfc3339(),
            "2026-12-01T00:00:00+00:00"
        );
        assert_eq!(
            plan.period_end_at.unwrap().to_rfc3339(),
            "2027-01-01T00:00:00+00:00"
        );

        let transport = FakeTransport::new(
            200,
            include_str!("../../../fixtures/providers/mimo/token-plan.json"),
        );
        let provider = MimoTokenPlanProvider {
            transport: transport.clone(),
        };
        let snapshot = provider
            .fetch_quota(&SecretValue::new("synthetic-tp-key").unwrap())
            .unwrap();
        let request = transport.request.lock().unwrap();
        let request = request.as_ref().unwrap();
        assert_eq!(request.url, TOKEN_PLAN_ENDPOINT);
        assert_eq!(
            request.headers.get("Authorization").map(String::as_str),
            Some("Bearer synthetic-tp-key")
        );
        assert_eq!(snapshot.windows.len(), 1);
        let window = &snapshot.windows[0];
        assert!(matches!(window.unit, Unit::Credit));
        assert_eq!(window.used.as_deref(), Some("250"));
        assert_eq!(window.remaining.as_deref(), Some("750"));
        assert_eq!(window.limit.as_deref(), Some("1000"));
        assert_eq!(window.used_percent, Some(25.0));
        assert_eq!(window.remaining_percent, Some(75.0));
        assert_eq!(
            window.reset_at.unwrap().to_rfc3339(),
            "2027-01-01T00:00:00+00:00"
        );
    }

    #[test]
    fn token_plan_rejects_inconsistent_credits_and_zero_total_stays_unknown() {
        let inconsistent: Value = serde_json::from_str(
            r#"{"object":"token_plan","quota":{"total_credits":100,"used_credits":101,"remaining_credits":0}}"#,
        )
        .unwrap();
        assert_eq!(
            normalize_mimo_token_plan(&inconsistent).unwrap_err().code,
            "invalid_provider_response"
        );
        let negative: Value = serde_json::from_str(
            r#"{"object":"token_plan","quota":{"total_credits":100,"used_credits":-1,"remaining_credits":0}}"#,
        )
        .unwrap();
        assert_eq!(
            normalize_mimo_token_plan(&negative).unwrap_err().code,
            "invalid_provider_response"
        );
        let zero: Value = serde_json::from_str(
            r#"{"object":"token_plan","quota":{"total_credits":0,"used_credits":0,"remaining_credits":0}}"#,
        )
        .unwrap();
        let snapshot = snapshot_from_token_plan(normalize_mimo_token_plan(&zero).unwrap()).unwrap();
        assert_eq!(snapshot.windows[0].used_percent, None);
        assert_eq!(snapshot.windows[0].remaining_percent, None);
        assert_eq!(snapshot.windows[0].remaining.as_deref(), Some("0"));
    }

    #[test]
    fn token_plan_http_401_is_auth_required_without_leaking_key() {
        let transport = FakeTransport::new(401, "synthetic-secret");
        let provider = MimoTokenPlanProvider { transport };
        let error = provider
            .fetch_quota(&SecretValue::new("synthetic-tp-key").unwrap())
            .unwrap_err();
        assert_eq!(error.code, "auth_required");
        assert!(!format!("{error:?}").contains("synthetic"));
    }

    #[test]
    #[ignore = "requires an explicitly authorized MIMO_BALANCE_API_KEY and makes a read-only network request"]
    fn authorized_mimo_balance_live_smoke() {
        let key = std::env::var("MIMO_BALANCE_API_KEY").unwrap_or_else(|_| {
            panic!("Set MIMO_BALANCE_API_KEY in this process before running the live smoke")
        });
        let credential = SecretValue::new(key).expect("The supplied API key must not be empty");
        let snapshot = MimoBalanceProvider::new()
            .expect("MiMo balance client configuration failed")
            .fetch_quota(&credential)
            .expect("Authorized MiMo balance read failed");
        assert_eq!(snapshot.balances.len() % 3, 0);
    }

    #[test]
    #[ignore = "requires an explicitly authorized MIMO_TOKEN_PLAN_API_KEY and makes a read-only network request"]
    fn authorized_mimo_token_plan_live_smoke() {
        let key = std::env::var("MIMO_TOKEN_PLAN_API_KEY").unwrap_or_else(|_| {
            panic!("Set MIMO_TOKEN_PLAN_API_KEY in this process before running the live smoke")
        });
        let credential = SecretValue::new(key).expect("The supplied API key must not be empty");
        let snapshot = MimoTokenPlanProvider::new()
            .expect("MiMo Token Plan client configuration failed")
            .fetch_quota(&credential)
            .expect("Authorized MiMo Token Plan read failed");
        assert!(matches!(snapshot.source, SourceKind::OfficialApi));
        assert_eq!(snapshot.windows.len(), 1);
    }
}
