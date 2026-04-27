import cors from "cors";
import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import multer from "multer";

const __filename = fileURLToPath(import.meta.url);
const root = path.resolve(path.dirname(__filename), "..");
const repoRoot = path.resolve(root, "..");
const dataDir = path.join(root, "data");
const uploadDir = path.join(dataDir, "uploads");
const historyPath = path.join(dataDir, "history.json");
const usersPath = path.join(dataDir, "users.json");
const aiScript = path.join(repoRoot, "ai-model", "infer.py");
const modelInfoScript = path.join(repoRoot, "ai-model", "model_info.py");
const port = Number(process.env.PORT ?? 8080);
const python = process.env.VISIONDL_PYTHON ?? "python";
const clients = new Set();

// Accept up to 8 images, 8 MB each. Also allow requests with NO file (blurry/text-only).
const upload = multer({ dest: uploadDir, limits: { fileSize: 8 * 1024 * 1024, files: 8 } });

const app = express();
app.use(cors());
app.use(express.json({ limit: "3mb" }));
// Parse regular (non-multipart) form bodies from the Pi blurry path
app.use(express.urlencoded({ extended: true }));

// ── helpers ──────────────────────────────────────────────────────────────────

function normalizeEmail(value) {
  return String(value ?? "").trim().toLowerCase();
}

function userFromRequest(req) {
  return normalizeEmail(
    req.header("x-user-email") ??
    req.query.user ??
    req.body?.user_email ??
    "guest@visiondl.local"
  );
}

async function resolveScanUserEmail(req) {
  const requested = userFromRequest(req);
  if (requested && requested !== "guest@visiondl.local") return requested;
  const allUsers = await users();
  if (allUsers.length === 1) return allUsers[0].email;
  return requested;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto
    .pbkdf2Sync(String(password), salt, 120000, 64, "sha512")
    .toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, saved) {
  const [salt, expected] = String(saved).split(":");
  const actual = crypto
    .pbkdf2Sync(String(password), salt, 120000, 64, "sha512")
    .toString("hex");
  return crypto.timingSafeEqual(
    Buffer.from(actual, "hex"),
    Buffer.from(expected, "hex")
  );
}

async function ensureData() {
  await fs.mkdir(uploadDir, { recursive: true });
  for (const filePath of [historyPath, usersPath]) {
    try {
      await fs.access(filePath);
    } catch {
      await fs.writeFile(filePath, JSON.stringify([], null, 2));
    }
  }
}

