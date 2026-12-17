use chrono::{DateTime, Duration, Utc};
use prism_core::{
    quota_percent, AccountSnapshot, Balance, Overview, Period, ProviderCapabilities,
    ProviderEvidence, ProviderEvidenceStatus, ProviderMetadata, ProviderSummary, PublicError,
    QuotaProvider, QuotaSnapshot, QuotaWindow, SourceKind, Unit,
};
use prism_http::HttpError;
use serde_json::{Map, Value};
use std::collections::HashMap;
use std::sync::Arc;

mod deepseek;
mod glm;
mod kimi;
mod mimo;
mod minimax;
mod openrouter;
pub use deepseek::{
    normalize_deepseek_balance, DeepSeekBalance, DeepSeekBalanceInfo, DeepSeekProvider,
};
pub use glm::{normalize_glm_coding_usage, GlmCodingProvider, GlmCodingUsage, GlmCodingWindow};
pub use kimi::{
    normalize_kimi_code_usage, KimiCodeProvider, KimiCodeUsage, KimiCodeWindow,
    KimiOpenPlatformProvider,
};
pub use mimo::{
    normalize_mimo_balance, normalize_mimo_token_plan, MimoBalance, MimoBalanceInfo,
    MimoBalanceProvider, MimoTokenPlan, MimoTokenPlanProvider,
};
pub use minimax::{normalize_minimax_usage, MiniMaxProvider, MiniMaxUsage, MiniMaxWindow};
pub use openrouter::{
    normalize_openrouter_key_usage, FreeModelDailyRequests, OpenRouterKeyUsage, OpenRouterProvider,
};

/// Regional account systems that must not share a credential or endpoint.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Region {
    Cn,
    Global,
}

impl Region {
    pub(crate) fn suffix(self) -> &'static str {
        match self {
            Self::Cn => "cn",
            Self::Global => "global",
        }
    }

    pub(crate) fn label(self) -> &'static str {
        match self {
            Self::Cn => "CN",
            Self::Global => "Global",
        }
    }
}

fn invalid_response(provider: &str) -> PublicError {
    PublicError {
        code: "invalid_provider_response".into(),
        message: format!("{provider} response is invalid"),
    }
}

fn no_active_plan(provider: &str) -> PublicError {
    PublicError {
        code: "no_active_plan".into(),
        message: format!("{provider} did not return an active plan quota"),
    }
}

fn provider_business_error(provider: &str) -> PublicError {
    PublicError {
        code: "provider_error".into(),
        message: format!("{provider} returned an error for this request"),
    }
}

fn auth_rejected(provider: &str) -> PublicError {
    PublicError {
        code: "auth_required".into(),
        message: format!("{provider} rejected the API key"),
    }
}

fn permission_denied(provider: &str, subject: &str) -> PublicError {
    PublicError {
        code: "permission_denied".into(),
        message: format!("{provider} denied access to {subject}"),
    }
}

fn millis_to_utc(milliseconds: i64) -> Option<DateTime<Utc>> {
    DateTime::from_timestamp_millis(milliseconds)
}

fn parse_reset_time(value: Option<&Value>) -> Option<DateTime<Utc>> {
    match value? {
        Value::String(text) => DateTime::parse_from_rfc3339(text.trim())
            .ok()
            .map(|time| time.with_timezone(&Utc)),
        Value::Number(number) => number.as_i64().and_then(millis_to_utc),
        _ => None,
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

fn optional_decimal_field(
    object: &Map<String, Value>,
    field: &str,
    provider: &str,
) -> Result<Option<String>, PublicError> {
    match object.get(field) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(value)) if is_unsigned_decimal(value) => Ok(Some(value.clone())),
        _ => Err(invalid_response(provider)),
    }
}

pub trait CredentialedQuotaProvider: Send + Sync {
    fn metadata(&self) -> ProviderMetadata;
    fn capabilities(&self) -> ProviderCapabilities;
    fn fetch_quota(
        &self,
        credential: &prism_security::SecretValue,
    ) -> Result<QuotaSnapshot, PublicError>;
}

