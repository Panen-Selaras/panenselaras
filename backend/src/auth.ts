// Utilitas autentikasi & sesi cookie HttpOnly bertanda tangan HMAC-SHA256.
// Menggunakan modul Node.js crypto bawaan tanpa ketergantungan framework eksternal.

import crypto from "crypto";
import fs from "fs";
import path from "path";
import type { PublicUser, Role, UserAccount } from "./types";

export const SESSION_COOKIE = "ps_session";
const DATA_DIR = path.join(process.cwd(), "data");
const SECRET_PATH = path.join(DATA_DIR, "secret.key");

function getSigningSecret(): string {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv) return fromEnv;

  const g = globalThis as unknown as { __psSessionSecret?: string };
  if (g.__psSessionSecret) return g.__psSessionSecret;

  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(SECRET_PATH)) {
      const saved = fs.readFileSync(SECRET_PATH, "utf8").trim();
      if (saved.length >= 32) {
        g.__psSessionSecret = saved;
        return saved;
      }
    }
    const generated = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(SECRET_PATH, generated, { mode: 0o600 });
    g.__psSessionSecret = generated;
    return generated;
  } catch {
    const fallback = crypto.randomBytes(32).toString("hex");
    g.__psSessionSecret = fallback;
    return fallback;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const expected = Buffer.from(keyHex, "hex");
    const actual = crypto.scryptSync(password, salt, 64);
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export interface SessionPayload {
  uid: string;
  role: Role;
  exp: number;
}

export function signSessionToken(user: Pick<PublicUser, "id" | "role">): string {
  const payload: SessionPayload = {
    uid: user.id,
    role: user.role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getSigningSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  try {
    const expectedSig = crypto.createHmac("sha256", getSigningSecret()).update(body).digest("base64url");
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.uid || !parsed.role || typeof parsed.exp !== "number") return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookieValue(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const pairs = cookieHeader.split(";");
  for (const part of pairs) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const k = part.slice(0, eqIdx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(eqIdx + 1).trim());
    }
  }
  return undefined;
}

export function buildSessionSetCookie(token: string): string {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}`;
}

export function buildClearSessionSetCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function toPublicUser(u: UserAccount): PublicUser {
  return {
    id: u.id,
    email: u.email,
    role: u.role,
    name: u.name,
    farmerId: u.farmerId,
    groupId: u.groupId,
    buyerId: u.buyerId,
    groupLabel: u.groupLabel,
  };
}

export function roleHomePath(role: Role): string {
  switch (role) {
    case "pembeli":
      return "/pembeli";
    case "ketua":
      return "/ketua";
    case "petani":
      return "/petani";
    case "juri":
      return "/juri";
  }
}
