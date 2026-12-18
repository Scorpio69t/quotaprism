use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Overview {
    pub demo: bool,
    pub accounts: Vec<AccountSnapshot>,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct AccountSnapshot {
    pub account_id: String,
    pub provider_name: String,
    pub alias: String,
    pub snapshot: QuotaSnapshot,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct QuotaSnapshot {
    pub observed_at: DateTime<Utc>,
    pub source: SourceKind,
    pub windows: Vec<QuotaWindow>,
    pub balances: Vec<Balance>,
    #[serde(default)]
    pub balance_sufficient: Option<bool>,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum SourceKind {
    Demo,
    OfficialApi,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct QuotaWindow {
    pub window_id: String,
    pub label: String,
    pub unit: Unit,
    pub period: Period,
    pub used: Option<String>,
    pub remaining: Option<String>,
    pub limit: Option<String>,
    pub used_percent: Option<f64>,
    pub remaining_percent: Option<f64>,
    pub reset_at: Option<DateTime<Utc>>,
    pub next_recovery_at: Option<DateTime<Utc>>,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "snake_case")]
pub enum Unit {
    Request,
    Token,
    Credit,
    Percent,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Period {
    Rolling { seconds: u32 },
    Fixed,
    Unknown,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Balance {
    pub amount: Option<String>,
    pub currency: String,
    #[serde(default)]
    pub kind: Option<BalanceKind>,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum BalanceKind {
    Total,
    Granted,
    ToppedUp,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct PublicError {
    pub code: String,
    pub message: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct RefreshStatus {
    pub in_flight: bool,
    pub last_attempt_at: Option<DateTime<Utc>>,
    pub last_success_at: Option<DateTime<Utc>>,
    pub retry_after: Option<DateTime<Utc>>,
    pub error: Option<PublicError>,
    pub stale: bool,
    pub revision: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub language: String,
    pub theme: String,
    pub refresh_interval_secs: u32,
    pub low_threshold: u8,
    pub notifications_enabled: bool,
    pub quiet_hours: bool,
    pub tray_hint_seen: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            language: "zh".into(),
            theme: "system".into(),
            refresh_interval_secs: 300,
            low_threshold: 15,
            notifications_enabled: true,
            quiet_hours: false,
            tray_hint_seen: false,
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ProviderSummary {
    pub id: String,
    pub name: String,
    pub description: String,
    pub quota_read: bool,
    #[serde(default)]
    pub balance_read: bool,
    pub demo: bool,
    pub evidence: ProviderEvidence,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct AccountSummary {
    pub account_id: String,
    pub provider_id: String,
    pub provider_name: String,
    pub alias: String,
    pub credential_ref: Option<String>,
    pub enabled: bool,
    pub created_at: DateTime<Utc>,
}

/// Single-account read model for the detail page (R2-account-detail).
///
/// `summary` reuses `AccountSummary` verbatim — its `credentialRef` is the same
/// non-sensitive reference `list_accounts` already exposes. `snapshot` is the
/// latest stored quota snapshot (absent before the first successful refresh);
/// `evidence` is the provider's evidence record. Nothing here carries a secret:
/// no API key plaintext, `SecretValue`, or authorization headers.
#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct AccountDetail {
    pub summary: AccountSummary,
    pub snapshot: Option<QuotaSnapshot>,
    pub evidence: Option<ProviderEvidence>,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct AddAccountInput {
    pub provider_id: String,
    pub alias: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct UpdateAccountInput {
    pub alias: Option<String>,
    pub enabled: Option<bool>,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ProviderMetadata {
    pub id: String,
    pub name: String,
    pub description: String,
    pub demo: bool,
    pub evidence: ProviderEvidence,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ProviderEvidenceStatus {
    Planned,
    Experimental,
    Verified,
    Unsupported,
    Disabled,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ProviderEvidence {
    pub status: ProviderEvidenceStatus,
    pub source_url: Option<String>,
    pub evidence_note: String,
    pub verified_at: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ProviderCapabilities {
    pub quota_read: bool,
    #[serde(default)]
    pub balance_read: bool,
}

impl std::fmt::Display for PublicError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(formatter, "{}: {}", self.code, self.message)
    }
}

impl std::error::Error for PublicError {}

pub trait QuotaProvider: Send + Sync {
    fn metadata(&self) -> ProviderMetadata;
    fn capabilities(&self) -> ProviderCapabilities;
    fn fetch_overview(&self) -> Result<Overview, PublicError>;
}

pub fn quota_percent(
    amount: Option<u64>,
    limit: Option<u64>,
    reported: Option<f64>,
) -> Result<Option<f64>, PublicError> {
    let invalid = || PublicError {
        code: "invalid_quota".into(),
        message: "Invalid quota values".into(),
    };
    if matches!(limit, Some(0))
        || matches!((amount, limit), (Some(value), Some(max)) if value > max)
    {
        return Err(invalid());
    }
    if let Some(percent) = reported {
        if !percent.is_finite() || !(0.0..=100.0).contains(&percent) {
            return Err(invalid());
        }
        return Ok(Some(percent));
    }
    Ok(match (amount, limit) {
        (Some(amount), Some(limit)) => Some(amount as f64 / limit as f64 * 100.0),
        _ => None,
    })
}

pub fn typescript_definitions() -> String {
    let config = ts_rs::Config::default();
    [
        Overview::decl(&config),
        AccountSnapshot::decl(&config),
        QuotaSnapshot::decl(&config),
        SourceKind::decl(&config),
        QuotaWindow::decl(&config),
        Unit::decl(&config),
        Period::decl(&config),
        Balance::decl(&config),
        BalanceKind::decl(&config),
        PublicError::decl(&config),
        AppSettings::decl(&config),
        ProviderSummary::decl(&config),
        AccountSummary::decl(&config),
        AccountDetail::decl(&config),
        AddAccountInput::decl(&config),
        UpdateAccountInput::decl(&config),
        ProviderMetadata::decl(&config),
        ProviderCapabilities::decl(&config),
        RefreshStatus::decl(&config),
        ProviderEvidenceStatus::decl(&config),
        ProviderEvidence::decl(&config),
    ]
    .into_iter()
    .map(|definition| format!("export {definition}\n"))
    .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unknown_zero_and_invalid_are_distinct() {
        assert_eq!(quota_percent(None, Some(100), None).unwrap(), None);
        assert_eq!(quota_percent(Some(0), Some(100), None).unwrap(), Some(0.0));
        assert_eq!(quota_percent(None, None, Some(68.0)).unwrap(), Some(68.0));
        assert!(quota_percent(Some(1), Some(0), None).is_err());
        assert!(quota_percent(Some(101), Some(100), None).is_err());
        assert!(quota_percent(None, None, Some(f64::NAN)).is_err());
        assert!(quota_percent(None, None, Some(101.0)).is_err());
    }

    #[test]
    fn generated_types_match_contract() {
        let expected = format!(
            "// Generated by cargo run -p prism-core --example export_types. Do not edit.\n{}",
            typescript_definitions()
        );
        let generated =
            include_str!("../../../apps/desktop/src/generated/types.ts").replace("\r\n", "\n");
        assert_eq!(generated.trim_end(), expected.trim_end());
    }

    #[test]
    fn account_detail_serialization_carries_no_secret_payload() {
        let detail = AccountDetail {
            summary: AccountSummary {
                account_id: "account-aaaa1111".into(),
                provider_id: "openrouter".into(),
                provider_name: "OpenRouter".into(),
                alias: "Personal".into(),
                credential_ref: Some("cred-ref-1".into()),
                enabled: true,
                created_at: Utc::now(),
            },
            snapshot: Some(QuotaSnapshot {
                observed_at: Utc::now(),
                source: SourceKind::OfficialApi,
                windows: vec![QuotaWindow {
                    window_id: "key-limit".into(),
                    label: "Key credit limit".into(),
                    unit: Unit::Credit,
                    period: Period::Fixed,
                    used: Some("32".into()),
                    remaining: Some("68".into()),
                    limit: Some("100".into()),
                    used_percent: Some(32.0),
                    remaining_percent: Some(68.0),
                    reset_at: None,
                    next_recovery_at: None,
                }],
                balances: vec![Balance {
                    amount: Some("24.50".into()),
                    currency: "USD".into(),
                    kind: Some(BalanceKind::Total),
                }],
                balance_sufficient: Some(true),
            }),
            evidence: Some(ProviderEvidence {
                status: ProviderEvidenceStatus::Verified,
                source_url: Some("https://openrouter.ai/docs/keys".into()),
                evidence_note: "Official limits documentation".into(),
                verified_at: Some("2026-12-01".into()),
            }),
        };
        let value = serde_json::to_value(&detail).expect("serialize AccountDetail");
        let object = value.as_object().expect("object payload");
        let mut top_keys: Vec<&str> = object.keys().map(String::as_str).collect();
        top_keys.sort_unstable();
        assert_eq!(top_keys, ["evidence", "snapshot", "summary"]);

        // the summary field set is exactly AccountSummary — credentialRef is the
        // same non-sensitive reference list_accounts already exposes
        let summary = object["summary"].as_object().expect("summary object");
        let mut summary_keys: Vec<&str> = summary.keys().map(String::as_str).collect();
        summary_keys.sort_unstable();
        assert_eq!(
            summary_keys,
            [
                "accountId",
                "alias",
                "createdAt",
                "credentialRef",
                "enabled",
                "providerId",
                "providerName"
            ]
        );
        assert_eq!(summary["credentialRef"], serde_json::json!("cred-ref-1"));

        // recursive key scan: sensitive payload names must not exist anywhere
        fn collect_keys(value: &serde_json::Value, out: &mut Vec<String>) {
            match value {
                serde_json::Value::Object(map) => {
                    for (key, nested) in map {
                        out.push(key.clone());
                        collect_keys(nested, out);
                    }
                }
                serde_json::Value::Array(items) => {
                    for item in items {
                        collect_keys(item, out);
                    }
                }
                _ => {}
            }
        }
        let mut keys = Vec::new();
        collect_keys(&value, &mut keys);
        for key in &keys {
            let lowered = key.to_ascii_lowercase();
            for forbidden in [
                "secret",
                "apikey",
                "api_key",
                "api-key",
                "authorization",
                "password",
                "passwd",
                "bearer",
                "accesskey",
                "access_key",
            ] {
                assert!(
                    !lowered.contains(forbidden),
                    "sensitive key name in AccountDetail payload: {key}"
                );
            }
        }

        // plaintext credential forms never appear; the reference string does
        let text = serde_json::to_string(&value).expect("stringify payload");
        assert!(text.contains("cred-ref-1"));
        assert!(!text.contains("sk-"), "api key plaintext form leaked");
        assert!(!text.contains("Bearer "), "authorization header leaked");
        assert!(
            !text.contains("synthetic-private-key"),
            "key plaintext leaked"
        );
    }
}