fn credentialed_http_error(provider: &str, error: HttpError) -> PublicError {
    let (code, message) = match error {
        HttpError::Timeout => ("timeout", "request timed out"),
        HttpError::Tls => ("tls_error", "TLS verification failed"),
        HttpError::Transport => ("network_error", "could not be reached"),
        HttpError::Redirect => ("unexpected_redirect", "redirected the request"),
        HttpError::BodyLimitExceeded => (
            "invalid_provider_response",
            "response exceeded the size limit",
        ),
        HttpError::InvalidPolicy(_) | HttpError::InvalidUrl => (
            "http_configuration_error",
            "request configuration is invalid",
        ),
    };
    PublicError {
        code: code.into(),
        message: format!("{provider} {message}"),
    }
}

fn check_credentialed_status(
    provider: &str,
    subject: &str,
    status: u16,
) -> Result<(), PublicError> {
    let (code, message) = match status {
        200..=299 => return Ok(()),
        401 => ("auth_required", "rejected the API key".to_string()),
        403 => ("permission_denied", format!("denied access to {subject}")),
        429 => (
            "rate_limited",
            "rate limit reached; retry later".to_string(),
        ),
        500..=599 => (
            "upstream_unavailable",
            "is temporarily unavailable".to_string(),
        ),
        _ => (
            "provider_http_error",
            "returned an unexpected status".to_string(),
        ),
    };
    Err(PublicError {
        code: code.into(),
        message: format!("{provider} {message}"),
    })
}

pub struct DemoProvider;

impl QuotaProvider for DemoProvider {
    fn metadata(&self) -> ProviderMetadata {
        ProviderMetadata {
            id: "demo".into(),
            name: "Offline Demo".into(),
            description: "Simulated local quota data".into(),
            demo: true,
            evidence: ProviderEvidence {
                status: ProviderEvidenceStatus::Verified,
                source_url: None,
                evidence_note: "Offline synthetic fixture used by the M0 demo".into(),
                verified_at: Some("2026-11-30".into()),
            },
        }
    }

    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities {
            quota_read: true,
            balance_read: true,
        }
    }

    fn fetch_overview(&self) -> Result<Overview, PublicError> {
        let now = Utc::now();
        let account = |id: &str, name: &str, alias: &str, windows, balances| AccountSnapshot {
            account_id: id.into(),
            provider_name: name.into(),
            alias: alias.into(),
            snapshot: QuotaSnapshot {
                observed_at: now,
                source: SourceKind::Demo,
                windows,
                balances,
                balance_sufficient: None,
            },
        };
        Ok(Overview {
            demo: true,
            accounts: vec![
                account(
                    "demo-1",
                    "Atlas Code",
                    "Workspace",
                    vec![
                        QuotaWindow {
                            window_id: "rolling".into(),
                            label: "5-hour window".into(),
                            unit: Unit::Request,
                            period: Period::Rolling { seconds: 18_000 },
                            used: Some("32".into()),
                            remaining: Some("68".into()),
                            limit: Some("100".into()),
                            used_percent: quota_percent(Some(32), Some(100), None)?,
                            remaining_percent: quota_percent(Some(68), Some(100), None)?,
                            reset_at: None,
                            next_recovery_at: Some(now + Duration::minutes(78)),
                        },
                        QuotaWindow {
                            window_id: "weekly".into(),
                            label: "Weekly window".into(),
                            unit: Unit::Percent,
                            period: Period::Fixed,
                            used: None,
                            remaining: None,
                            limit: None,
                            used_percent: None,
                            remaining_percent: quota_percent(None, None, Some(45.0))?,
                            reset_at: Some(now + Duration::days(3)),
                            next_recovery_at: None,
                        },
                    ],
                    vec![],
                ),
                account(
                    "demo-2",
                    "Nova Studio",
                    "Personal",
                    vec![QuotaWindow {
                        window_id: "credits".into(),
                        label: "Monthly credits".into(),
                        unit: Unit::Credit,
                        period: Period::Fixed,
                        used: Some("88".into()),
                        remaining: Some("12".into()),
                        limit: Some("100".into()),
                        used_percent: quota_percent(Some(88), Some(100), None)?,
                        remaining_percent: quota_percent(Some(12), Some(100), None)?,
                        reset_at: None,
                        next_recovery_at: None,
                    }],
                    vec![],
                ),
                account(
                    "demo-3",
                    "Orbit API",
                    "Development",
                    vec![QuotaWindow {
                        window_id: "tokens".into(),
                        label: "Token allowance".into(),
                        unit: Unit::Token,
                        period: Period::Unknown,
                        used: None,
                        remaining: None,
                        limit: None,
                        used_percent: None,
                        remaining_percent: None,
                        reset_at: None,
                        next_recovery_at: None,
                    }],
                    vec![Balance {
                        amount: Some("24.50".into()),
                        currency: "USD".into(),
                        kind: None,
                    }],
                ),
            ],
        })
    }
}