async function history() {
  try {
    const data = JSON.parse(await fs.readFile(historyPath, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function save(result) {
  const items = await history();
  const next = [result, ...items].slice(0, 500);
  await fs.writeFile(historyPath, JSON.stringify(next, null, 2));
}

async function users() {
  try {
    const data = JSON.parse(await fs.readFile(usersPath, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function saveUsers(next) {
  await fs.writeFile(usersPath, JSON.stringify(next, null, 2));
}

function broadcast(event, data, userEmail) {
  for (const client of clients) {
    if (userEmail && client.userEmail !== userEmail) continue;
    client.write(`event: ${event}\n`);
    client.write(`data: ${JSON.stringify(data)}\n\n`);
  }
}

function priorityStatus(current, next) {
  const order = { SAFE: 0, MODERATE: 1, RESTRICTED: 2 };
  return order[next] > order[current] ? next : current;
}

function applyUserSafetyProfile(result, user) {
  const allergyProfile = Array.isArray(user?.allergy_profile) ? user.allergy_profile : [];
  const next = {
    ...result,
    reasons: Array.isArray(result.reasons) ? [...result.reasons] : [],
    safety_flags: Array.isArray(result.safety_flags) ? [...result.safety_flags] : [],
  };

  const addFlag = (flag, reason, status = "RESTRICTED") => {
    if (!next.safety_flags.includes(flag)) next.safety_flags.push(flag);
    if (!next.reasons.includes(reason)) next.reasons.unshift(reason);
    next.status = priorityStatus(next.status, status);
  };

  if (allergyProfile.includes("diabetes") && (next.risk_scores?.diabetes ?? 0) >= 0.6) {
    addFlag("sugar_sensitivity", "Unsafe for your profile: sugar sensitivity detected.");
  }
  if (allergyProfile.includes("nut") && (next.risk_scores?.nut ?? 0) >= 0.6) {
    addFlag("nut_allergy", "Unsafe for your profile: nut allergen detected.");
  }
  if (allergyProfile.includes("soy") && (next.risk_scores?.soy ?? 0) >= 0.6) {
    addFlag("soy_sensitivity", "Unsafe for your profile: soy detected.");
  }
  if (allergyProfile.includes("lactose") && (next.risk_scores?.lactose ?? 0) >= 0.6) {
    addFlag("dairy_sensitivity", "Unsafe for your profile: dairy or lactose detected.");
  }
  if (
    allergyProfile.includes("chemical_sensitivity") &&
    (next.risk_scores?.chemical_sensitivity ?? 0) >= 0.55
  ) {
    addFlag("chemical_sensitivity", "Unsafe for your profile: additive sensitivity triggered.");
  }

  if (next.status === "RESTRICTED") {
    next.suggestion = "Product is unsafe for your saved profile or detected risk signals.";
  }

  return next;
}

function runAi({ imagePaths = [], body }) {
  return new Promise((resolve, reject) => {
    const args = [aiScript, "--json"];
    for (const imagePath of imagePaths) args.push("--image", imagePath);
    const textArg = body.ocr_text ?? body.text ?? body.ingredients ?? "";
    if (textArg) args.push("--text", String(textArg));
    if (body.product) args.push("--product", String(body.product));
    if (body.is_blurry !== undefined)
      args.push("--is-blurry", String(body.is_blurry));

    const child = spawn(python, args, { cwd: repoRoot, env: process.env });
    const timeout = setTimeout(() => {
      child.kill("SIGTERM");
      reject(
        new Error(
          "Processing took too long. Please upload a clearer, smaller image and try again."
        )
      );
    }, 60000);
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timeout);
      if (code !== 0) return reject(new Error(stderr || `AI process exited ${code}`));
      try {
        resolve(JSON.parse(stdout));
      } catch (error) {
        reject(new Error(`Could not parse AI output: ${stdout}\n${error}`));
      }
    });
  });
}

function runPythonJson(scriptPath, args = []) {
  return new Promise((resolve, reject) => {
    const child = spawn(python, [scriptPath, ...args], { cwd: repoRoot, env: process.env });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(stderr || `Python process exited ${code}`));
      try {
        resolve(JSON.parse(stdout));
      } catch (error) {
        reject(new Error(`Could not parse Python JSON output: ${stdout}\n${error}`));
      }
    });
  });
}

// ── routes ───────────────────────────────────────────────────────────────────

app.get("/health", (_req, res) =>
  res.json({ ok: true, service: "VisionDL backend", version: "2.0.0", aiScript })
);

// Auth
app.post("/auth/register", async (req, res, next) => {
  try {
    const name = String(req.body.name ?? "").trim();
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password ?? "");
    if (!name || !email || password.length < 6)
      return res.status(400).json({
        error: "Name, valid email, and 6-character password are required",
      });
    const items = await users();
    if (items.some((user) => user.email === email))
      return res.status(409).json({ error: "This email is already registered" });
    const user = {
      id: crypto.randomUUID(),
      name,
      email,
      password_hash: hashPassword(password),
      created_at: new Date().toISOString(),
      allergy_profile: [],
    };
    await saveUsers([...items, user]);
    res.status(201).json({ user: { id: user.id, name, email, allergy_profile: [] } });
  } catch (error) {
    next(error);
  }
});

app.post("/auth/login", async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password ?? "");
    const user = (await users()).find((item) => item.email === email);
    if (!user || !verifyPassword(password, user.password_hash))
      return res.status(401).json({ error: "Invalid email or password" });
    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        allergy_profile: user.allergy_profile ?? [],
      },
    });
  } catch (error) {
    next(error);
  }
});

