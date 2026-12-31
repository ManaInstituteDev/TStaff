import { afterEach, describe, expect, it, vi } from "vitest";
import { encryptInitialPassword, decryptInitialPassword } from "./credential-cipher.js";
import { LoginRateLimiter } from "./login-rate-limiter.js";

describe("credential-cipher (C-2)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("throws in non-test environments when no encryption key is configured", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CREDENTIAL_ENCRYPTION_KEY", "");
    vi.stubEnv("SESSION_SECRET", "");
    expect(() => encryptInitialPassword("secret-123")).toThrow(
      "CREDENTIAL_ENCRYPTION_KEY or SESSION_SECRET must be configured",
    );
  });

  it("round-trips with an explicit key using HKDF-derived AES-256-GCM", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CREDENTIAL_ENCRYPTION_KEY", "test-explicit-secret-value-at-least-32-chars");
    const cipher = encryptInitialPassword("TempPass!99");
    expect(cipher).not.toContain("TempPass!99");
    expect(decryptInitialPassword(cipher)).toBe("TempPass!99");

    vi.stubEnv("CREDENTIAL_ENCRYPTION_KEY", "different-secret-value-at-least-32-chars-x");
    expect(decryptInitialPassword(cipher)).toBeNull();
  });
});

describe("LoginRateLimiter (H-6)", () => {
  it("blocks after 5 failures for the same phone and resets on success", () => {
    const limiter = new LoginRateLimiter();
    const now = 1_000_000;
    for (let i = 0; i < 5; i += 1) {
      expect(limiter.check("10.0.0.1", "09120000000", now).allowed).toBe(true);
      limiter.recordFailure("09120000000", now);
    }
    const blocked = limiter.check("10.0.0.2", "09120000000", now);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    limiter.resetPhone("09120000000");
    expect(limiter.check("10.0.0.2", "09120000000", now).allowed).toBe(true);
  });

  it("blocks after 20 attempts from the same IP", () => {
    const limiter = new LoginRateLimiter();
    const now = 2_000_000;
    for (let i = 0; i < 20; i += 1) {
      expect(limiter.check("10.0.0.9", `091200000${String(i).padStart(2, "0")}`, now).allowed).toBe(true);
      limiter.recordAttempt("10.0.0.9", now);
    }
    expect(limiter.check("10.0.0.9", "09129999999", now).allowed).toBe(false);
    expect(limiter.check("10.0.0.10", "09129999999", now).allowed).toBe(true);
  });
});
