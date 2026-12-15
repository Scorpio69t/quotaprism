use crate::{
    check_credentialed_status, credentialed_http_error, CredentialedQuotaProvider,
    ProviderEvidenceCatalog,
};
use chrono::Utc;
use prism_core::{
    Balance, BalanceKind, ProviderCapabilities, ProviderMetadata, PublicError, QuotaSnapshot,
    SourceKind,
};
use prism_http::{HttpPolicy, HttpRequest, HttpTransport, SafeHttpClient};
use prism_security::SecretValue;
use serde_json::{Map, Value};
use std::collections::HashSet;
use std::sync::Arc;
use std::time::Duration;

const ENDPOINT: &str = "https://api.deepseek.com/user/balance";

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DeepSeekBalance {
    pub is_available: bool,
    pub balance_infos: Vec<DeepSeekBalanceInfo>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DeepSeekBalanceInfo {
    pub currency: String,
    pub total_balance: Option<String>,
    pub granted_balance: Option<String>,
    pub topped_up_balance: Option<String>,
}

pub struct DeepSeekProvider {
    transport: Arc<dyn HttpTransport>,
}

impl DeepSeekProvider {
    pub fn new() -> Result<Self, PublicError> {
        let policy = HttpPolicy::new(["api.deepseek.com"], 512 * 1024, Duration::from_secs(15))
            .map_err(|error| credentialed_http_error("DeepSeek", error))?;
        let client = SafeHttpClient::new(policy)
            .map_err(|error| credentialed_http_error("DeepSeek", error))?;
        Ok(Self {
            transport: Arc::new(client),
        })
    }
}

impl CredentialedQuotaProvider for DeepSeekProvider {
    fn metadata(&self) -> ProviderMetadata {
        ProviderMetadata {
            id: "deepseek".into(),
            name: "DeepSeek".into(),
            description: "Read-only API account balances".into(),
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
        let request = HttpRequest::get(ENDPOINT)
            .header("Authorization", format!("Bearer {}", credential.expose()));
        let response = self
            .transport
            .execute(request)
            .map_err(|error| credentialed_http_error("DeepSeek", error))?;
        check_credentialed_status("DeepSeek", "account balance", response.status)?;
        let payload: Value = serde_json::from_slice(&response.body).map_err(|_| schema_error())?;
        Ok(snapshot_from_balance(normalize_deepseek_balance(&payload)?))
    }
}

pub fn normalize_deepseek_balance(payload: &Value) -> Result<DeepSeekBalance, PublicError> {
    let is_available = payload
        .get("is_available")
        .and_then(Value::as_bool)
        .ok_or_else(schema_error)?;
    let infos = payload
        .get("balance_infos")
        .and_then(Value::as_array)
        .ok_or_else(schema_error)?;
    let mut currencies = HashSet::new();
    let mut balance_infos = Vec::with_capacity(infos.len());
    for info in infos {
        let object = info.as_object().ok_or_else(schema_error)?;
        let currency = object
            .get("currency")
            .and_then(Value::as_str)
            .filter(|currency| {
                currency.len() == 3 && currency.bytes().all(|byte| byte.is_ascii_uppercase())
            })
            .ok_or_else(schema_error)?;
        if !currencies.insert(currency.to_string()) {
            return Err(schema_error());
        }
        balance_infos.push(DeepSeekBalanceInfo {
            currency: currency.to_string(),
            total_balance: optional_decimal(object, "total_balance")?,
            granted_balance: optional_decimal(object, "granted_balance")?,
            topped_up_balance: optional_decimal(object, "topped_up_balance")?,
        });
    }
    Ok(DeepSeekBalance {
        is_available,
        balance_infos,
    })
}

fn optional_decimal(
    object: &Map<String, Value>,
    field: &str,
) -> Result<Option<String>, PublicError> {
    match object.get(field) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(value)) if is_unsigned_decimal(value) => Ok(Some(value.clone())),
        _ => Err(schema_error()),
    }
}

fn is_unsigned_decimal(value: &str) -> bool {
    let (whole, fraction) = match value.split_once('.') {
        Some((whole, fraction)) => (whole, Some(fraction)),
        None => (value, None),
    };
    if whole.is_empty() || !whole.bytes().all(|byte| byte.is_ascii_digit()) {
        return false;
    }
    match fraction {
        None => true,
        Some(fraction) => {
            !fraction.is_empty() && fraction.bytes().all(|byte| byte.is_ascii_digit())
        }
    }
}