// Update allergy profile
app.patch("/auth/profile", async (req, res, next) => {
  try {
    const email = userFromRequest(req);
    const allergy_profile = Array.isArray(req.body.allergy_profile)
      ? req.body.allergy_profile
      : [];
    const all = await users();
    const idx = all.findIndex((u) => u.email === email);
    if (idx === -1) return res.status(404).json({ error: "User not found" });
    all[idx] = { ...all[idx], allergy_profile };
    await saveUsers(all);
    res.json({ ok: true, allergy_profile });
  } catch (error) {
    next(error);
  }
});

// SSE stream
app.get("/events", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.userEmail = normalizeEmail(req.query.user);
  clients.add(res);
  res.write(`event: ready\n`);
  res.write(`data: ${JSON.stringify({ ok: true })}\n\n`);
  // Send a keepalive comment every 25s to prevent proxy timeouts
  const keepalive = setInterval(() => {
    try { res.write(`: ping\n\n`); } catch { clearInterval(keepalive); }
  }, 25000);
  req.on("close", () => {
    clearInterval(keepalive);
    clients.delete(res);
  });
});

// ── UPLOAD (main + blurry fix) ────────────────────────────────────────────────
// BUG FIX: multer now runs on the handler but the guard no longer rejects
// blurry-only requests that carry no file — they are allowed if is_blurry=true
// OR if any text body field is present.
app.post(
  "/upload",
  upload.fields([
    { name: "image", maxCount: 1 },
    { name: "images", maxCount: 8 },
  ]),
  async (req, res, next) => {
    try {
      const userEmail = await resolveScanUserEmail(req);
      const currentUser = (await users()).find((item) => item.email === userEmail);
      broadcast("processing", { started: true }, userEmail);

      const uploadedFiles = [
        ...((req.files?.image ?? [])),
        ...((req.files?.images ?? [])),
      ];

      const hasText =
        req.body.ocr_text || req.body.text || req.body.ingredients;
      const isBlurryFlag = String(req.body.is_blurry ?? "false").toLowerCase() === "true";

      // Allow through if: has files OR has text OR is blurry (Pi blurry path)
      if (uploadedFiles.length === 0 && !hasText && !isBlurryFlag) {
        return res
          .status(400)
          .json({ error: "Please upload at least one image or provide ingredient text." });
      }

      const rawResult = await runAi({
        imagePaths: uploadedFiles.map((file) => file.path),
        body: req.body,
      });
      const result = applyUserSafetyProfile(rawResult, currentUser);
      result.timestamp = new Date().toISOString();
      result.user_email = userEmail;
      result.source = uploadedFiles.length > 0 ? "upload" : "pi_camera";
      await save(result);
      broadcast("result", result, userEmail);
      res.json(result);

      // Cleanup uploaded temp files asynchronously
      for (const file of uploadedFiles) {
        fs.unlink(file.path).catch(() => {});
      }
    } catch (error) {
      next(error);
    }
  }
);

// Result / history endpoints
app.get("/result", async (req, res) => {
  const userEmail = userFromRequest(req);
  const items = (await history()).filter((item) => item.user_email === userEmail);
  if (!items[0]) return res.status(404).json({ error: "No scans yet" });
  res.json(items[0]);
});

app.get("/history", async (req, res) => {
  const userEmail = userFromRequest(req);
  const limit = Math.min(Number(req.query.limit ?? 200), 500);
  res.json(
    (await history())
      .filter((item) => item.user_email === userEmail)
      .slice(0, limit)
  );
});

