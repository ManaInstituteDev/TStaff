import { describe, it, expect } from "vitest";
import { randomBytes, scryptSync } from "node:crypto";
import { CryptoPasswordHasher, isScryptPasswordHash } from "./crypto-password-hasher.js";

describe("CryptoPasswordHasher (plaintext storage + legacy scrypt verification)", () => {
  const hasher = new CryptoPasswordHasher();

  it("stores passwords in plaintext without hashing", async () => {
    const stored = await hasher.hash("TStaff@Secure2026");
    expect(stored).toBe("TStaff@Secure2026");
    expect(isScryptPasswordHash(stored)).toBe(false);
  });

  it("verifies a matching plaintext password and rejects wrong ones", async () => {
    const password = "MySecretPassword#123";
    const stored = await hasher.hash(password);

    expect(await hasher.compare(password, stored)).toBe(true);
    expect(await hasher.compare("WrongPassword", stored)).toBe(false);
  });

  it("still verifies legacy scrypt salt:key hashes for existing accounts", async () => {
    const password = "LegacyPassword#2026";
    const salt = randomBytes(16).toString("hex");
    const legacyHash = `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;

    expect(isScryptPasswordHash(legacyHash)).toBe(true);
    expect(await hasher.compare(password, legacyHash)).toBe(true);
    expect(await hasher.compare("WrongPassword", legacyHash)).toBe(false);
  });

  it("rejects empty or non-matching stored values gracefully without throwing", async () => {
    expect(await hasher.compare("pass", "")).toBe(false);
    expect(await hasher.compare("pass", ":")).toBe(false);
    expect(await hasher.compare("pass", "salthex:notproperhexlength")).toBe(false);
  });
});
