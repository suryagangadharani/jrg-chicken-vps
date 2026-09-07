import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const connectionString =
  process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:5432/jrg_chicken";

export const pool = new Pool({
  connectionString,
  ssl: process.env.NODE_ENV === "production" && process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

let useInMemory = false;

interface MemoryProfile {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  phone: string;
  created_at: string;
}

interface MemoryRole {
  id: string;
  user_id: string;
  role: string;
}

const memoryProfiles: MemoryProfile[] = [];
const memoryRoles: MemoryRole[] = [];
const memoryReviews: any[] = [];
const memoryPasswordResetTokens: any[] = [];

export async function query(text: string, params: any[] = []): Promise<{ rows: any[]; rowCount: number }> {
  if (!useInMemory) {
    try {
      const res = await pool.query(text, params);
      return { rows: res.rows, rowCount: res.rowCount ?? 0 };
    } catch (error: any) {
      if (error?.code === "ECONNREFUSED" || error?.message?.includes("connect ECONNREFUSED")) {
        console.warn("⚠️ PostgreSQL database unreachable at 127.0.0.1:5432. Active fallback to in-memory database engine.");
        useInMemory = true;
      } else {
        throw error;
      }
    }
  }

  // --- In-Memory Database Fallback Engine ---
  const sql = text.trim();

  // 1. COUNT profiles
  if (sql.trim().toLowerCase().startsWith("select count(*)") && sql.includes("profiles")) {
    return { rows: [{ count: memoryProfiles.length.toString() }], rowCount: 1 };
  }

  // UPDATE profiles SET password_hash
  if (sql.includes("UPDATE profiles SET password_hash")) {
    const newHash = params[0];
    const userId = params[1];
    const prof = memoryProfiles.find((p) => p.id === userId);
    if (prof) prof.password_hash = newHash;
    return { rows: prof ? [prof] : [], rowCount: prof ? 1 : 0 };
  }

  // 3. INSERT INTO profiles
  if (sql.includes("INSERT INTO profiles")) {
    const id = `user_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const email = params[0] || "";
    const password_hash = params[1] || "";
    const full_name = params[2] || "";
    const phone = params[3] || "";
    const created_at = new Date().toISOString();

    const newProfile: MemoryProfile = { id, email, password_hash, full_name, phone, created_at };
    memoryProfiles.push(newProfile);
    return { rows: [newProfile], rowCount: 1 };
  }

  // 4. INSERT INTO user_roles
  if (sql.includes("INSERT INTO user_roles")) {
    const id = `role_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const user_id = params[0];
    let role = params[1];
    if (!role) {
      if (sql.includes("'delivery_boy'")) role = "delivery_boy";
      else if (sql.includes("'admin'")) role = "admin";
      else role = "customer";
    }

    const newRole: MemoryRole = { id, user_id, role };
    memoryRoles.push(newRole);
    return { rows: [newRole], rowCount: 1 };
  }

  // 5. DELETE FROM profiles (cleanup)
  if (sql.includes("DELETE FROM profiles")) {
    const targetEmailOrId = params[0];
    const idx = memoryProfiles.findIndex((p) => p.email === targetEmailOrId || p.id === targetEmailOrId);
    if (idx !== -1) memoryProfiles.splice(idx, 1);
    return { rows: [], rowCount: 0 };
  }

  // 2. SELECT profiles (login / lookup / me)
  if (sql.includes("FROM profiles") && !sql.startsWith("DELETE") && !sql.startsWith("INSERT") && !sql.startsWith("UPDATE")) {
    if (params.length > 0) {
      const matched = memoryProfiles.filter((p) => {
        return params.some((param) => {
          if (!param) return false;
          const val = String(param).toLowerCase();
          return p.email.toLowerCase() === val || (p.phone && p.phone === val) || p.id === param;
        });
      });

      const rows = matched.map((p) => {
        const roleObj = memoryRoles.find((r) => r.user_id === p.id);
        return { ...p, role: roleObj ? roleObj.role : "customer" };
      }).sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
      return { rows, rowCount: rows.length };
    }
    const rows = memoryProfiles.map((p) => {
      const roleObj = memoryRoles.find((r) => r.user_id === p.id);
      return { ...p, role: roleObj ? roleObj.role : "customer" };
    }).sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
    return { rows, rowCount: rows.length };
  }

  // 5b. DELETE FROM user_roles
  if (sql.includes("DELETE FROM user_roles")) {
    const targetUserId = params[0];
    for (let i = memoryRoles.length - 1; i >= 0; i--) {
      if (memoryRoles[i].user_id === targetUserId) {
        memoryRoles.splice(i, 1);
      }
    }
    return { rows: [], rowCount: 0 };
  }

  // 6. REVIEWS support in Memory DB
  if (sql.includes("FROM reviews")) {
    let result = [...memoryReviews];
    if (sql.includes("WHERE order_id =")) {
      result = result.filter((r) => r.order_id === params[0]);
    } else if (sql.includes("WHERE user_id =")) {
      result = result.filter((r) => r.user_id === params[0]);
    } else if (sql.includes("WHERE rating =")) {
      result = result.filter((r) => r.rating === Number(params[0]));
    }
    return { rows: result, rowCount: result.length };
  }

  if (sql.includes("INSERT INTO reviews")) {
    const id = `rev_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const newRev = {
      id,
      order_id: params[0],
      user_id: params[1],
      rating: params[2],
      review_text: params[3],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    memoryReviews.push(newRev);
    return { rows: [newRev], rowCount: 1 };
  }

  // 7. PASSWORD RESET TOKENS support in Memory DB
  if (sql.includes("INSERT INTO password_reset_tokens")) {
    const id = `token_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const user_id = params[0];
    const token_hash = params[1];
    const expires_at = params[2];
    const newToken = { id, user_id, token_hash, expires_at, used_at: null, created_at: new Date().toISOString() };
    memoryPasswordResetTokens.push(newToken);
    return { rows: [newToken], rowCount: 1 };
  }

  if (sql.includes("UPDATE password_reset_tokens")) {
    if (sql.includes("WHERE id =")) {
      const tokenId = params[0];
      const found = memoryPasswordResetTokens.find((t) => t.id === tokenId);
      if (found) found.used_at = new Date().toISOString();
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes("WHERE user_id =")) {
      const userId = params[0];
      const excludeId = params.length > 1 ? params[1] : null;
      for (const t of memoryPasswordResetTokens) {
        if (t.user_id === userId && t.id !== excludeId && !t.used_at) {
          t.used_at = new Date().toISOString();
        }
      }
      return { rows: [], rowCount: 1 };
    }
  }

  if (sql.includes("FROM password_reset_tokens")) {
    const tokenHash = params[0];
    let matched = memoryPasswordResetTokens.filter((t) => t.token_hash === tokenHash);
    if (sql.includes("used_at IS NULL")) {
      matched = matched.filter((t) => !t.used_at);
    }
    return { rows: matched, rowCount: matched.length };
  }

  return { rows: [], rowCount: 0 };
}

export async function migrateReviewsTable() {
  if (useInMemory) return;
  console.log("🛠 Verifying PostgreSQL 'reviews' table schema and order_id column...");

  // 1. Create table if missing
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS reviews (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        order_id UUID UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
        user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
        user_name TEXT NOT NULL DEFAULT 'Customer',
        rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
        review_text TEXT,
        comment TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  } catch (e: any) {
    console.warn("Notice creating reviews table:", e?.message);
  }

  // 2. Explicitly add order_id column if table already existed without order_id
  try {
    await pool.query(`ALTER TABLE reviews ADD COLUMN IF NOT EXISTS order_id UUID REFERENCES orders(id) ON DELETE CASCADE;`);
  } catch (e: any) {
    console.warn("Notice adding order_id column:", e?.message);
  }

  // 3. Explicitly add user_name column with default
  try {
    await pool.query(`ALTER TABLE reviews ADD COLUMN IF NOT EXISTS user_name TEXT DEFAULT 'Customer';`);
    await pool.query(`UPDATE reviews SET user_name = 'Customer' WHERE user_name IS NULL OR TRIM(user_name) = '';`);
  } catch (e: any) {
    console.warn("Notice adding user_name column:", e?.message);
  }

  // 4. Explicitly add review_text and comment columns
  try {
    await pool.query(`ALTER TABLE reviews ADD COLUMN IF NOT EXISTS review_text TEXT;`);
    await pool.query(`ALTER TABLE reviews ADD COLUMN IF NOT EXISTS comment TEXT;`);
  } catch (e: any) {
    console.warn("Notice adding review_text/comment columns:", e?.message);
  }

  // 5. Explicitly add updated_at column
  try {
    await pool.query(`ALTER TABLE reviews ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();`);
  } catch (e: any) {
    console.warn("Notice adding updated_at column:", e?.message);
  }

  // 6. Synchronize review_text and comment columns
  try {
    await pool.query(`
      UPDATE reviews 
      SET review_text = comment 
      WHERE (review_text IS NULL OR review_text = '') AND comment IS NOT NULL AND comment != '';

      UPDATE reviews 
      SET comment = review_text 
      WHERE (comment IS NULL OR comment = '') AND review_text IS NOT NULL AND review_text != '';
    `);
  } catch (e: any) {
    console.warn("Notice syncing review_text and comment:", e?.message);
  }

  // 7. Clean up duplicate non-null order_id records if any before applying UNIQUE constraint
  try {
    await pool.query(`
      DELETE FROM reviews a USING reviews b
      WHERE a.id < b.id AND a.order_id IS NOT NULL AND a.order_id = b.order_id;
    `);
  } catch (e: any) {
    console.warn("Notice deduplicating reviews:", e?.message);
  }

  // 8. Add UNIQUE constraint on order_id
  try {
    await pool.query(`
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'reviews_order_id_key'
        ) THEN
          ALTER TABLE reviews ADD CONSTRAINT reviews_order_id_key UNIQUE (order_id);
        END IF;
      EXCEPTION WHEN others THEN null;
      END $$;
    `);
  } catch (e: any) {
    console.warn("Notice adding unique constraint on order_id:", e?.message);
  }

  // 9. Add Indexes
  try {
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_reviews_order ON reviews(order_id);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_reviews_user ON reviews(user_id);`);
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_reviews_rating ON reviews(rating);`);
  } catch (e: any) {
    console.warn("Notice creating review indexes:", e?.message);
  }

  console.log("✅ Reviews table schema verification & migration completed.");
}

export async function initDatabase() {
  try {
    console.log("Initializing PostgreSQL database...");
    const schemaPath = path.join(__dirname, "schema.sql");
    if (fs.existsSync(schemaPath)) {
      const sql = fs.readFileSync(schemaPath, "utf8");
      try {
        await pool.query(sql);
      } catch (e: any) {
        console.warn("Schema init notice:", e?.message);
      }

      // Execute each migration independently to ensure isolated success
      try {
        await pool.query("DO $$ BEGIN ALTER TYPE app_role ADD VALUE 'delivery_boy'; EXCEPTION WHEN duplicate_object THEN null; WHEN others THEN null; END $$;");
      } catch {}
      try {
        await pool.query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_boy_id UUID REFERENCES profiles(id) ON DELETE SET NULL;");
      } catch {}
      try {
        await pool.query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount NUMERIC(10,2) NOT NULL DEFAULT 0;");
      } catch {}

      try {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS order_assignments (
              id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
              order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
              delivery_boy_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
              status TEXT NOT NULL DEFAULT 'assigned',
              assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
              completed_at TIMESTAMPTZ
          );
        `);
      } catch {}

      try {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS website_visits (
              id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
              session_id TEXT NOT NULL,
              path TEXT NOT NULL DEFAULT '/',
              created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
          CREATE INDEX IF NOT EXISTS idx_website_visits_created ON website_visits(created_at);
        `);
      } catch {}

      try {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS notification_events (
              event_key TEXT PRIMARY KEY,
              created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `);
      } catch {}

      try {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS store_settings (
              key TEXT PRIMARY KEY,
              value JSONB NOT NULL,
              updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `);
      } catch {}

      try {
        await pool.query("ALTER TABLE categories ADD COLUMN IF NOT EXISTS image_url TEXT;");
        await pool.query("ALTER TABLE banners ADD COLUMN IF NOT EXISTS subtitle TEXT;");
        await pool.query("ALTER TABLE banners ADD COLUMN IF NOT EXISTS button_text TEXT;");
        await pool.query("ALTER TABLE notification_tokens ALTER COLUMN user_id DROP NOT NULL;");
      } catch {}

      try {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS password_reset_tokens (
              id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
              user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
              token_hash TEXT NOT NULL,
              expires_at TIMESTAMPTZ NOT NULL,
              used_at TIMESTAMPTZ,
              created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
          CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user ON password_reset_tokens(user_id);
          CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_hash ON password_reset_tokens(token_hash);
        `);
      } catch (e: any) {
        console.warn("Notice creating password_reset_tokens table:", e?.message);
      }

      // Dedicated, isolated migration for reviews table
      await migrateReviewsTable();

      try {
        // Clean up duplicate address records per user
        await pool.query(`
          DELETE FROM addresses a USING addresses b
          WHERE a.id < b.id 
            AND a.user_id = b.user_id 
            AND LOWER(TRIM(a.line1)) = LOWER(TRIM(b.line1)) 
            AND LOWER(TRIM(COALESCE(a.line2, ''))) = LOWER(TRIM(COALESCE(b.line2, ''))) 
            AND LOWER(TRIM(a.city)) = LOWER(TRIM(b.city)) 
            AND TRIM(a.pincode) = TRIM(b.pincode);
        `);

        // Clean up duplicate user roles
        await pool.query(`
          DELETE FROM user_roles a USING user_roles b 
          WHERE a.id < b.id AND a.user_id = b.user_id AND a.role = b.role;
        `);
      } catch (e: any) {
        console.warn("Auto-migration notice:", e?.message);
      }
      console.log("Database schema, deduplication & seed verification completed successfully.");
    }
  } catch (err: any) {
    if (err?.code === "ECONNREFUSED" || err?.message?.includes("connect ECONNREFUSED")) {
      useInMemory = true;
      console.warn("⚠️ Local PostgreSQL offline. Server started using In-Memory Database Fallback.");
    } else {
      console.error("Failed to initialize PostgreSQL database:", err);
    }
  }
}

