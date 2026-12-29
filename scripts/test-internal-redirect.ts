import assert from "node:assert/strict";
import { buildInternalRedirectUrl, resolveInternalRedirectOrigin } from "../src/lib/internal-redirect";

function makeRequest(url: string, headers: Record<string, string> = {}) {
  return {
    url,
    headers: new Headers(headers),
  };
}

// 1. Docker internal 0.0.0.0:3000 request URL on PRD must resolve to APP_URL and never leak OAuth query params.
{
  const req = makeRequest(
    "https://0.0.0.0:3000/api/auth/zalo/callback?code=oauth-secret&state=state-123",
    {
      host: "0.0.0.0:3000",
      "x-forwarded-host": "evil.example",
      "x-forwarded-proto": "https",
    },
  );
  const env = { APP_URL: "https://www.trailang.io.vn", NODE_ENV: "production" };

  assert.equal(
    buildInternalRedirectUrl("/dashboard", req, env).toString(),
    "https://www.trailang.io.vn/dashboard",
  );
  assert.equal(
    buildInternalRedirectUrl("/login?zaloRetry=14019", req, env).toString(),
    "https://www.trailang.io.vn/login?zaloRetry=14019",
  );
  assert.equal(
    buildInternalRedirectUrl("/zalo/pending", req, env).toString(),
    "https://www.trailang.io.vn/zalo/pending",
  );
  assert.equal(
    buildInternalRedirectUrl("/zalo/link", req, env).toString(),
    "https://www.trailang.io.vn/zalo/link",
  );

  const login = buildInternalRedirectUrl("/login", req, env);
  login.searchParams.set("returnTo", "/notifications/redirect-check");
  assert.equal(
    login.toString(),
    "https://www.trailang.io.vn/login?returnTo=%2Fnotifications%2Fredirect-check",
  );
  assert.equal(login.searchParams.get("code"), null);
  assert.equal(login.searchParams.get("state"), null);
}

// 2. Public/UAT origin with explicit custom port (LAN IP or localhost) is preserved cleanly.
{
  const req = makeRequest("https://0.0.0.0:3000/api/payments/debt-reminder/redirect-check");
  const uatEnv = { APP_URL: "https://192.168.10.232:31803/", NODE_ENV: "production" };
  assert.equal(
    buildInternalRedirectUrl("/notifications/redirect-check?payment=invalid", req, uatEnv).toString(),
    "https://192.168.10.232:31803/notifications/redirect-check?payment=invalid",
  );

  const localRehearsalEnv = { APP_URL: "http://localhost:31803", NODE_ENV: "production" };
  assert.equal(
    buildInternalRedirectUrl("/notifications/demo/abc", req, localRehearsalEnv).toString(),
    "http://localhost:31803/notifications/demo/abc",
  );
}

// 3. Optional APP_ALLOWED_ORIGINS allows explicitly allowlisted proxy origin while rejecting spoofed headers.
{
  const env = {
    APP_URL: "http://localhost:31803",
    APP_ALLOWED_ORIGINS: "https://192.168.10.232:31803, https://fcfund-test.trailang.io.vn",
    NODE_ENV: "production",
  };

  const lanReq = makeRequest("https://0.0.0.0:3000/api/payments/debt-reminder/1", {
    "x-forwarded-proto": "https",
    "x-forwarded-host": "192.168.10.232:31803",
  });
  assert.equal(
    buildInternalRedirectUrl("/login", lanReq, env).toString(),
    "https://192.168.10.232:31803/login",
  );

  const spoofedReq = makeRequest("https://0.0.0.0:3000/api/payments/debt-reminder/1", {
    "x-forwarded-proto": "https",
    "x-forwarded-host": "attacker.example",
  });
  assert.equal(
    buildInternalRedirectUrl("/login", spoofedReq, env).toString(),
    "http://localhost:31803/login",
  );
}

// 4. Invalid or missing APP_URL configuration fails closed instead of leaking 0.0.0.0:3000.
{
  const dockerReq = makeRequest("https://0.0.0.0:3000/api/auth/zalo/callback");

  assert.throws(() => resolveInternalRedirectOrigin(dockerReq, { NODE_ENV: "production" }));
  assert.throws(() => resolveInternalRedirectOrigin(dockerReq, { APP_URL: "   ", NODE_ENV: "production" }));
  assert.throws(() => resolveInternalRedirectOrigin(dockerReq, { APP_URL: "https://0.0.0.0:3000", NODE_ENV: "production" }));
  assert.throws(() => resolveInternalRedirectOrigin(dockerReq, { APP_URL: "http://[::]:3000", NODE_ENV: "production" }));
  assert.throws(() => resolveInternalRedirectOrigin(dockerReq, { APP_URL: "javascript:alert(1)", NODE_ENV: "production" }));
  assert.throws(() => resolveInternalRedirectOrigin(dockerReq, { APP_URL: "https://user:pass@www.trailang.io.vn", NODE_ENV: "production" }));
  assert.throws(() => resolveInternalRedirectOrigin(dockerReq, { APP_URL: "https://www.trailang.io.vn/api/auth/zalo/callback", NODE_ENV: "production" }));
  assert.throws(() => resolveInternalRedirectOrigin(dockerReq, { APP_URL: "not-a-url", NODE_ENV: "production" }));
  assert.throws(() => resolveInternalRedirectOrigin(dockerReq, { NODE_ENV: "development" }));
}

// 5. Local development without APP_URL only falls back to loopback request URLs.
{
  const devReq = makeRequest("http://127.0.0.1:3000/api/auth/zalo/callback");
  assert.equal(
    buildInternalRedirectUrl("/dashboard", devReq, { NODE_ENV: "development" }).toString(),
    "http://127.0.0.1:3000/dashboard",
  );
}

// 6. Open-redirect and malformed internal paths are rejected.
{
  const env = { APP_URL: "https://www.trailang.io.vn", NODE_ENV: "production" };
  const badPaths = [
    "",
    "dashboard",
    "https://evil.example/dashboard",
    "http://www.trailang.io.vn/dashboard",
    "//evil.example/dashboard",
    "/\\evil.example/dashboard",
    "/login\r\nSet-Cookie: evil=1",
    "/login\u0000",
  ];
  for (const badPath of badPaths) {
    assert.throws(
      () => buildInternalRedirectUrl(badPath, undefined, env),
      `Expected path to be rejected: ${JSON.stringify(badPath)}`,
    );
  }
}

console.log("test-internal-redirect: OK");
