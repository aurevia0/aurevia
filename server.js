import dotenv from "dotenv";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, ".env") });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SECRET_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_SECRET_KEY in .env");
}

const db = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false
  }
});

const sessions = new Map();

const hash = (password, salt) =>
  crypto.scryptSync(password, salt, 32);

const safeCompare = (a, b) =>
  a.length === b.length && crypto.timingSafeEqual(a, b);

async function getBalance(userId) {
  const { data, error } = await db
    .from("ledger")
    .select("cents")
    .eq("user_id", userId);

  if (error) throw error;

  return (data || []).reduce((sum, row) => sum + Number(row.cents), 0);
}

async function getAdminUsers() {
  const { data: users, error: userError } = await db
    .from("users")
    .select("id,name,email")
    .order("name");

  if (userError) throw userError;

  const { data: entries, error: ledgerError } = await db
    .from("ledger")
    .select("user_id,cents");

  if (ledgerError) throw ledgerError;

  const balances = new Map();

  for (const entry of entries || []) {
    const id = String(entry.user_id);
    balances.set(id, (balances.get(id) || 0) + Number(entry.cents));
  }

  return (users || []).map(user => ({
    ...user,
    cents: balances.get(String(user.id)) || 0
  }));
}

const adminUser = process.env.ADMIN_USERNAME;
const adminPassword = process.env.ADMIN_PASSWORD;
console.log("Admin password loaded:", Boolean(adminPassword));
console.log("Admin password length:", adminPassword?.length);

if (!adminUser || !adminPassword || adminPassword.length < 12) {
  throw new Error(
    "Set ADMIN_USERNAME and a strong ADMIN_PASSWORD of at least 12 characters."
  );
}

const types = {
  html: "text/html; charset=utf-8",
  css: "text/css; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  json: "application/json; charset=utf-8",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  svg: "image/svg+xml",
  ico: "image/x-icon"
};