fn snapshot_from_balance(balance: DeepSeekBalance) -> QuotaSnapshot {
    let mut balances = Vec::new();
    for info in balance.balance_infos {
        for (kind, amount) in [
            (BalanceKind::Total, info.total_balance),
            (BalanceKind::Granted, info.granted_balance),
            (BalanceKind::ToppedUp, info.topped_up_balance),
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

fn schema_error() -> PublicError {
    PublicError {
        code: "invalid_provider_response".into(),
        message: "DeepSeek balance response is invalid".into(),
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

    fn provider(status: u16, body: &str) -> (DeepSeekProvider, Arc<FakeTransport>) {
        let transport = Arc::new(FakeTransport {
            status,
            body: body.as_bytes().to_vec(),
            request: Mutex::new(None),
        });
        (
            DeepSeekProvider {
                transport: transport.clone(),
            },
            transport,
        )
    }

    #[test]
    fn fetches_official_balances_without_losing_currency_or_decimal_precision() {
        let (provider, transport) = provider(
            200,
            include_str!("../../../fixtures/providers/deepseek/balance.json"),
        );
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
        assert!(matches!(snapshot.source, SourceKind::OfficialApi));
        assert_eq!(snapshot.balance_sufficient, Some(true));
        assert!(snapshot.windows.is_empty());
        assert_eq!(snapshot.balances.len(), 6);
        assert_eq!(snapshot.balances[0].kind, Some(BalanceKind::Total));
        assert_eq!(snapshot.balances[0].currency, "CNY");
        assert_eq!(snapshot.balances[0].amount.as_deref(), Some("49.5889"));
        assert_eq!(snapshot.balances[1].kind, Some(BalanceKind::Granted));
        assert_eq!(snapshot.balances[2].kind, Some(BalanceKind::ToppedUp));
        assert_eq!(snapshot.balances[3].currency, "USD");
        assert_eq!(
            snapshot.balances[3].amount.as_deref(),
            Some("0.00123456789012345678")
        );
        assert!(!serde_json::to_string(&snapshot)
            .unwrap()
            .contains("synthetic-key"));
    }

    #[test]
    fn missing_balances_remain_unknown_and_zero_is_preserved() {
        let body = r#"{"is_available":false,"balance_infos":[{"currency":"CNY","total_balance":"0","granted_balance":null}]}"#;
        let (partial_provider, _) = provider(200, body);
        let snapshot = partial_provider
            .fetch_quota(&SecretValue::new("synthetic-key").unwrap())
            .unwrap();
        assert_eq!(snapshot.balance_sufficient, Some(false));
        assert_eq!(snapshot.balances.len(), 3);
        assert_eq!(snapshot.balances[0].amount.as_deref(), Some("0"));
        assert_eq!(snapshot.balances[0].kind, Some(BalanceKind::Total));
        assert_eq!(snapshot.balances[1].amount, None);
        assert_eq!(snapshot.balances[2].amount, None);

        let (provider, _) = provider(200, r#"{"is_available":false,"balance_infos":[]}"#);
        let snapshot = provider
            .fetch_quota(&SecretValue::new("synthetic-key").unwrap())
            .unwrap();
        assert!(snapshot.balances.is_empty());
        assert_eq!(snapshot.balance_sufficient, Some(false));
    }

    #[test]
    fn invalid_or_duplicate_balances_are_rejected_without_leaking_response() {
        for body in [
            "synthetic-secret-in-response",
            r#"{"is_balance_enough":true,"balance_infos":[]}"#,
            r#"{"is_available":true}"#,
            r#"{"is_available":true,"balance_infos":[{"currency":"CNY","total_balance":"-1"}]}"#,
            r#"{"is_available":true,"balance_infos":[{"currency":"CNY","total_balance":"1e9"}]}"#,
            r#"{"is_available":true,"balance_infos":[{"currency":"CNY","total_balance":1}]}"#,
            r#"{"is_available":true,"balance_infos":[{"currency":"invalid"}]}"#,
            r#"{"is_available":true,"balance_infos":[{"currency":"CNY"},{"currency":"CNY"}]}"#,
        ] {
            let (provider, _) = provider(200, body);
            let error = provider
                .fetch_quota(&SecretValue::new("synthetic-key").unwrap())
                .unwrap_err();
            assert_eq!(error.code, "invalid_provider_response");
            assert!(!format!("{error:?}").contains("synthetic"));
        }
    }

    #[test]
    fn http_failures_are_classified_without_returning_response_or_key() {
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
    }

    #[test]
    #[ignore = "requires an explicitly authorized DEEPSEEK_API_KEY and makes a read-only network request"]
    fn authorized_deepseek_live_smoke() {
        let key = std::env::var("DEEPSEEK_API_KEY").unwrap_or_else(|_| {
            panic!("Set a valid DEEPSEEK_API_KEY in this process before running the live smoke")
        });
        let credential = SecretValue::new(key).expect("The supplied API key must not be empty");
        let snapshot = DeepSeekProvider::new()
            .expect("DeepSeek client configuration failed")
            .fetch_quota(&credential)
            .expect("Authorized DeepSeek balance read failed");
        assert!(matches!(snapshot.source, SourceKind::OfficialApi));
        assert!(snapshot.balance_sufficient.is_some());
        assert!(snapshot.windows.is_empty());
    }
}
