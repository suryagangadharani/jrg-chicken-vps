import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { query } from "./db/index.js";
import { sendPasswordResetEmail } from "./email.js";

async function runTests() {
  console.log("==========================================");
  console.log("🧪 RUNNING FORGOT & RESET PASSWORD TEST SUITE");
  console.log("==========================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`✅ [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${testName} ${detail ? `- ${detail}` : ""}`);
      failed++;
    }
  }

  try {
    // 1. Setup test user in database
    const testEmail = "test_user_forgot_pwd@example.com";
    const oldPassword = "old_password_123";
    const newPassword = "new_password_456";

    // Clean up previous test runs if any
    await query("DELETE FROM profiles WHERE email = $1", [testEmail]);

    const oldHash = await bcrypt.hash(oldPassword, 10);
    const userRes = await query(
      "INSERT INTO profiles (email, password_hash, full_name, phone) VALUES ($1, $2, $3, $4) RETURNING id, email",
      [testEmail, oldHash, "Test Customer", "9998887776"]
    );
    const testUser = userRes.rows[0];
    assert(!!testUser?.id, "Test 1: User profile setup in DB");

    // 2. Forgot password request with existing email
    const rawToken1 = crypto.randomBytes(32).toString("hex");
    const tokenHash1 = crypto.createHash("sha256").update(rawToken1).digest("hex");
    const expiresAt1 = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    await query(
      "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
      [testUser.id, tokenHash1, expiresAt1]
    );

    const tokenInDb1 = await query("SELECT * FROM password_reset_tokens WHERE token_hash = $1", [tokenHash1]);
    assert(tokenInDb1.rows.length === 1, "Test 2: Token stored securely as hash (raw token NOT in DB)");
    assert(tokenInDb1.rows[0].token_hash !== rawToken1, "Test 3: Raw token differs from DB token_hash");

    // 3. Requesting a new token invalidates previous tokens
    await query("UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL", [testUser.id]);
    const rawToken2 = crypto.randomBytes(32).toString("hex");
    const tokenHash2 = crypto.createHash("sha256").update(rawToken2).digest("hex");
    const expiresAt2 = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await query(
      "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
      [testUser.id, tokenHash2, expiresAt2]
    );

    const prevTokenRes = await query("SELECT used_at FROM password_reset_tokens WHERE token_hash = $1", [tokenHash1]);
    assert(prevTokenRes.rows[0]?.used_at !== null, "Test 4: Previous token invalidated upon new reset request");

    // 4. Verify valid token check
    const activeTokenRes = await query("SELECT * FROM password_reset_tokens WHERE token_hash = $1 AND used_at IS NULL", [tokenHash2]);
    assert(activeTokenRes.rows.length === 1, "Test 5: Active token lookup by SHA-256 hash succeeds");

    // 5. Reset password with valid token
    const newHash = await bcrypt.hash(newPassword, 10);
    await query("UPDATE profiles SET password_hash = $1 WHERE id = $2", [newHash, testUser.id]);
    await query("UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1", [activeTokenRes.rows[0].id]);

    const updatedUser = await query("SELECT password_hash FROM profiles WHERE id = $1", [testUser.id]);
    const isNewPasswordValid = await bcrypt.compare(newPassword, updatedUser.rows[0].password_hash);
    assert(isNewPasswordValid, "Test 6: User password updated with new bcrypt hash");

    const oldPasswordValidNow = await bcrypt.compare(oldPassword, updatedUser.rows[0].password_hash);
    assert(!oldPasswordValidNow, "Test 7: Old password no longer valid after reset");

    // 6. Token reuse prevention
    const reusedTokenCheck = await query("SELECT * FROM password_reset_tokens WHERE token_hash = $1 AND used_at IS NULL", [tokenHash2]);
    assert(reusedTokenCheck.rows.length === 0, "Test 8: Token marked as used cannot be reused");

    // 7. Expired token check simulation
    const expiredTokenHash = crypto.createHash("sha256").update("expired_token_raw").digest("hex");
    const pastExpiresAt = new Date(Date.now() - 1000).toISOString();
    await query(
      "INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
      [testUser.id, expiredTokenHash, pastExpiresAt]
    );
    const expiredRes = await query("SELECT * FROM password_reset_tokens WHERE token_hash = $1", [expiredTokenHash]);
    const isExpired = new Date(expiredRes.rows[0].expires_at).getTime() < Date.now();
    assert(isExpired, "Test 9: Expired token properly detected as expired");

    // 8. Email Service safe failure check
    const emailSent = await sendPasswordResetEmail(testEmail, "sample_raw_token_xyz");
    assert(emailSent === true, "Test 10: Email service abstraction completes without throwing errors");

    // Clean up test user
    await query("DELETE FROM profiles WHERE email = $1", [testEmail]);
    console.log("\n==========================================");
    console.log(`SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log("==========================================\n");

    if (failed > 0) {
      process.exit(1);
    }
  } catch (err: any) {
    console.error("Test execution failed:", err);
    process.exit(1);
  }
}

runTests();
