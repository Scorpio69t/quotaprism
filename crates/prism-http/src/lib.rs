use reqwest::{
    blocking::{Client, ClientBuilder, Response},
    header::{HeaderMap, HeaderName, HeaderValue},
    redirect, StatusCode, Url,
};
use std::collections::{HashMap, HashSet};
use std::fmt;
use std::io::{self, Read};
use std::time::Duration;

const DEFAULT_MAX_BODY_BYTES: usize = 2 * 1024 * 1024;

#[derive(Clone, Debug)]
pub struct HttpPolicy {
    allowed_hosts: HashSet<String>,
    max_body_bytes: usize,
    timeout: Duration,
}

impl HttpPolicy {
    pub fn new(
        allowed_hosts: impl IntoIterator<Item = impl Into<String>>,
        max_body_bytes: usize,
        timeout: Duration,
    ) -> Result<Self, HttpError> {
        let allowed_hosts = allowed_hosts
            .into_iter()
            .map(Into::into)
            .map(|host| host.to_ascii_lowercase())
            .collect::<HashSet<_>>();
        if allowed_hosts.is_empty() {
            return Err(HttpError::InvalidPolicy(
                "at least one allowed host is required".into(),
            ));
        }
        if max_body_bytes == 0 {
            return Err(HttpError::InvalidPolicy(
                "response body limit must be greater than zero".into(),
            ));
        }
        if timeout.is_zero() {
            return Err(HttpError::InvalidPolicy(
                "HTTP timeout must be greater than zero".into(),
            ));
        }
        Ok(Self {
            allowed_hosts,
            max_body_bytes,
            timeout,
        })
    }

    pub fn default_for_host(host: impl Into<String>) -> Result<Self, HttpError> {
        Self::new(
            [host.into()],
            DEFAULT_MAX_BODY_BYTES,
            Duration::from_secs(15),
        )
    }

    pub fn allowed_hosts(&self) -> &HashSet<String> {
        &self.allowed_hosts
    }

    pub fn max_body_bytes(&self) -> usize {
        self.max_body_bytes
    }

    pub fn timeout(&self) -> Duration {
        self.timeout
    }
}

#[derive(Clone)]
pub struct HttpRequest {
    pub url: String,
    pub headers: HashMap<String, String>,
}

impl HttpRequest {
    pub fn get(url: impl Into<String>) -> Self {
        Self {
            url: url.into(),
            headers: HashMap::new(),
        }
    }

    pub fn header(mut self, name: impl Into<String>, value: impl Into<String>) -> Self {
        self.headers.insert(name.into(), value.into());
        self
    }
}

impl fmt::Debug for HttpRequest {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("HttpRequest")
            .field("url", &"[REDACTED]")
            .field("header_count", &self.headers.len())
            .finish()
    }
}

#[derive(Clone)]
pub struct HttpResponse {
    pub status: u16,
    pub body: Vec<u8>,
    pub content_type: Option<String>,
}

impl fmt::Debug for HttpResponse {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("HttpResponse")
            .field("status", &self.status)
            .field("body_bytes", &self.body.len())
            .finish()
    }
}

pub trait HttpTransport: Send + Sync {
    fn execute(&self, request: HttpRequest) -> Result<HttpResponse, HttpError>;
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Diagnostic {
    pub code: String,
    pub message: String,
    pub trace_id: String,
    pub response_headers: HashMap<String, String>,
}

#[derive(Debug, thiserror::Error)]
pub enum HttpError {
    #[error("invalid HTTP policy: {0}")]
    InvalidPolicy(String),
    #[error("invalid or disallowed URL")]
    InvalidUrl,
    #[error("response body exceeded configured limit")]
    BodyLimitExceeded,
    #[error("HTTP request timed out")]
    Timeout,
    #[error("TLS verification failed")]
    Tls,
    #[error("HTTP transport failed")]
    Transport,
    #[error("unexpected redirect is not allowed")]
    Redirect,
}

#[derive(Debug)]
pub struct SafeHttpClient {
    client: Client,
    policy: HttpPolicy,
}

impl SafeHttpClient {
    pub fn new(policy: HttpPolicy) -> Result<Self, HttpError> {
        let client = ClientBuilder::new()
            .redirect(redirect::Policy::none())
            .https_only(true)
            .danger_accept_invalid_certs(false)
            .timeout(policy.timeout())
            .build()
            .map_err(|_| HttpError::Tls)?;
        Ok(Self { client, policy })
    }

