const provider = process.argv[2];

const configs = {
  openrouter: {
    envName: "OPENROUTER_API_KEY",
    host: "openrouter.ai",
    url: "https://openrouter.ai/api/v1/key",
  },
};

function fail(code, message) {
  process.stdout.write(
    JSON.stringify({ verified: false, status: "pending", code, message }) +
      "\n",
  );
  process.exitCode = 1;
}

async function main() {
  if (!provider || !configs[provider]) {
    fail("unsupported_provider", "Provider smoke is not configured");
    return;
  }

  const config = configs[provider];
  const key = process.env[config.envName];
  if (!key) {
    fail("credential_missing", `${config.envName} is not set in this process`);
    return;
  }
  if (Buffer.byteLength(key) > 4096 || /\s|[\x00-\x1f\x7f]/u.test(key)) {
    fail(
      "invalid_credential",
      "API key must be at most 4096 bytes without whitespace",
    );
    return;
  }

  let response;
  try {
    response = await fetch(config.url, {
      method: "GET",
      headers: { Authorization: `Bearer ${key}` },
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    fail(
      error?.name === "TimeoutError" ? "timeout" : "network_error",
      "Could not complete the authorized provider request",
    );
    return;
  }

  if (response.status >= 300 && response.status < 400) {
    fail("redirect_detected", "Redirects are not allowed for provider smoke");
    return;
  }
  if (!response.ok) {
    fail(
      `http_${response.status}`,
      "Authorized provider smoke failed; no credential or response body was included",
    );
    return;
  }

  const reader = response.body?.getReader();
  if (!reader) {
    fail("invalid_schema", "Provider response has no body");
    return;
  }
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 512 * 1024) {
        await reader.cancel();
        fail(
          "body_limit_exceeded",
          "Provider response exceeded the size limit",
        );
        return;
      }
      chunks.push(value);
    }
  } catch {
    fail("response_read_failed", "Could not read the provider response");
    return;
  }

  let payload;
  try {
    payload = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)),
    );
  } catch {
    fail("invalid_json", "Provider returned a non-JSON response");
    return;
  }

  const data = payload?.data;
  const numericFields = [
    "limit",
    "limit_remaining",
    "usage",
    "usage_daily",
    "usage_weekly",
    "usage_monthly",
    "byok_usage",
  ];
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data) ||
    typeof data.usage !== "number" ||
    numericFields.some((field) => {
      const value = data[field];
      return (
        value != null &&
        (typeof value !== "number" || !Number.isFinite(value) || value < 0)
      );
    })
  ) {
    fail(
      "invalid_schema",
      "Provider returned an unexpected key metadata shape",
    );
    return;
  }

  const fieldState = (field) =>
    !(field in data) ? "absent" : data[field] === null ? "null" : "present";
  process.stdout.write(
    JSON.stringify({
      verified: true,
      status: "verified",
      provider,
      host: config.host,
      fields: Object.fromEntries(
        numericFields.map((field) => [field, fieldState(field)]),
      ),
    }) + "\n",
  );
}

await main();
