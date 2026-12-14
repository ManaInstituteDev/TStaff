import { describe, expect, it } from "vitest";
import { normalizeUploadedFileName } from "./file-name.js";

describe("normalizeUploadedFileName", () => {
  it("repairs Persian UTF-8 filenames decoded as latin1 by multer", () => {
    const persian = "مبانی تسخیر نهادهای تنظیم‌گر، تأملی درباره مرز میان نفوذ اقتصادی، استقلال نهادی و منفعت عمومی.docx";
    const mojibake = Buffer.from(persian, "utf8").toString("latin1");
    expect(mojibake).not.toBe(persian);
    expect(normalizeUploadedFileName(mojibake)).toBe(persian);
  });

  it("preserves already valid UTF-8 Persian and ASCII filenames", () => {
    const persian = "شیوه‌نامه پژوهش.pdf";
    expect(normalizeUploadedFileName(persian)).toBe(persian);
    expect(normalizeUploadedFileName("report-2026.docx")).toBe("report-2026.docx");
  });

  it("preserves genuine non-UTF8 latin1 characters without corruption", () => {
    expect(normalizeUploadedFileName("café.pdf")).toBe("café.pdf");
  });
});