#[derive(Clone, Debug)]
pub struct KimiOpenPlatformEvidence {
    pub domestic: ProviderEvidence,
    pub global: ProviderEvidence,
}

pub struct ProviderEvidenceCatalog {
    kimi_open_platform: KimiOpenPlatformEvidence,
    kimi_code: ProviderEvidence,
    minimax: ProviderEvidence,
    glm: ProviderEvidence,
    deepseek: ProviderEvidence,
    codex: ProviderEvidence,
    claude: ProviderEvidence,
    openrouter: ProviderEvidence,
    siliconflow: ProviderEvidence,
    mimo_balance: ProviderEvidence,
    mimo_token_plan: ProviderEvidence,
}

impl ProviderEvidenceCatalog {
    pub fn new() -> Self {
        Self {
            kimi_open_platform: KimiOpenPlatformEvidence {
                domestic: ProviderEvidence {
                    status: ProviderEvidenceStatus::Experimental,
                    source_url: Some(
                        "https://platform.kimi.com/docs/api/balance.md".into(),
                    ),
                    evidence_note:
                        "Official CN balance docs describe GET https://api.moonshot.cn/v1/users/me/balance (CNY) with a Bearer API Key; platform.kimi.com and platform.kimi.ai keys are independent. Read-only adapter implemented; authorized smoke remains pending."
                            .into(),
                    verified_at: None,
                },
                global: ProviderEvidence {
                    status: ProviderEvidenceStatus::Experimental,
                    source_url: Some(
                        "https://platform.kimi.ai/docs/api/balance.md".into(),
                    ),
                    evidence_note:
                        "Official global balance docs describe GET https://api.moonshot.ai/v1/users/me/balance (USD) with a Bearer API Key; keys are independent from platform.kimi.com. Read-only adapter implemented; authorized smoke remains pending."
                            .into(),
                    verified_at: None,
                },
            },
            kimi_code: ProviderEvidence {
                status: ProviderEvidenceStatus::Experimental,
                source_url: Some(
                    "https://www.kimi.com/code/docs/kimi-code/membership.html".into(),
                ),
                evidence_note:
                    "Official membership docs confirm shared quota across devices and API keys, 5-hour windows and weekly/monthly limits. The read-only /coding/v1/usages endpoint is documented by community tooling (cc-switch) and a Kimi forum note; the adapter parses both the legacy limits/usage shape and the usages[] ratio shape. An authorized local Kimi CLI /usage smoke on 2026-12-01 confirmed the account reached its weekly limit; authorized adapter smoke remains pending."
                        .into(),
                verified_at: Some("2026-12-01".into()),
            },
            minimax: ProviderEvidence {
                status: ProviderEvidenceStatus::Experimental,
                source_url: Some(
                    "https://platform.minimax.io/docs/m-plan/usage-rules.md".into(),
                ),
                evidence_note:
                    "Official M Plan usage docs document GET /backend/account/token_plan/remains_percent on api.minimax.cn (CN) and api.minimax.io (Global) with a subscription API Key; model_remains reports 5-hour and weekly used percentages and reset times. Read-only adapter implemented; authorized smoke remains pending."
                        .into(),
                verified_at: None,
            },
            glm: ProviderEvidence {
                status: ProviderEvidenceStatus::Experimental,
                source_url: Some(
                    "https://docs.z.ai/devpack/quick-start.md".into(),
                ),
                evidence_note:
                    "Official GLM Coding Plan docs separate individual/team/standard API Keys and dedicated endpoints; the official zai-coding-plugins glm-plan-usage plugin queries GET /api/monitor/usage/quota/limit on open.bigmodel.cn (CN) and api.z.ai (Global) with a raw API Key header. Read-only adapter implemented; authorized smoke remains pending."
                        .into(),
                verified_at: None,
            },
            deepseek: ProviderEvidence {
                status: ProviderEvidenceStatus::Experimental,
                source_url: Some(
                    "https://api-docs.deepseek.com/api/get-user-balance/".into(),
                ),
                evidence_note:
                    "Official balance documentation describes available, granted, and topped-up balances by currency. An authorized Windows connection and read-only refresh succeeded on 2026-12-01; broader platform and lifecycle validation remain pending."
                        .into(),
                verified_at: Some("2026-12-01".into()),
            },
            codex: ProviderEvidence {
                status: ProviderEvidenceStatus::Planned,
                source_url: Some(
                    "https://learn.chatgpt.com/docs/pricing".into(),
                ),
                evidence_note:
                    "Official Codex pricing docs confirm ChatGPT-plan allowance, optional credits/PAYG, and separate API-key billing. Dynamic model/task usage and dashboard reset data require authorized smoke."
                        .into(),
                verified_at: None,
            },
            claude: ProviderEvidence {
                status: ProviderEvidenceStatus::Planned,
                source_url: Some(
                    "https://support.claude.com/en/articles/11145838-use-claude-code-with-your-pro-max-or-ultra-plan".into(),
                ),
                evidence_note:
                    "Official Claude docs confirm Pro/Max/Ultra subscription access to Claude Code and shared usage across Claude and Claude Code; API/Console usage is billed separately. Live remaining/reset data require authorized account verification."
                        .into(),
                verified_at: None,
            },
            openrouter: ProviderEvidence {
                status: ProviderEvidenceStatus::Experimental,
                source_url: Some(
                    "https://openrouter.ai/docs/api_reference/limits.md".into(),
                ),
                evidence_note:
                    "Official limits docs expose GET /api/v1/key fields for key limits, remaining credits, budgets, usage, and reset intervals. The read-only adapter is experimental; authorized live smoke remains pending."
                        .into(),
                verified_at: None,
            },
            siliconflow: ProviderEvidence {
                status: ProviderEvidenceStatus::Planned,
                source_url: Some(
                    "https://docs.siliconflow.cn/docs/userguide/faqs/misc_finance".into(),
                ),
                evidence_note:
                    "Official finance docs confirm recharge and usage bills, while a stable account balance API and authorized live response schema remain pending."
                        .into(),
                verified_at: None,
            },
            mimo_balance: ProviderEvidence {
                status: ProviderEvidenceStatus::Experimental,
                source_url: Some(
                    "https://mimo.mi.com/docs/zh-CN/api/asset/balance-get".into(),
                ),
                evidence_note:
                    "Official balance docs describe GET https://api.xiaomimimo.com/v1/platform/balance with a normal sk- API Key (Bearer or api-key header), is_available, and per-currency cash, gift, frozen, credit and total-available amounts. Read-only adapter implemented; authorized smoke remains pending."
                        .into(),
                verified_at: None,
            },
            mimo_token_plan: ProviderEvidence {
                status: ProviderEvidenceStatus::Experimental,
                source_url: Some(
                    "https://mimo.mi.com/docs/zh-CN/api/asset/credits-get".into(),
                ),
                evidence_note:
                    "Official Token Plan docs describe GET https://token-plan-cn.xiaomimimo.com/v1/platform/token_plan with a Token Plan tp- API Key, returning the UTC period and total, used and remaining credits. Read-only adapter implemented; authorized smoke remains pending."
                        .into(),
                verified_at: None,
            },
        }
    }

