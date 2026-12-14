export function normalizeUploadedFileName(raw: string): string {
  if (!raw) return raw;
  let hasHighByte = false;
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code > 0xff) {
      return raw;
    }
    if (code >= 0x80) {
      hasHighByte = true;
    }
  }
  if (!hasHighByte) return raw;
  const decoded = Buffer.from(raw, "latin1").toString("utf8");
  if (decoded.includes("\uFFFD")) return raw;
  if (Buffer.from(decoded, "utf8").toString("latin1") !== raw) return raw;
  return decoded;
}
