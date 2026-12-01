const provider = process.argv[2];

const configs = {
  openrouter: {
    envName: "OPENROUTER_API_KEY",
    host: "openrouter.ai",
    url: "https://openrouter.ai/api/v1/key",
  },
};

function fail(code, message) {
  process.stdout.write(JSON.stringify({
    verified: false,
    status: "pending",
    code,
    message,
  }) + "\n");
  process.exitCode = 1;
}

if (!provider || !configs[provider]) {
  fail("unsupported_provider", "Provider smoke is not configured");
  process.exit();
}

const config = configs[provider];
const key = process.env[config.envName];
if (!key) {
  fail("credential_missing", `${config.envName} is not set in this process`);
  process.exit();
}

const response = await fetch(config.url, {
  method: "GET",
  headers: {
    Authorization: `Bearer ${key}`,
  },
  redirect: "manual",
});

if (response.status >= 300 && response.status < 400) {
  fail("redirect_detected", "Redirects are not allowed for provider smoke");
  process.exit();
}

if (!response.ok) {
  fail(
    `http_${response.status}`,
    "Authorized provider smoke failed; no credential or response body was included",
  );
  process.exit();
}

let payload;
try {
  payload = await response.json();
} catch {
  fail("invalid_json", "Provider returned a non-JSON response");
  process.exit();
}

const data = payload?.data;
if (!data || typeof data !== "object") {
  fail("invalid_schema", "Provider returned an unexpected key metadata shape");
  process.exit();
}

process.stdout.write(JSON.stringify({
  verified: true,
  status: "verified",
  provider,
  host: config.host,
  fields: {
    limit: typeof data.limit === "number" ? data.limit : null,
    limitRemaining: typeof data.limit_remaining === "number"
      ? data.limit_remaining
      : null,
    usage: typeof data.usage === "number" ? data.usage : null,
    usageDaily: typeof data.usage_daily === "number"
      ? data.usage_daily
      : null,
    usageWeekly: typeof data.usage_weekly === "number"
      ? data.usage_weekly
      : null,
    usageMonthly: typeof data.usage_monthly === "number"
      ? data.usage_monthly
      : null,
  },
}) + "\n");