    pub fn kimi_open_platform(&self) -> &KimiOpenPlatformEvidence {
        &self.kimi_open_platform
    }

    pub fn kimi_code(&self) -> &ProviderEvidence {
        &self.kimi_code
    }

    pub fn minimax(&self) -> &ProviderEvidence {
        &self.minimax
    }

    pub fn glm(&self) -> &ProviderEvidence {
        &self.glm
    }

    pub fn deepseek(&self) -> &ProviderEvidence {
        &self.deepseek
    }

    pub fn codex(&self) -> &ProviderEvidence {
        &self.codex
    }

    pub fn claude(&self) -> &ProviderEvidence {
        &self.claude
    }

    pub fn openrouter(&self) -> &ProviderEvidence {
        &self.openrouter
    }

    pub fn siliconflow(&self) -> &ProviderEvidence {
        &self.siliconflow
    }

    pub fn mimo_balance(&self) -> &ProviderEvidence {
        &self.mimo_balance
    }

    pub fn mimo_token_plan(&self) -> &ProviderEvidence {
        &self.mimo_token_plan
    }
}

impl Default for ProviderEvidenceCatalog {
    fn default() -> Self {
        Self::new()
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct KimiOpenPlatformBalance {
    pub available: String,
    pub voucher: String,
    pub cash: String,
    pub currency: String,
}

pub fn normalize_kimi_open_platform_balance(
    payload: &Value,
    currency: &str,
) -> Result<KimiOpenPlatformBalance, PublicError> {
    let invalid = || PublicError {
        code: "invalid_provider_fixture".into(),
        message: "Kimi Open Platform balance response is invalid".into(),
    };
    if payload.get("code").and_then(Value::as_i64) != Some(0)
        || payload.get("status").and_then(Value::as_bool) != Some(true)
    {
        return Err(invalid());
    }
    let data = payload.get("data").ok_or_else(invalid)?;
    let available = data
        .get("available_balance")
        .and_then(Value::as_number)
        .ok_or_else(invalid)?
        .to_string();
    let voucher = data
        .get("voucher_balance")
        .and_then(Value::as_number)
        .ok_or_else(invalid)?
        .to_string();
    let cash = data
        .get("cash_balance")
        .and_then(Value::as_number)
        .ok_or_else(invalid)?
        .to_string();
    let voucher_value = voucher.parse::<f64>().map_err(|_| invalid())?;
    if voucher_value < 0.0 {
        return Err(invalid());
    }
    Ok(KimiOpenPlatformBalance {
        available,
        voucher,
        cash,
        currency: currency.to_string(),
    })
}

pub struct ProviderRegistry {
    providers: HashMap<String, Arc<dyn QuotaProvider>>,
    credentialed: HashMap<String, Arc<dyn CredentialedQuotaProvider>>,
}

impl ProviderRegistry {
    pub fn demo() -> Self {
        let provider = Arc::new(DemoProvider);
        let mut providers = HashMap::new();
        providers.insert(
            provider.metadata().id.clone(),
            provider as Arc<dyn QuotaProvider>,
        );
        Self {
            providers,
            credentialed: HashMap::new(),
        }
    }

    pub fn with_credentialed(
        providers: impl IntoIterator<Item = Arc<dyn CredentialedQuotaProvider>>,
    ) -> Self {
        let mut registry = Self::demo();
        for provider in providers {
            registry
                .credentialed
                .insert(provider.metadata().id.clone(), provider);
        }
        registry
    }

    pub fn summaries(&self) -> Vec<ProviderSummary> {
        let mut summaries = self
            .providers
            .values()
            .map(|provider| {
                let metadata = provider.metadata();
                let capabilities = provider.capabilities();
                ProviderSummary {
                    id: metadata.id,
                    name: metadata.name,
                    description: metadata.description,
                    quota_read: capabilities.quota_read,
                    balance_read: capabilities.balance_read,
                    demo: metadata.demo,
                    evidence: metadata.evidence,
                }
            })
            .collect::<Vec<_>>();
        summaries.extend(self.credentialed.values().map(|provider| {
            let metadata = provider.metadata();
            let capabilities = provider.capabilities();
            ProviderSummary {
                id: metadata.id,
                name: metadata.name,
                description: metadata.description,
                quota_read: capabilities.quota_read,
                balance_read: capabilities.balance_read,
                demo: metadata.demo,
                evidence: metadata.evidence,
            }
        }));
        summaries.sort_by(|left, right| left.id.cmp(&right.id));
        summaries
    }

    pub fn get(&self, id: &str) -> Option<Arc<dyn QuotaProvider>> {
        self.providers.get(id).cloned()
    }

    pub fn get_credentialed(&self, id: &str) -> Option<Arc<dyn CredentialedQuotaProvider>> {
        self.credentialed.get(id).cloned()
    }

    pub fn fetch_demo_overview(&self) -> Result<Overview, PublicError> {
        self.get("demo")
            .ok_or_else(|| PublicError {
                code: "provider_not_found".into(),
                message: "Demo provider is unavailable".into(),
            })?
            .fetch_overview()
    }
}

#[cfg(test)]
pub(crate) mod test_support {
    use prism_http::{HttpError, HttpRequest, HttpResponse, HttpTransport};
    use std::sync::{Arc, Mutex};

    pub(crate) struct FakeTransport {
        pub status: u16,
        pub body: Vec<u8>,
        pub request: Mutex<Option<HttpRequest>>,
    }

    impl FakeTransport {
        pub(crate) fn new(status: u16, body: &str) -> Arc<Self> {
            Arc::new(Self {
                status,
                body: body.as_bytes().to_vec(),
                request: Mutex::new(None),
            })
        }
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
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn kimi_evidence_catalog_distinguishes_open_platform_and_code_membership() {
        let catalog = ProviderEvidenceCatalog::new();
        assert_eq!(
            catalog.kimi_open_platform().domestic.status,
            ProviderEvidenceStatus::Experimental
        );
        assert_eq!(
            catalog.kimi_open_platform().global.status,
            ProviderEvidenceStatus::Experimental
        );
        assert!(catalog
            .kimi_open_platform()
            .domestic
            .source_url
            .as_deref()
            .unwrap()
            .contains("api/balance"));
        assert_eq!(
            catalog.kimi_code().status,
            ProviderEvidenceStatus::Experimental
        );
        assert_eq!(
            catalog.kimi_code().verified_at.as_deref(),
            Some("2026-12-01")
        );
        assert!(catalog.kimi_code().evidence_note.contains("authorized"));
    }

    #[test]
    fn kimi_cn_balance_fixture_normalizes_without_percent_or_inference() {
        let payload: Value = serde_json::from_str(include_str!(
            "../../../fixtures/providers/kimi-open-platform/balance-cn.json"
        ))
        .unwrap();
        let balance = normalize_kimi_open_platform_balance(&payload, "CNY").unwrap();
        assert_eq!(balance.available, "49.58894");
        assert_eq!(balance.voucher, "46.58893");
        assert_eq!(balance.cash, "3.00001");
        assert_eq!(balance.currency, "CNY");
    }

    #[test]
    fn minimax_evidence_is_experimental_until_adapter_smoke() {
        let catalog = ProviderEvidenceCatalog::new();
        let evidence = catalog.minimax();
        assert_eq!(evidence.status, ProviderEvidenceStatus::Experimental);
        assert!(evidence
            .source_url
            .as_deref()
            .unwrap()
            .contains("usage-rules"));
        assert!(evidence.evidence_note.contains("remains_percent"));
        assert!(evidence.evidence_note.contains("authorized smoke"));
    }

    #[test]
    fn glm_evidence_separates_coding_plan_keys_and_dedicated_endpoints() {
        let catalog = ProviderEvidenceCatalog::new();
        let evidence = catalog.glm();
        assert_eq!(evidence.status, ProviderEvidenceStatus::Experimental);
        assert!(evidence
            .source_url
            .as_deref()
            .unwrap()
            .contains("devpack/quick-start"));
        assert!(evidence.evidence_note.contains("separate"));
        assert!(evidence.evidence_note.contains("dedicated"));
        assert!(evidence.evidence_note.contains("quota/limit"));
    }

    #[test]
    fn mimo_evidence_points_to_official_balance_and_token_plan_docs() {
        let catalog = ProviderEvidenceCatalog::new();
        let balance = catalog.mimo_balance();
        assert_eq!(balance.status, ProviderEvidenceStatus::Experimental);
        assert!(balance
            .source_url
            .as_deref()
            .unwrap()
            .contains("balance-get"));
        assert!(balance.evidence_note.contains("sk-"));
        let token_plan = catalog.mimo_token_plan();
        assert_eq!(token_plan.status, ProviderEvidenceStatus::Experimental);
        assert!(token_plan
            .source_url
            .as_deref()
            .unwrap()
            .contains("credits-get"));
        assert!(token_plan.evidence_note.contains("tp-"));
    }

    #[test]
    fn deepseek_balance_fixture_normalizes_without_quota_percent() {
        let payload: Value = serde_json::from_str(include_str!(
            "../../../fixtures/providers/deepseek/balance.json"
        ))
        .unwrap();
        let balance = normalize_deepseek_balance(&payload).unwrap();
        assert!(balance.is_available);
        assert_eq!(balance.balance_infos[0].currency, "CNY");
        assert_eq!(
            balance.balance_infos[0].total_balance.as_deref(),
            Some("49.5889")
        );
        assert_eq!(
            balance.balance_infos[0].granted_balance.as_deref(),
            Some("46.5889")
        );
        assert_eq!(
            balance.balance_infos[0].topped_up_balance.as_deref(),
            Some("3.0000")
        );
    }

    #[test]
    fn deepseek_evidence_records_limited_windows_validation() {
        let catalog = ProviderEvidenceCatalog::new();
        let evidence = catalog.deepseek();
        assert_eq!(evidence.status, ProviderEvidenceStatus::Experimental);
        assert!(evidence
            .source_url
            .as_deref()
            .unwrap()
            .contains("api-docs.deepseek.com"));
        assert!(evidence.evidence_note.contains("authorized Windows"));
        assert_eq!(evidence.verified_at.as_deref(), Some("2026-12-01"));
    }

    #[test]
    fn codex_evidence_separates_plan_allowance_from_api_key_billing() {
        let catalog = ProviderEvidenceCatalog::new();
        let evidence = catalog.codex();
        assert_eq!(evidence.status, ProviderEvidenceStatus::Planned);
        assert!(evidence.source_url.as_deref().unwrap().contains("chatgpt"));
        assert!(evidence.evidence_note.contains("API-key billing"));
        assert!(evidence.evidence_note.contains("authorized smoke"));
    }

    #[test]
    fn claude_evidence_separates_subscription_from_console_api_billing() {
        let catalog = ProviderEvidenceCatalog::new();
        let evidence = catalog.claude();
        assert_eq!(evidence.status, ProviderEvidenceStatus::Planned);
        assert!(evidence.source_url.as_deref().unwrap().contains("11145838"));
        assert!(evidence.evidence_note.contains("shared usage"));
        assert!(evidence.evidence_note.contains("API"));
        assert!(evidence.evidence_note.contains("authorized account"));
    }

    #[test]
    fn openrouter_evidence_distinguishes_key_limits_usage_and_reset() {
        let catalog = ProviderEvidenceCatalog::new();
        let evidence = catalog.openrouter();
        assert_eq!(evidence.status, ProviderEvidenceStatus::Experimental);
        assert!(evidence
            .source_url
            .as_deref()
            .unwrap()
            .contains("api_reference/limits"));

        let payload: Value = serde_json::from_str(include_str!(
            "../../../fixtures/providers/openrouter/key-usage.json"
        ))
        .unwrap();
        let usage = normalize_openrouter_key_usage(&payload).unwrap();
        assert_eq!(usage.limit.as_deref(), Some("500"));
        assert_eq!(usage.limit_remaining.as_deref(), Some("406.543434502"));
        assert_eq!(usage.limit_reset.as_deref(), Some("weekly"));
        assert_eq!(usage.usage, "420.006262049");
        assert_eq!(usage.usage_weekly.as_deref(), Some("93.456565498"));
        assert_eq!(usage.usage_monthly.as_deref(), Some("420.006262049"));
        assert_eq!(usage.is_free_tier, Some(false));
    }

    #[test]
    fn siliconflow_evidence_remains_planned_without_balance_endpoint_evidence() {
        let catalog = ProviderEvidenceCatalog::new();
        let evidence = catalog.siliconflow();
        assert_eq!(evidence.status, ProviderEvidenceStatus::Planned);
        assert!(evidence
            .source_url
            .as_deref()
            .unwrap()
            .contains("misc_finance"));
        assert!(evidence.evidence_note.contains("balance"));
        assert!(evidence.evidence_note.contains("authorized"));
    }

    #[test]
    fn registry_only_exposes_registered_demo_provider() {
        let registry = ProviderRegistry::demo();
        let summaries = registry.summaries();
        assert_eq!(summaries.len(), 1);
        assert_eq!(summaries[0].id, "demo");
        assert!(summaries[0].demo);
        assert!(summaries[0].quota_read);
        assert!(summaries[0].balance_read);
        assert!(registry.get("unknown").is_none());
    }

    #[test]
    fn demo_preserves_independent_windows_and_balance() {
        let overview = DemoProvider.fetch_overview().unwrap();
        assert!(overview.demo);
        assert_eq!(overview.accounts.len(), 3);
        let first = &overview.accounts[0].snapshot;
        assert_eq!(first.windows.len(), 2);
        assert_eq!(first.windows[0].used.as_deref(), Some("32"));
        assert_eq!(first.windows[0].used_percent, Some(32.0));
        assert!(first.windows[1].used_percent.is_none());
        assert!(matches!(
            first.windows[0].period,
            Period::Rolling { seconds: 18_000 }
        ));
        assert!(first.windows[0].reset_at.is_none());
        assert!(first.windows[0].next_recovery_at.is_some());
        let last = &overview.accounts[2].snapshot;
        assert!(last.windows[0].remaining_percent.is_none());
        assert_eq!(last.balances[0].amount.as_deref(), Some("24.50"));
        assert_eq!(last.balances[0].currency, "USD");
    }
}
