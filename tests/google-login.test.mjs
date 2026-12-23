// Run with node --import tsx --test tests/google-login.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { OAuth2Client } from "google-auth-library";
import { googleIdentity } from "../server/google-login.ts";

test("requires an ID token and configured audience", async () => {
  assert.equal(await googleIdentity(undefined, "client"), null);
  assert.equal(await googleIdentity("token", ""), null);
});
test("uses Google's verifier with the configured audience and normalizes email", async t => {
  t.mock.method(OAuth2Client.prototype, "verifyIdToken", async opts => {
    assert.deepEqual(opts, { idToken: "token", audience: "client" });
    return { getPayload: () => ({ sub: "1", email_verified: true, email: "Alice@Gmail.com" }) };
  });
  assert.deepEqual(await googleIdentity("token", "client"), { email: "alice@gmail.com", name: "alice" });
});
test("rejects incomplete, unverified and unmanaged addresses", async t => {
  let payload;
  t.mock.method(OAuth2Client.prototype, "verifyIdToken", async () => ({ getPayload: () => payload }));
  for (payload of [undefined, {sub: "1", email_verified: false, email: "test@gmail.com"},
    {email_verified: true, email: "test@gmail.com"}, {sub: "1", email_verified: true, email: "test@example.org"}]) {
    assert.equal(await googleIdentity("token", "client"), null);
  }
});
test("propagates token verification failure to the route", async t => {
  t.mock.method(OAuth2Client.prototype, "verifyIdToken", async () => { throw new Error("invalid token"); });
  await assert.rejects(googleIdentity("token", "client"), /invalid token/);
});