    pub fn diagnostic(&self, trace_id: impl Into<String>) -> Diagnostic {
        Diagnostic {
            code: "http_config".into(),
            message: "HTTP client is configured for HTTPS-only fixed hosts".into(),
            trace_id: trace_id.into(),
            response_headers: HashMap::new(),
        }
    }

    pub fn sanitize_headers(&self, headers: &HeaderMap) -> HashMap<String, String> {
        sanitize_headers(headers)
    }
}

impl HttpTransport for SafeHttpClient {
    fn execute(&self, request: HttpRequest) -> Result<HttpResponse, HttpError> {
        let url = validate_url(&request.url, &self.policy)?;
        let mut headers = HeaderMap::new();
        for (name, value) in request.headers {
            let name =
                HeaderName::from_bytes(name.as_bytes()).map_err(|_| HttpError::InvalidUrl)?;
            let mut value = HeaderValue::from_str(&value).map_err(|_| HttpError::InvalidUrl)?;
            value.set_sensitive(is_sensitive_header(name.as_str()));
            headers.insert(name, value);
        }
        let response = self
            .client
            .get(url)
            .headers(headers)
            .send()
            .map_err(classify_transport_error)?;
        if is_redirect(response.status()) {
            return Err(HttpError::Redirect);
        }
        read_limited_response(response, self.policy.max_body_bytes())
    }
}

impl HttpError {
    pub fn diagnostic(&self, trace_id: impl Into<String>) -> Diagnostic {
        let code = match self {
            HttpError::InvalidPolicy(_) => "invalid_http_policy",
            HttpError::InvalidUrl => "invalid_or_disallowed_url",
            HttpError::BodyLimitExceeded => "response_body_limit_exceeded",
            HttpError::Timeout => "http_timeout",
            HttpError::Tls => "tls_verification_failed",
            HttpError::Transport => "http_transport_failed",
            HttpError::Redirect => "unexpected_redirect",
        };
        Diagnostic {
            code: code.into(),
            message: self.to_string(),
            trace_id: trace_id.into(),
            response_headers: HashMap::new(),
        }
    }
}

pub fn validate_url(url: &str, policy: &HttpPolicy) -> Result<Url, HttpError> {
    let url = Url::parse(url).map_err(|_| HttpError::InvalidUrl)?;
    if url.scheme() != "https" {
        return Err(HttpError::InvalidUrl);
    }
    if url.username() != "" || url.password().is_some() {
        return Err(HttpError::InvalidUrl);
    }
    let host = url
        .host_str()
        .ok_or(HttpError::InvalidUrl)?
        .to_ascii_lowercase();
    if !policy.allowed_hosts().contains(&host) {
        return Err(HttpError::InvalidUrl);
    }
    Ok(url)
}

pub fn is_redirect(status: StatusCode) -> bool {
    status.is_redirection()
}

fn read_limited_response(response: Response, limit: usize) -> Result<HttpResponse, HttpError> {
    let content_type = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .map(str::to_string);
    let status = response.status().as_u16();
    read_limited_body(response, status, content_type, limit)
}

fn read_limited_body(
    reader: impl Read,
    status: u16,
    content_type: Option<String>,
    limit: usize,
) -> Result<HttpResponse, HttpError> {
    let mut body = Vec::new();
    reader
        .take(limit.saturating_add(1) as u64)
        .read_to_end(&mut body)
        .map_err(|error| {
            if error.kind() == io::ErrorKind::TimedOut {
                HttpError::Timeout
            } else {
                HttpError::Transport
            }
        })?;
    if body.len() > limit {
        return Err(HttpError::BodyLimitExceeded);
    }
    Ok(HttpResponse {
        status,
        body,
        content_type,
    })
}

fn classify_transport_error(error: reqwest::Error) -> HttpError {
    if error.is_timeout() {
        HttpError::Timeout
    } else if error.is_connect() && error.to_string().to_ascii_lowercase().contains("tls") {
        HttpError::Tls
    } else {
        HttpError::Transport
    }
}

pub fn is_sensitive_header(name: &str) -> bool {
    matches!(
        name.to_ascii_lowercase().as_str(),
        "authorization"
            | "proxy-authorization"
            | "cookie"
            | "set-cookie"
            | "x-api-key"
            | "x-auth-token"
    )
}

pub fn sanitize_headers(headers: &HeaderMap) -> HashMap<String, String> {
    headers
        .iter()
        .map(|(name, value)| {
            let name = name.as_str();
            let value = if is_sensitive_header(name) {
                "[REDACTED]"
            } else {
                value.to_str().unwrap_or("[UNPRINTABLE]")
            };
            (name.to_string(), value.to_string())
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use reqwest::header::{HeaderMap, HeaderValue, AUTHORIZATION, COOKIE, SET_COOKIE};

    #[test]
    fn url_policy_rejects_http_username_and_unknown_hosts() {
        let policy = HttpPolicy::default_for_host("api.example.com").unwrap();
        assert_eq!(policy.timeout(), Duration::from_secs(15));
        assert_eq!(policy.max_body_bytes(), DEFAULT_MAX_BODY_BYTES);
        assert!(validate_url("http://api.example.com/v1", &policy).is_err());
        assert!(validate_url("https://api.example.com/v1", &policy).is_ok());
        assert!(validate_url("https://evil.example.com/v1", &policy).is_err());
        assert!(validate_url("https://user@api.example.com/v1", &policy).is_err());
    }

    #[test]
    fn redirect_status_is_never_followed_by_policy() {
        assert!(is_redirect(StatusCode::FOUND));
        assert!(is_redirect(StatusCode::TEMPORARY_REDIRECT));
    }

    #[test]
    fn body_limit_rejects_oversized_response() {
        let result = read_limited_body(
            &b"oversized"[..],
            200,
            Some("application/octet-stream".into()),
            4,
        );
        assert!(matches!(result, Err(HttpError::BodyLimitExceeded)));
        assert!(read_limited_body(&b"ok"[..], 200, Some("text/plain".into()), 4,).is_ok());
        let mut reader = &b"oversized"[..];
        assert!(matches!(
            read_limited_body(&mut reader, 200, None, 4),
            Err(HttpError::BodyLimitExceeded)
        ));
        assert_eq!(reader, b"ized");
    }

    #[test]
    fn tls_is_required_and_invalid_cert_is_not_accepted() {
        let policy = HttpPolicy::default_for_host("127.0.0.1").unwrap();
        let client = SafeHttpClient::new(policy).unwrap();
        assert!(matches!(
            client.execute(HttpRequest::get("http://127.0.0.1:1")),
            Err(HttpError::InvalidUrl)
        ));
        assert!(matches!(
            client.execute(HttpRequest::get("https://127.0.0.1:1")),
            Err(HttpError::Transport) | Err(HttpError::Tls)
        ));
    }

    #[test]
    fn sensitive_headers_are_redacted_from_diagnostics() {
        let policy = HttpPolicy::default_for_host("api.example.com").unwrap();
        let client = SafeHttpClient::new(policy).unwrap();
        let mut headers = HeaderMap::new();
        headers.insert(AUTHORIZATION, HeaderValue::from_static("Bearer top-secret"));
        headers.insert(COOKIE, HeaderValue::from_static("session=top-secret"));
        headers.insert(SET_COOKIE, HeaderValue::from_static("session=top-secret"));
        let diagnostic = client.sanitize_headers(&headers);
        assert_eq!(diagnostic.get("authorization").unwrap(), "[REDACTED]");
        assert_eq!(diagnostic.get("cookie").unwrap(), "[REDACTED]");
        assert_eq!(diagnostic.get("set-cookie").unwrap(), "[REDACTED]");
        assert!(!format!("{diagnostic:?}").contains("top-secret"));
    }

    #[test]
    fn request_builder_keeps_sensitive_headers_out_of_diagnostics() {
        let policy = HttpPolicy::default_for_host("api.example.com").unwrap();
        let client = SafeHttpClient::new(policy).unwrap();
        let request = HttpRequest::get("https://api.example.com/v1")
            .header("Authorization", "Bearer top-secret")
            .header("X-Request-Id", "trace-1");
        assert_eq!(
            request.headers.get("Authorization").unwrap(),
            "Bearer top-secret"
        );
        assert!(!format!("{request:?}").contains("top-secret"));
        let diagnostic = client.diagnostic("trace-1");
        assert_eq!(diagnostic.trace_id, "trace-1");
        let response = HttpResponse {
            status: 200,
            body: b"top-secret".to_vec(),
            content_type: None,
        };
        assert!(!format!("{response:?}").contains("top-secret"));
    }

    #[test]
    fn timeout_and_redirect_errors_have_sanitized_diagnostics() {
        let timeout = HttpError::Timeout;
        let diagnostic = timeout.diagnostic("trace-2");
        assert_eq!(diagnostic.code, "http_timeout");
        assert_eq!(diagnostic.trace_id, "trace-2");
        assert!(diagnostic.response_headers.is_empty());

        let redirect = HttpError::Redirect;
        let diagnostic = redirect.diagnostic("trace-3");
        assert_eq!(diagnostic.code, "unexpected_redirect");
    }
}
