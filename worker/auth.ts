export type AuthEnv = Env & { APP_PASSWORD?: string };

const SESSION_COOKIE = "mykeep_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 365;
const LOGIN_WINDOW_MS = 60_000;
const LOGIN_MAX_FAILURES = 10;
const failedLogins = new Map<string, { count: number; resetAt: number }>();

export function isLoginRateLimited(request: Request): boolean {
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";
  const entry = failedLogins.get(ip);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    failedLogins.delete(ip);
    return false;
  }
  return entry.count >= LOGIN_MAX_FAILURES;
}

export function recordFailedLogin(request: Request): void {
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";
  const now = Date.now();
  const entry = failedLogins.get(ip);
  if (!entry || now > entry.resetAt) {
    failedLogins.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearLoginFailures(request: Request): void {
  failedLogins.delete(request.headers.get("CF-Connecting-IP") ?? "local");
}

export function hasAppPassword(env: AuthEnv): boolean {
  return typeof env.APP_PASSWORD === "string" && env.APP_PASSWORD.length > 0;
}

async function sha256Bytes(value: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return new Uint8Array(digest);
}

export async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([sha256Bytes(a), sha256Bytes(b)]);
  let diff = 0;
  for (let i = 0; i < hashA.length; i += 1) diff |= hashA[i] ^ hashB[i];
  return diff === 0;
}

async function sha256Hex(value: string): Promise<string> {
  return toHex((await sha256Bytes(value)).buffer as ArrayBuffer);
}

export async function verifyPassword(input: string, configured: string): Promise<boolean> {
  if (/^[0-9a-f]{64}$/i.test(configured)) {
    return constantTimeEqual(await sha256Hex(input), configured.toLowerCase());
  }
  return constantTimeEqual(input, configured);
}

async function signingKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`mykeep-session:${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function toHex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function cookieValue(request: Request, name: string): string | null {
  const header = request.headers.get("Cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

export async function createSessionCookie(password: string, isHttps: boolean): Promise<string> {
  const payload = `v1.${Date.now()}.${crypto.randomUUID()}`;
  const sig = await crypto.subtle.sign("HMAC", await signingKey(password), new TextEncoder().encode(payload));
  const token = `${payload}.${toHex(sig)}`;
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${isHttps ? "; Secure" : ""}`;
}

export function clearSessionCookie(isHttps: boolean): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isHttps ? "; Secure" : ""}`;
}

export async function isAuthenticatedRequest(request: Request, env: AuthEnv): Promise<boolean> {
  if (!hasAppPassword(env)) return true;
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token) return false;
  const lastDot = token.lastIndexOf(".");
  if (lastDot <= 0) return false;
  const payload = token.slice(0, lastDot);
  const sigHex = token.slice(lastDot + 1);
  if (!/^[0-9a-f]{64}$/.test(sigHex)) return false;
  const parts = payload.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const iat = Number(parts[1]);
  const now = Date.now();
  if (!Number.isFinite(iat) || iat > now + 60_000 || now - iat > SESSION_TTL_SECONDS * 1000) return false;
  const expected = await crypto.subtle.sign("HMAC", await signingKey(env.APP_PASSWORD!), new TextEncoder().encode(payload));
  return constantTimeEqual(sigHex, toHex(expected));
}
