import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./provider-smoke.mjs", import.meta.url));

function runSmoke(fetchImplementation, key = "synthetic-openrouter-key") {
  const env = { ...process.env };
  delete env.OPENROUTER_API_KEY;
  if (key !== null) env.OPENROUTER_API_KEY = key;
  const setup = `data:text/javascript,${encodeURIComponent(`globalThis.fetch = ${fetchImplementation};`)}`;
  const result = spawnSync(
    process.execPath,
    ["--import", setup, script, "openrouter"],
    {
      env,
      encoding: "utf8",
    },
  );
  assert.equal(result.error, undefined);
  return { ...result, output: JSON.parse(result.stdout) };
}

test("reports only field presence after a successful read", () => {
  const result = runSmoke(`async (url, options) => {
    if (url !== "https://openrouter.ai/api/v1/key" ||
        options.headers.Authorization !== "Bearer synthetic-openrouter-key" ||
        options.redirect !== "manual") throw new Error("unexpected request");
    return new Response(JSON.stringify({
      data: { usage: 42.125, limit: null, label: "synthetic-openrouter-key" }
    }));
  }`);
  assert.equal(result.status, 0);
  assert.equal(result.output.verified, true);
  assert.equal(result.output.fields.usage, "present");
  assert.equal(result.output.fields.limit, "null");
  assert.equal(result.output.fields.limit_remaining, "absent");
  assert.doesNotMatch(result.stdout, /synthetic-openrouter-key|42\.125/);
});

test("rejects missing credentials, bad schema and oversized responses", () => {
  const missing = runSmoke(
    "async () => { throw new Error('must not fetch') }",
    null,
  );
  assert.equal(missing.output.code, "credential_missing");
  assert.equal(missing.status, 1);
  const schema = runSmoke(
    'async () => new Response(\'{"data":{"usage":-1}}\')',
  );
  assert.equal(schema.output.code, "invalid_schema");
  const oversized = runSmoke(
    "async () => new Response(new Uint8Array(512 * 1024 + 1))",
  );
  assert.equal(oversized.output.code, "body_limit_exceeded");
});

test("redacts failed HTTP responses and network errors", () => {
  const http = runSmoke(
    'async () => new Response("synthetic-openrouter-key", { status: 429 })',
  );
  assert.equal(http.output.code, "http_429");
  assert.doesNotMatch(http.stdout, /synthetic-openrouter-key/);
  const network = runSmoke(
    'async () => { throw new Error("synthetic-openrouter-key") }',
  );
  assert.equal(network.output.code, "network_error");
  assert.doesNotMatch(
    network.stdout + network.stderr,
    /synthetic-openrouter-key/,
  );
});
