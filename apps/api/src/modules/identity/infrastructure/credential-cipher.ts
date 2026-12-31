import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const PREFIX = "v1";
const HKDF_SALT = "tstaff-credential-cipher-v1";
const HKDF_INFO = "initial-password-encryption";

let ephemeralTestKey: Buffer | undefined;

function getKey(): Buffer {
  const secret =
    process.env.CREDENTIAL_ENCRYPTION_KEY?.trim() ||
    process.env.SESSION_SECRET?.trim();
  if (!secret) {
    if (process.env.NODE_ENV === "test") {
      ephemeralTestKey ??= randomBytes(32);
      return ephemeralTestKey;
    }
    throw new Error(
      "CREDENTIAL_ENCRYPTION_KEY or SESSION_SECRET must be configured",
    );
  }
  return Buffer.from(
    hkdfSync("sha256", secret, HKDF_SALT, HKDF_INFO, 32),
  );
}

export function encryptInitialPassword(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptInitialPassword(payload: string | null | undefined): string | null {
  if (!payload) return null;
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== PREFIX) return null;
  try {
    const iv = Buffer.from(parts[1]!, "base64url");
    const tag = Buffer.from(parts[2]!, "base64url");
    const encrypted = Buffer.from(parts[3]!, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", getKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