const server = http.createServer(async (req, res) => {
  const send = (status, data, headers = {}) => {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers
    });
    res.end(JSON.stringify(data));
  };

  const pathname = new URL(req.url, "http://localhost").pathname;

  if (!pathname.startsWith("/api/")) {
    if (req.method !== "GET") {
      return send(405, { error: "Method not allowed" });
    }

    const requested = pathname === "/" ? "index.html" : pathname.slice(1);

    if (
      requested.includes("..") ||
      requested.includes("\\") ||
      requested.includes("/")
    ) {
      return send(404, { error: "Not found" });
    }

    const publicDir = path.join(__dirname, "public");
    const filePath = path.join(publicDir, requested);

    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      return send(404, { error: "Not found" });
    }

    res.writeHead(200, {
      "Content-Type":
        types[path.extname(filePath).slice(1)] ||
        "application/octet-stream",
      "X-Content-Type-Options": "nosniff"
    });

    return res.end(fs.readFileSync(filePath));
  }

  try {
    let d = {};

    if (req.method === "POST") {
      if (!String(req.headers["content-type"] || "").includes("application/json")) {
        return send(415, { error: "JSON only" });
      }

      let body = "";

      for await (const chunk of req) {
        body += chunk;

        if (body.length > 10000) {
          return send(413, { error: "Request too large" });
        }
      }

      d = JSON.parse(body || "{}");
    } else if (req.method !== "GET") {
      return send(405, { error: "Method not allowed" });
    }

    const sid = /sid=([a-f0-9]+)/.exec(req.headers.cookie || "")?.[1];
    const me = sid ? sessions.get(sid) : null;

    const login = value => {
      const token = crypto.randomBytes(32).toString("hex");
      sessions.set(token, value);

      const secure =
        process.env.NODE_ENV === "production" ? "; Secure" : "";

      return send(
        200,
        { role: value.role },
        {
          "Set-Cookie":
            `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800${secure}`
        }
      );
    };

    const email = String(d.email || "").trim().toLowerCase();
    const password = String(d.password || "");

    // USER REGISTRATION
    if (pathname === "/api/signup" && req.method === "POST") {
      const name = String(d.name || "").trim();

      if (
        !name ||
        name.length > 150 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        password.length < 8
      ) {
        return send(400, {
          error: "Enter a valid name, email and password of 8+ characters."
        });
      }

      const { data: existing, error: lookupError } = await db
        .from("users")
        .select("id")
        .eq("email", email)
        .maybeSingle();

      if (lookupError) throw lookupError;

      if (existing) {
        return send(400, { error: "That email is already registered." });
      }

      const salt = crypto.randomBytes(16).toString("hex");

      const { data: user, error } = await db
        .from("users")
        .insert({
          name,
          email,
          salt,
          hash: hash(password, salt).toString("hex")
        })
        .select("id")
        .single();

      if (error) {
        if (error.code === "23505") {
          return send(400, { error: "That email is already registered." });
        }
        throw error;
      }

      return login({ role: "user", id: user.id });
    }

    // LOGIN
    
    // LOGIN
    if (pathname === "/api/login" && req.method === "POST") {
        console.log("ADMIN LOGIN CHECK:", {
  enteredUsername: email,
  configuredUsername: adminUser.trim().toLowerCase(),
  usernameMatches: email === adminUser.trim().toLowerCase(),
  passwordMatches: password === adminPassword,
  enteredPasswordLength: password.length,
  configuredPasswordLength: adminPassword.length
});
      if (
        email === adminUser.trim().toLowerCase() &&
        password === adminPassword
      ) {
        return login({ role: "admin" });
      }

      const { data: user, error } = await db
        .from("users")
        .select("id,salt,hash")
        .eq("email", email)
        .maybeSingle();

      if (error) throw error;

      if (
        !user ||
        !safeCompare(
          hash(password, user.salt),
          Buffer.from(user.hash, "hex")
        )
      ) {
        return send(401, { error: "Wrong login details." });
      }

      return login({ role: "user", id: user.id });
    }


    // LOGOUT
    if (pathname === "/api/logout") {
      if (sid) sessions.delete(sid);

      return send(
        200,
        {},
        {
          "Set-Cookie": "sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0"
        }
      );
    }

    if (!me) {
      return send(401, { error: "Please sign in." });
    }

    // ACCOUNT INFORMATION
    if (pathname === "/api/me" && req.method === "GET") {
      if (me.role === "admin") {
        return send(200, {
          role: "admin",
          users: await getAdminUsers()
        });
      }

      const { data: user, error } = await db
        .from("users")
        .select("name,email")
        .eq("id", me.id)
        .maybeSingle();

      if (error) throw error;

      if (!user) {
        return send(401, { error: "Account not found." });
      }

      const { data: history, error: historyError } = await db
        .from("ledger")
        .select("cents,note,at")
        .eq("user_id", me.id)
        .order("id", { ascending: false })
        .limit(100);

      if (historyError) throw historyError;

      return send(200, {
        role: "user",
        ...user,
        cents: await getBalance(me.id),
        history: history || []
      });
    }

    // UPDATE PROFILE
    if (
      pathname === "/api/profile" &&
      me.role === "user" &&
      req.method === "POST"
    ) {
      const name = String(d.name || "").trim();

      if (!name || name.length > 150) {
        return send(400, { error: "Enter a valid name." });
      }

      const { error } = await db
        .from("users")
        .update({ name })
        .eq("id", me.id);

      if (error) throw error;

      return send(200, {});
    }

    // ADMIN CREDIT / DEBIT
    if (pathname === "/api/credit" && req.method === "POST") {
      if (me.role !== "admin") {
        return send(403, { error: "Administrator access required." });
      }

      const raw = String(d.amount ?? "");

      if (!/^-?\d+(?:\.\d{1,2})?$/.test(raw)) {
        return send(400, {
          error: "Enter a valid amount with up to two decimal places."
        });
      }

      const cents = Math.round(Number(raw) * 100);
      const id = Number(d.id);
      const note = String(d.note || "Administrator adjustment")
        .trim()
        .slice(0, 100);

      if (
        !Number.isSafeInteger(cents) ||
        cents === 0 ||
        !Number.isSafeInteger(id) ||
        !note
      ) {
        return send(400, {
          error: "Invalid adjustment. Check the amount, user and note."
        });
      }

      const { data: user, error: userError } = await db
        .from("users")
        .select("id")
        .eq("id", id)
        .maybeSingle();

      if (userError) throw userError;

      if (!user) {
        return send(400, { error: "User not found." });
      }

      const currentBalance = await getBalance(id);

      if (currentBalance + cents < 0) {
        return send(400, {
          error: "This adjustment would make the account balance negative."
        });
      }

      const { error: insertError } = await db
        .from("ledger")
        .insert({
          user_id: id,
          cents,
          note
        });

      if (insertError) throw insertError;

      return send(200, {
        balance: await getBalance(id)
      });
    }

    return send(404, { error: "Not found." });

  } catch (error) {
    console.error("Server error:", error);
    return send(500, { error: "Something went wrong." });
  }
});

export default server;

if (process.argv[1]?.endsWith("server.js")) {
  server.listen(
    Number(process.env.PORT || 3000),
    "0.0.0.0",
    () => console.log(
      `Aurevia Capital listening on port ${process.env.PORT || 3000}`
    )
  );
}
