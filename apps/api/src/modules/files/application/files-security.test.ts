import { afterEach, describe, expect, it, vi } from "vitest";
import { ClamAvVirusScanner } from "../infrastructure/clamav-virus.scanner.js";
import { FilesService } from "./files.service.js";
import { FileAccessDeniedError } from "../domain/file-errors.js";

describe("ClamAvVirusScanner (H-7)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("fails closed (UNAVAILABLE) in production when CLAMAV_HOST is unset", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CLAMAV_HOST", "");
    const scanner = new ClamAvVirusScanner();
    await expect(scanner.scan(Buffer.from("clean content"))).resolves.toBe("UNAVAILABLE");
  });

  it("returns UNAVAILABLE when CLAMAV_PORT is invalid", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CLAMAV_HOST", "127.0.0.1");
    vi.stubEnv("CLAMAV_PORT", "99999");
    const scanner = new ClamAvVirusScanner();
    await expect(scanner.scan(Buffer.from("clean content"))).resolves.toBe("UNAVAILABLE");
  });
});

describe("FilesService.rescan authorization (H-8)", () => {
  it("blocks a SCIENTIFIC_SUPERVISOR without AttachedFileAccessPolicy permission", async () => {
    const stored = {
      id: "11111111-1111-4111-8111-111111111111",
      uploadedById: "other-user",
      originalName: "secret.pdf",
      fileSizeBytes: BigInt(100),
      scanStatus: "QUARANTINED" as const,
      isVirusScanned: false,
      objectKey: "k.pdf",
      storageProvider: "local",
      bucket: "b",
      mimeType: "application/pdf",
      isPrivate: true,
    };
    const objects = { findById: vi.fn().mockResolvedValue(stored), updateScanStatus: vi.fn() } as any;
    const storage = { read: vi.fn(), remove: vi.fn() } as any;
    const scanner = { scan: vi.fn() } as any;
    const access = { canDownload: vi.fn().mockResolvedValue(false) } as any;

    const service = new FilesService(objects, storage, scanner, access);
    await expect(
      service.rescan(stored.id, "unrelated-supervisor", ["SCIENTIFIC_SUPERVISOR"]),
    ).rejects.toBeInstanceOf(FileAccessDeniedError);
    expect(access.canDownload).toHaveBeenCalledWith(stored.id, "unrelated-supervisor", ["SCIENTIFIC_SUPERVISOR"]);
    expect(scanner.scan).not.toHaveBeenCalled();
  });

  it("allows rescan when AttachedFileAccessPolicy grants access", async () => {
    const stored = {
      id: "22222222-2222-4222-8222-222222222222",
      uploadedById: "trainee",
      originalName: "report.pdf",
      fileSizeBytes: BigInt(50),
      scanStatus: "QUARANTINED" as const,
      isVirusScanned: false,
      objectKey: "k2.pdf",
      storageProvider: "local",
      bucket: "b",
      mimeType: "application/pdf",
      isPrivate: true,
    };
    const objects = { findById: vi.fn().mockResolvedValue(stored), updateScanStatus: vi.fn() } as any;
    const storage = { read: vi.fn().mockResolvedValue(Buffer.from("ok")), remove: vi.fn() } as any;
    const scanner = { scan: vi.fn().mockResolvedValue("CLEAN") } as any;
    const access = { canDownload: vi.fn().mockResolvedValue(true) } as any;

    const service = new FilesService(objects, storage, scanner, access);
    await expect(
      service.rescan(stored.id, "assigned-supervisor", ["SCIENTIFIC_SUPERVISOR"]),
    ).resolves.toMatchObject({ scanStatus: "AVAILABLE" });
  });
});
