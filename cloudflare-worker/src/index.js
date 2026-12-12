/**
 * Portfolio publisher — auth + GitHub API publish (Cloudflare Worker).
 */

const COOKIE_NAME = "portfolio_session";
const SESSION_HOURS = 8;

export default {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);
      const origin = request.headers.get("Origin");
      const cors = buildCors(origin, env);

      if (request.method === "OPTIONS") {
        return corsPreflight(cors);
      }

      const route = url.pathname.replace(/\/+$/, "") || "/";

      if (route === "/api/login" && request.method === "POST") {
        return withCors(await handleLogin(request, env), cors);
      }
      if (route === "/api/logout" && request.method === "POST") {
        return withCors(await handleLogout(), cors);
      }
      if (route === "/api/me" && request.method === "GET") {
        return withCors(await handleMe(request, env), cors);
      }
      if (route === "/api/publish" && request.method === "POST") {
        return withCors(await handlePublish(request, env), cors);
      }
      if (route === "/api/health" && request.method === "GET") {
        return withCors(json({ ok: true }), cors);
      }

      return withCors(json({ error: "Not found" }, 404), cors);
    } catch (err) {
      console.error(err);
      return json({ error: "Internal server error" }, 500);
    }
  },
};

function buildCors(origin, env) {
  const allowed = String(env.ALLOWED_ORIGIN || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!origin || !allowed.includes(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
  };
}

function corsPreflight(cors) {
  if (!cors) return new Response(null, { status: 403 });
  return new Response(null, { status: 204, headers: cors });
}

function withCors(response, cors) {
  if (!cors) return response;
  const headers = new Headers(response.headers);
  Object.entries(cors).forEach(([k, v]) => headers.set(k, v));
  return new Response(response.body, { status: response.status, headers });
}

function json(data, status = 200, extraHeaders = {}) {
  const headers = new Headers({
    "Content-Type": "application/json",
    ...extraHeaders,
  });
  return new Response(JSON.stringify(data), { status, headers });
}

function timingSafeEqual(a, b) {
  const sa = String(a);
  const sb = String(b);
  if (sa.length !== sb.length) return false;
  let out = 0;
  for (let i = 0; i < sa.length; i++) out |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  return out === 0;
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function verifyAdminPassword(password, env) {
  if (!password) return false;
  if (env.ADMIN_PASSWORD_HASH) {
    const candidate = await sha256Hex(password);
    return timingSafeEqual(candidate, String(env.ADMIN_PASSWORD_HASH).trim().toLowerCase());
  }
  if (env.ADMIN_PASSWORD) {
    return timingSafeEqual(password, env.ADMIN_PASSWORD);
  }
  return false;
}

async function signSession(env) {
  const exp = Date.now() + SESSION_HOURS * 60 * 60 * 1000;
  const payload = JSON.stringify({ sub: "admin", exp });
  const payloadB64 = btoa(payload);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.SESSION_SECRET || "missing-secret"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payloadB64));
  const sig = [...new Uint8Array(sigBuf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${payloadB64}.${sig}`;
}

async function verifySessionCookie(request, env) {
  const cookie = getCookie(request, COOKIE_NAME);
  if (!cookie || !env.SESSION_SECRET) return false;
  const [payloadB64, sig] = cookie.split(".");
  if (!payloadB64 || !sig) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.SESSION_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const sigBytes = new Uint8Array(sig.match(/.{1,2}/g).map((h) => parseInt(h, 16)));
  const ok = await crypto.subtle.verify("HMAC", key, sigBytes, new TextEncoder().encode(payloadB64));
  if (!ok) return false;
  const payload = JSON.parse(atob(payloadB64));
  if (!payload.exp || Date.now() > payload.exp) return false;
  return true;
}

function getCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  const parts = header.split(";").map((p) => p.trim());
  for (const part of parts) {
    if (part.startsWith(name + "=")) return part.slice(name.length + 1);
  }
  return null;
}

function sessionCookieHeader(token) {
  return `${COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=${SESSION_HOURS * 3600}`;
}

function clearSessionCookieHeader() {
  return `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0`;
}

async function handleLogin(request, env) {
  if (!(await rateLimit(request, env, "login"))) {
    return json({ error: "Too many attempts. Try again later." }, 429);
  }
  const body = await request.json().catch(() => ({}));
  if (!(await verifyAdminPassword(body.password, env))) {
    return json({ error: "Invalid credentials." }, 401);
  }
  if (!env.SESSION_SECRET) {
    return json({ error: "Server misconfigured (SESSION_SECRET)." }, 503);
  }
  const token = await signSession(env);
  return json({ ok: true, user: "admin" }, 200, {
    "Set-Cookie": sessionCookieHeader(token),
  });
}

async function handleLogout() {
  return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookieHeader() });
}

async function handleMe(request, env) {
  const authed = await verifySessionCookie(request, env);
  if (!authed) return json({ error: "Unauthorized" }, 401);
  return json({ admin: true, user: "admin" });
}

async function handlePublish(request, env) {
  if (!(await verifySessionCookie(request, env))) {
    return json({ error: "Unauthorized" }, 401);
  }
  if (!(await rateLimit(request, env, "publish"))) {
    return json({ error: "Too many publish attempts." }, 429);
  }

  try {
    assertGithubEnv(env);
  } catch {
    return json({ error: "GitHub integration not configured on worker." }, 503);
  }

  const maxBytes = parseInt(env.MAX_UPLOAD_BYTES || "5242880", 10);
  const form = await request.formData();
  const portfolioRaw = form.get("portfolio");
  const resume = form.get("resume");

  if (typeof portfolioRaw !== "string") {
    return json({ error: "Missing portfolio JSON field." }, 400);
  }
  if (!(resume instanceof File)) {
    return json({ error: "Missing resume PDF file." }, 400);
  }

  let portfolio;
  try {
    portfolio = JSON.parse(portfolioRaw);
  } catch {
    return json({ error: "Invalid portfolio JSON." }, 400);
  }

  const validationError = validatePortfolio(portfolio);
  if (validationError) return json({ error: validationError }, 400);

  if (!resume.name.toLowerCase().endsWith(".pdf")) {
    return json({ error: "Resume must be a PDF." }, 400);
  }
  if (resume.size > maxBytes) {
    return json({ error: `Resume exceeds ${maxBytes} bytes.` }, 400);
  }

  const pdfBytes = new Uint8Array(await resume.arrayBuffer());
  if (!isPdf(pdfBytes)) {
    return json({ error: "Invalid PDF file." }, 400);
  }

  const publishedAt = new Date().toISOString();
  portfolio.publishedAt = publishedAt;

  const jsonPath = env.GITHUB_JSON_PATH || "data/portfolio-data.json";
  const resumePath = env.GITHUB_RESUME_PATH || "assets/resume/resume.pdf";
  const backupPrefix = env.GITHUB_BACKUP_PREFIX || "backups/resumes";
  const stamp = publishedAt.replace(/[:.]/g, "-");
  const backupPath = `${backupPrefix}/${stamp}-resume.pdf`;

  try {
    const currentResume = await githubGetContent(env, resumePath).catch(() => null);

    if (currentResume && currentResume.content) {
      await githubPutFile(env, backupPath, currentResume.content, `backup: resume before ${stamp}`, null);
    }

    const portfolioText = JSON.stringify(portfolio, null, 2) + "\n";
    const portfolioB64 = bytesToBase64(new TextEncoder().encode(portfolioText));
    const currentJson = await githubGetContent(env, jsonPath).catch(() => null);
    const resumeB64 = bytesToBase64(pdfBytes);

    await githubPutFile(
      env,
      jsonPath,
      portfolioB64,
      `publish: portfolio data ${stamp}`,
      currentJson?.sha || null
    );

    await githubPutFile(
      env,
      resumePath,
      resumeB64,
      `publish: resume PDF ${stamp}`,
      currentResume?.sha || null
    );

    return json({
      ok: true,
      publishedAt,
      backupPath: currentResume ? backupPath : null,
    });
  } catch (err) {
    console.error(err);
    return json({ error: err.message || "Publish failed." }, 500);
  }
}

function validatePortfolio(data) {
  if (!data || typeof data !== "object") return "Portfolio must be an object.";
  if (!String(data.name || "").trim()) return "Portfolio name is required.";
  if (!String(data.designation || "").trim()) return "Designation is required.";
  if (!data.contact || typeof data.contact !== "object") return "Contact object is required.";
  const arrays = ["skills", "experience", "projects", "certifications", "education"];
  for (const key of arrays) {
    if (!Array.isArray(data[key])) return `${key} must be an array.`;
  }
  return null;
}

function isPdf(bytes) {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

function assertGithubEnv(env) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_OWNER || !env.GITHUB_REPO) {
    throw new Error("GitHub env not configured");
  }
}

function ghContentPath(path) {
  return path.split("/").map(encodeURIComponent).join("/");
}

async function githubGetContent(env, path) {
  const branch = env.GITHUB_BRANCH || "main";
  const url = `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/${ghContentPath(
    path
  )}?ref=${encodeURIComponent(branch)}`;

  const res = await fetch(url, {
    headers: githubHeaders(env),
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub read failed (${res.status}): ${text}`);
  }
  const data = await res.json();
  return { sha: data.sha, content: data.content.replace(/\n/g, "") };
}

async function githubPutFile(env, path, base64Content, message, sha) {
  const branch = env.GITHUB_BRANCH || "main";
  const url = `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/contents/${ghContentPath(path)}`;

  const body = {
    message,
    content: base64Content,
    branch,
  };
  if (sha) body.sha = sha;

  const res = await fetch(url, {
    method: "PUT",
    headers: {
      ...githubHeaders(env),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub write failed (${res.status}): ${text}`);
  }
  return res.json();
}

function githubHeaders(env) {
  return {
    Authorization: `Bearer ${env.GITHUB_TOKEN}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "portfolio-publisher-worker",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

const rateBuckets = new Map();

async function rateLimit(request, env, bucket) {
  const limit = parseInt(env.RATE_LIMIT_PER_MINUTE || "30", 10);
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const windowMs = 60 * 1000;
  let entry = rateBuckets.get(key);
  if (!entry || now - entry.start > windowMs) {
    entry = { start: now, count: 0 };
    rateBuckets.set(key, entry);
  }
  entry.count += 1;
  if (entry.count > limit) return false;
  return true;
}