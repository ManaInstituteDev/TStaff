import { acceptsMime, fileType, type FilePurpose } from "./file-types.js";
import { normalizeUploadedFileName } from "./file-name.js";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { basename, extname } from "node:path";
import { randomUUID } from "node:crypto";
import {
  FileAccessDeniedError,
  FileNotReadyError,
  FileScannerUnavailableError,
  FileTooLargeError,
  InvalidFileError,
  StoredObjectNotFoundError,
} from "../domain/file-errors.js";
import {
  PRIVATE_FILE_STORAGE,
  STORED_OBJECT_REPOSITORY,
  VIRUS_SCANNER,
  FILE_ACCESS,
  type FileAccessPort,
  type FileStorageLocation,
  type FileScanStatus,
  type PrivateFileStoragePort,
  type StoredObjectRecord,
  type StoredObjectRepositoryPort,
  type VirusScanResult,
  type VirusScannerPort,
} from "./ports/files.ports.js";

const DEFAULT_MAX_BYTES = 25 * 1024 * 1024;
@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);
  constructor(
    @Inject(STORED_OBJECT_REPOSITORY) private readonly objects: StoredObjectRepositoryPort,
    @Inject(PRIVATE_FILE_STORAGE) private readonly storage: PrivateFileStoragePort,
    @Inject(VIRUS_SCANNER) private readonly scanner: VirusScannerPort,
    @Inject(FILE_ACCESS) private readonly access: FileAccessPort,
  ) {}

  get maxBytes(): number {
    const configured = Number(process.env.FILE_MAX_BYTES);
    return Number.isSafeInteger(configured) && configured > 0 ? configured : DEFAULT_MAX_BYTES;
  }

  async upload(file: { originalname: string; mimetype: string; size: number; buffer: Buffer }, uploadedById: string, purpose: FilePurpose = "document") {
    if (!file?.buffer || !file.size) throw new InvalidFileError("فایل خالی است");
    if (file.size !== file.buffer.length) throw new InvalidFileError("اندازه فایل با محتوای آن سازگار نیست");
    if (file.size > this.maxBytes) throw new FileTooLargeError(this.maxBytes);
    const safeOriginalName = basename(normalizeUploadedFileName(file.originalname)).slice(0, 255);
    const extension = extname(safeOriginalName).toLowerCase();
    const type = fileType(extension, purpose);
    if (!type || (type.mime !== file.mimetype && !type.aliases?.includes(file.mimetype))) {
      throw new InvalidFileError(
        purpose === "message"
          ? "نوع فایل پیوست مجاز نیست"
          : purpose === "visual_report"
            ? "فقط فایل تصویری (PNG/JPG/WEBP) یا PDF/DOCX مجاز است"
            : "فقط فایل PDF یا DOCX پذیرفته می‌شود",
      );
    }
    if (!type.matches(file.buffer)) {
      throw new InvalidFileError("محتوای فایل با پسوند آن سازگار نیست");
    }

    const id = randomUUID();
    const objectKey = `${id}${extension}`;
    const location = this.storage.getUploadLocation();
    try {
      await this.storage.write(objectKey, file.buffer, location);
      await this.objects.create({
        id,
        ...location,
        objectKey,
        originalName: safeOriginalName,
        mimeType: type.mime,
        fileSizeBytes: BigInt(file.size),
        uploadedById,
        scanStatus: "QUARANTINED",
        isVirusScanned: false,
        isPrivate: true,
      });
    } catch (error) {
      await this.storage.remove(objectKey, location).catch(() => {
        this.logger.error(JSON.stringify({ event: "file_cleanup_failed", objectId: id }));
      });
      throw error;
    }

    let scan: VirusScanResult = "UNAVAILABLE";
    try {
      scan = await this.scanner.scan(file.buffer);
    } catch {
      this.logger.error(JSON.stringify({ event: "file_scan_failed", objectId: id }));
      return { id, originalName: safeOriginalName, size: file.size, scanStatus: "QUARANTINED" as const };
    }
    if (scan === "UNAVAILABLE") {
      return { id, originalName: safeOriginalName, size: file.size, scanStatus: "QUARANTINED" as const };
    }
    if (scan === "INFECTED") {
      await this.objects.updateScanStatus(id, "REJECTED", true);
      await this.storage.remove(objectKey, location);
      throw new InvalidFileError("فایل توسط اسکن امنیتی رد شد");
    }
    await this.objects.updateScanStatus(id, "AVAILABLE", true);
    return { id, originalName: safeOriginalName, size: file.size, scanStatus: "AVAILABLE" as const };
  }

  async rescan(id: string, requesterId: string, requesterRoles: readonly string[] = []) {
    const stored = await this.getStoredObject(id);
    // H-8: Enforce scoped access via AttachedFileAccessPolicy instead of role-only bypass
    const allowed =
      stored.uploadedById === requesterId ||
      (await this.access.canDownload(id, requesterId, [...requesterRoles]));
    if (!allowed) {
      throw new FileAccessDeniedError("دسترسی به بازاسکن این فایل مجاز نیست");
    }
    if (stored.scanStatus !== "QUARANTINED") return this.toUploadResult(stored);
    let scan: VirusScanResult = "UNAVAILABLE";
    try {
      scan = await this.scanner.scan(await this.storage.read(stored.objectKey, this.location(stored)));
    } catch {
      throw new FileScannerUnavailableError();
    }
    if (scan === "UNAVAILABLE") throw new FileScannerUnavailableError();
    const scanStatus: FileScanStatus = scan === "CLEAN" ? "AVAILABLE" : "REJECTED";
    await this.objects.updateScanStatus(id, scanStatus, true);
    if (scan === "INFECTED") await this.storage.remove(stored.objectKey, this.location(stored));
    return { id, originalName: stored.originalName, size: Number(stored.fileSizeBytes), scanStatus };
  }

  async assertReadyForUse(id: string, userId: string, purpose: FilePurpose = "document"): Promise<{ id: string; originalName: string }> {
    const stored = await this.getStoredObject(id);
    if (!acceptsMime(stored.mimeType, purpose)) throw new InvalidFileError("نوع فایل پیوست مجاز نیست");
    if (stored.uploadedById !== userId) throw new FileAccessDeniedError("فقط بارگذار فایل می‌تواند آن را به گزارش پیوست کند");
    if (stored.scanStatus !== "AVAILABLE" || !stored.isVirusScanned) {
      throw new FileNotReadyError("فایل تا پایان اسکن امنیتی قابل استفاده نیست");
    }
    return { id: stored.id, originalName: stored.originalName };
  }

  async isAvailable(id: string): Promise<boolean> {
    const stored = await this.objects.findById(id);
    return !!stored && stored.scanStatus === "AVAILABLE" && stored.isVirusScanned;
  }

  async getDownload(id: string, userId: string, roles: string[]) {
    const stored = await this.getStoredObject(id);
    if (stored.scanStatus !== "AVAILABLE" || !stored.isVirusScanned) {
      throw new FileAccessDeniedError("فایل هنوز تأیید امنیتی نشده است");
    }
    const allowed = stored.uploadedById === userId || await this.access.canDownload(id, userId, roles);
    if (!allowed) throw new FileAccessDeniedError("دسترسی به این فایل مجاز نیست");
    return { stream: await this.storage.open(stored.objectKey, this.location(stored)), name: stored.originalName, mimeType: stored.mimeType };
  }

  /**
   * Returns a scanned file after the owning feature has authorized its parent record.
   * DocumentsService calls this only after checking that the file belongs to the
   * current published library version; the generic file route keeps its case ACL.
   */
  async getReadyFileForLibrary(id: string) {
    const stored = await this.getStoredObject(id);
    if (stored.scanStatus !== "AVAILABLE" || !stored.isVirusScanned) {
      throw new FileAccessDeniedError("فایل هنوز تأیید امنیتی نشده است");
    }
    return {
      stream: await this.storage.open(stored.objectKey, this.location(stored)),
      name: stored.originalName,
      mimeType: stored.mimeType,
    };
  }

  /**
   * Returns an uploaded library file (including DRAFT/QUARANTINED versions)
   * for authorized library managers. Rejected/infected files remain blocked.
   */
  async getUploadedFileForLibraryManagement(id: string) {
    const stored = await this.getStoredObject(id);
    if (stored.scanStatus === "REJECTED") {
      throw new FileAccessDeniedError("این فایل در بررسی امنیتی رد شده و قابل دریافت نیست");
    }
    return {
      stream: await this.storage.open(stored.objectKey, this.location(stored)),
      name: stored.originalName,
      mimeType: stored.mimeType,
    };
  }

  private async getStoredObject(id: string): Promise<StoredObjectRecord> {
    const stored = await this.objects.findById(id);
    if (!stored) throw new StoredObjectNotFoundError(id);
    return {
      ...stored,
      originalName: normalizeUploadedFileName(stored.originalName),
    };
  }

  private toUploadResult(stored: StoredObjectRecord) {
    return { id: stored.id, originalName: stored.originalName, size: Number(stored.fileSizeBytes), scanStatus: stored.scanStatus };
  }

  private location(stored: StoredObjectRecord): FileStorageLocation {
    return { storageProvider: stored.storageProvider, bucket: stored.bucket };
  }
}
