import { afterEach, describe, expect, it, vi } from "vitest";
import { ClamAvVirusScanner } from "./clamav-virus.scanner.js";

describe("ClamAvVirusScanner", () => {
  const scanner = new ClamAvVirusScanner();

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("marks normal buffers CLEAN when CLAMAV_HOST is not configured", async () => {
    vi.stubEnv("CLAMAV_HOST", "");
    await expect(scanner.scan(Buffer.from("%PDF-1.7 normal content"))).resolves.toBe("CLEAN");
  });

  it("rejects the EICAR test signature even without an external ClamAV daemon", async () => {
    vi.stubEnv("CLAMAV_HOST", "");
    const eicar = Buffer.from(
      "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*",
      "ascii",
    );
    await expect(scanner.scan(eicar)).resolves.toBe("INFECTED");
  });
});
