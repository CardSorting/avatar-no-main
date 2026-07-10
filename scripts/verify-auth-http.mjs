import assert from "node:assert/strict";

const baseUrl = process.env.AUTH_TEST_URL ?? "http://127.0.0.1:3000";
const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const originalEmail = `auth-smoke-${suffix}@example.com`;
const updatedEmail = `auth-updated-${suffix}@example.com`;
let cookies = new Map();

function captureCookies(response) {
  const values = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [response.headers.get("set-cookie")].filter(Boolean);
  for (const value of values) {
    const first = value.split(";", 1)[0];
    const separator = first.indexOf("=");
    if (separator > 0) cookies.set(first.slice(0, separator), first.slice(separator + 1));
  }
}

function cookieHeader() {
  return [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
}

async function request(path, init = {}) {
  const headers = new Headers(init.headers);
  if (cookies.size) headers.set("cookie", cookieHeader());
  const response = await fetch(`${baseUrl}${path}`, { ...init, headers, redirect: "manual" });
  captureCookies(response);
  return response;
}

async function csrf() {
  const response = await request("/api/auth/csrf");
  assert.equal(response.status, 200);
  return (await response.json()).csrfToken;
}

async function signIn(email, password) {
  const csrfToken = await csrf();
  const response = await request("/api/auth/callback/credentials", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ csrfToken, email, password, callbackUrl: `${baseUrl}/forge`, json: "true" }),
  });
  assert.ok([200, 302].includes(response.status), `sign-in returned ${response.status}`);
  assert.ok([...cookies.keys()].some((name) => name.includes("session-token")), "session cookie was not issued");
}

let response = await request("/api/auth/register", {
  method: "POST",
  headers: { "content-type": "application/json", origin: baseUrl },
  body: JSON.stringify({ email: originalEmail, password: "initial-password", name: "Auth Smoke" }),
});
assert.equal(response.status, 201, await response.text());

await signIn(originalEmail, "initial-password");
response = await request("/account");
assert.equal(response.status, 200);

response = await request("/api/account/profile", {
  method: "PATCH",
  headers: { "content-type": "application/json", origin: baseUrl },
  body: JSON.stringify({ email: updatedEmail, name: "Updated Smoke", currentPassword: "initial-password" }),
});
assert.equal(response.status, 200, await response.text());

response = await request("/api/account/password", {
  method: "PUT",
  headers: { "content-type": "application/json", origin: baseUrl },
  body: JSON.stringify({ currentPassword: "initial-password", newPassword: "updated-password" }),
});
assert.equal(response.status, 200, await response.text());

response = await request("/api/credits/balance");
assert.equal(response.status, 401, "password rotation should revoke the old session");

cookies = new Map();
await signIn(updatedEmail, "updated-password");
response = await request("/api/account", {
  method: "DELETE",
  headers: { "content-type": "application/json", origin: baseUrl },
  body: JSON.stringify({ password: "updated-password", confirmation: "DELETE" }),
});
assert.equal(response.status, 200, await response.text());

response = await request("/api/credits/balance");
assert.equal(response.status, 401, "deleted accounts must not retain API access");

process.stdout.write("auth HTTP verification passed\n");