app.get("/history/:timestamp", async (req, res) => {
  const userEmail = userFromRequest(req);
  const item = (await history()).find(
    (entry) =>
      entry.user_email === userEmail && entry.timestamp === req.params.timestamp
  );
  if (!item) return res.status(404).json({ error: "History item not found" });
  res.json(item);
});

app.delete("/history", async (req, res, next) => {
  try {
    const userEmail = userFromRequest(req);
    const all = await history();
    const kept = all.filter((item) => item.user_email !== userEmail);
    await fs.writeFile(historyPath, JSON.stringify(kept, null, 2));
    res.json({ ok: true, deleted: all.length - kept.length });
  } catch (error) {
    next(error);
  }
});

// Analytics — last 7 days risk counts
app.get("/analytics", async (req, res) => {
  const userEmail = userFromRequest(req);
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const items = (await history()).filter(
    (item) =>
      item.user_email === userEmail &&
      new Date(item.timestamp).getTime() >= weekAgo
  );
  const labels = ["diabetes", "nut", "soy", "lactose", "chemical_sensitivity"];
  const counts = Object.fromEntries(
    labels.map((label) => [
      label,
      items.filter((item) => (item.risk_scores?.[label] ?? 0) >= 0.6).length,
    ])
  );
  const byStatus = {
    SAFE: items.filter((i) => i.status === "SAFE").length,
    MODERATE: items.filter((i) => i.status === "MODERATE").length,
    RESTRICTED: items.filter((i) => i.status === "RESTRICTED").length,
  };
  // Daily breakdown for the last 7 days
  const daily = [];
  for (let d = 6; d >= 0; d--) {
    const dayStart = new Date();
    dayStart.setDate(dayStart.getDate() - d);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setHours(23, 59, 59, 999);
    const dayItems = items.filter((item) => {
      const t = new Date(item.timestamp).getTime();
      return t >= dayStart.getTime() && t <= dayEnd.getTime();
    });
    daily.push({
      date: dayStart.toISOString().split("T")[0],
      total: dayItems.length,
      safe: dayItems.filter((i) => i.status === "SAFE").length,
      restricted: dayItems.filter((i) => i.status === "RESTRICTED").length,
    });
  }
  res.json({ risk_counts: counts, by_status: byStatus, daily, total: items.length });
});

// Stats — all-time summary
app.get("/stats", async (req, res) => {
  const userEmail = userFromRequest(req);
  const items = (await history()).filter((item) => item.user_email === userEmail);
  if (items.length === 0) return res.json({ total: 0 });
  const labels = ["diabetes", "nut", "soy", "lactose", "chemical_sensitivity"];
  const avgRisk = Object.fromEntries(
    labels.map((label) => [
      label,
      Math.round(
        (items.reduce((sum, item) => sum + (item.risk_scores?.[label] ?? 0), 0) /
          items.length) * 100
      ) / 100,
    ])
  );
  res.json({
    total: items.length,
    safe: items.filter((i) => i.status === "SAFE").length,
    moderate: items.filter((i) => i.status === "MODERATE").length,
    restricted: items.filter((i) => i.status === "RESTRICTED").length,
    avg_confidence:
      Math.round(
        (items.reduce((s, i) => s + (i.confidence ?? 0), 0) / items.length) * 100
      ) / 100,
    avg_risk: avgRisk,
    first_scan: items[items.length - 1]?.timestamp,
    last_scan: items[0]?.timestamp,
  });
});

app.get("/model-info", async (_req, res, next) => {
  try {
    const info = await runPythonJson(modelInfoScript);
    res.json(info);
  } catch (error) {
    next(error);
  }
});

// Error handler
app.use((error, _req, res, _next) => {
  console.error("[VisionDL Error]", error.message);
  res.status(500).json({ error: "VisionDL AI processing failed", detail: error.message });
});

await ensureData();
app.listen(port, "0.0.0.0", () =>
  console.log(`VisionDL backend v2.0 listening on http://0.0.0.0:${port}`)
);
