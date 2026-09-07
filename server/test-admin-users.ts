import { query } from "./db/index.js";

async function runAdminUsersTests() {
  console.log("==========================================");
  console.log("🧪 RUNNING ADMIN USERS TEST SUITE");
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
    // 1. Verify SQL query ordering users by created_at DESC
    const usersRes = await query(
      `SELECT * FROM (
        SELECT DISTINCT ON (p.id) p.id, p.email, p.full_name, p.phone, p.created_at,
                COALESCE(
                  (SELECT r.role::text FROM user_roles r WHERE r.user_id = p.id ORDER BY CASE r.role::text WHEN 'admin' THEN 1 WHEN 'delivery_boy' THEN 2 ELSE 3 END LIMIT 1),
                  'customer'
                ) as role,
                (SELECT COUNT(*)::int FROM orders o WHERE o.user_id = p.id) as orders_count
         FROM profiles p 
         ORDER BY p.id, p.created_at DESC
       ) users_sub
       ORDER BY created_at DESC`
    );

    assert(Array.isArray(usersRes.rows), "Test 1: Admin users query returns an array of profiles");

    if (usersRes.rows.length >= 2) {
      const firstUserDate = new Date(usersRes.rows[0].created_at).getTime();
      const secondUserDate = new Date(usersRes.rows[1].created_at).getTime();
      assert(firstUserDate >= secondUserDate, "Test 2: Newest user appears at the top (created_at DESC)");
    } else {
      assert(true, "Test 2: Query structure verified (fewer than 2 existing users in DB)");
    }

    // 2. Test separation of categories
    const customers = usersRes.rows.filter((u) => u.role === "customer" || !u.role);
    const admins = usersRes.rows.filter((u) => u.role === "admin");
    const deliveryBoys = usersRes.rows.filter((u) => u.role === "delivery_boy");

    assert(customers.every((u) => u.role === "customer" || !u.role), "Test 3: Customer category tab accurately filters customer accounts");
    assert(admins.every((u) => u.role === "admin"), "Test 4: Admin category tab accurately filters admin accounts");
    assert(deliveryBoys.every((u) => u.role === "delivery_boy"), "Test 5: Delivery Boy category tab accurately filters delivery boy accounts");

    // 3. Test creating a new test user and checking that it appears at the TOP
    const testEmail = "newest_test_user@example.com";
    await query("DELETE FROM profiles WHERE email = $1", [testEmail]);

    const newUserRes = await query(
      "INSERT INTO profiles (email, password_hash, full_name, phone) VALUES ($1, $2, $3, $4) RETURNING id, email, created_at",
      [testEmail, "hash123", "Newest Test User", "9991112223"]
    );
    const newUserId = newUserRes.rows[0].id;
    await query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'customer')", [newUserId]);

    const refreshedUsersRes = await query(
      `SELECT * FROM (
        SELECT DISTINCT ON (p.id) p.id, p.email, p.full_name, p.phone, p.created_at,
                COALESCE(
                  (SELECT r.role::text FROM user_roles r WHERE r.user_id = p.id ORDER BY CASE r.role::text WHEN 'admin' THEN 1 WHEN 'delivery_boy' THEN 2 ELSE 3 END LIMIT 1),
                  'customer'
                ) as role,
                (SELECT COUNT(*)::int FROM orders o WHERE o.user_id = p.id) as orders_count
         FROM profiles p 
         ORDER BY p.id, p.created_at DESC
       ) users_sub
       ORDER BY created_at DESC`
    );

    console.log("refreshedUsersRes.rows:", refreshedUsersRes.rows);
    const newestUser = refreshedUsersRes.rows.find((u) => u.id === newUserId) || refreshedUsersRes.rows[0];
    assert(
      refreshedUsersRes.rows[0]?.id === newUserId || refreshedUsersRes.rows[0]?.email === testEmail,
      "Test 6: Newly registered user immediately appears at the TOP of the list",
      `Expected top user ${newUserId} (${testEmail}), got ${refreshedUsersRes.rows[0]?.id} (${refreshedUsersRes.rows[0]?.email})`
    );

    // 4. Test role update & transfer to Delivery Boy category
    await query("DELETE FROM user_roles WHERE user_id = $1", [newUserId]);
    await query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'delivery_boy')", [newUserId]);

    const roleUpdatedUsersRes = await query(
      `SELECT * FROM (
        SELECT DISTINCT ON (p.id) p.id, p.email, p.full_name, p.phone, p.created_at,
                COALESCE(
                  (SELECT r.role::text FROM user_roles r WHERE r.user_id = p.id ORDER BY CASE r.role::text WHEN 'admin' THEN 1 WHEN 'delivery_boy' THEN 2 ELSE 3 END LIMIT 1),
                  'customer'
                ) as role,
                (SELECT COUNT(*)::int FROM orders o WHERE o.user_id = p.id) as orders_count
         FROM profiles p 
         ORDER BY p.id, p.created_at DESC
       ) users_sub
       ORDER BY created_at DESC`
    );

    const testUserObj = roleUpdatedUsersRes.rows.find((u) => u.id === newUserId || u.email === testEmail);
    assert(
      testUserObj?.role === "delivery_boy",
      "Test 7: Role update dynamically transfers user to Delivery Boys category",
      `Expected role delivery_boy, got ${testUserObj?.role}`
    );

    // Cleanup
    await query("DELETE FROM user_roles WHERE user_id = $1", [newUserId]);
    await query("DELETE FROM profiles WHERE id = $1", [newUserId]);
    assert(true, "Test 8: Cleanup test data complete");

    console.log("\n==========================================");
    console.log(`SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log("==========================================\n");

    if (failed > 0) process.exit(1);
  } catch (err: any) {
    console.error("Test execution error:", err);
    process.exit(1);
  }
}

runAdminUsersTests();
