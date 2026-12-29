type FileType = {
  mime: string;
  aliases?: readonly string[];
  matches: (buffer: Buffer) => boolean;
};

const has = (buffer: Buffer, signature: string | number[], offset = 0) => {
  const bytes = typeof signature === "string" ? Buffer.from(signature) : Buffer.from(signature);
  return buffer.subarray(offset, offset + bytes.length).equals(bytes);
};

const documents = new Map<string, FileType>([
  [".pdf", { mime: "application/pdf", matches: (b) => has(b, "%PDF-") }],
  [".docx", { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", matches: (b) => has(b, [0x50, 0x4b, 0x03, 0x04]) }],
]);

const images = new Map<string, FileType>([
  [".png", { mime: "image/png", matches: (b) => has(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) }],
  [".jpg", { mime: "image/jpeg", matches: (b) => has(b, [0xff, 0xd8, 0xff]) }],
  [".jpeg", { mime: "image/jpeg", matches: (b) => has(b, [0xff, 0xd8, 0xff]) }],
  [".webp", { mime: "image/webp", matches: (b) => has(b, "RIFF") && has(b, "WEBP", 8) }],
]);

const audio = new Map<string, FileType>([
  [".mp3", { mime: "audio/mpeg", matches: (b) => has(b, "ID3") || (b.length >= 4 && b[0] === 0xff && (b[1]! & 0xe6) === 0xe2 && (b[2]! & 0xf0) !== 0xf0 && (b[2]! & 0x0c) !== 0x0c) }],
  [".m4a", { mime: "audio/mp4", aliases: ["audio/x-m4a", "audio/m4a"], matches: (b) => has(b, "ftypM4A ", 4) }],
  [".wav", { mime: "audio/wav", aliases: ["audio/x-wav", "audio/wave"], matches: (b) => has(b, "RIFF") && has(b, "WAVE", 8) }],
  [".ogg", { mime: "audio/ogg", aliases: ["application/ogg"], matches: (b) => has(b, "OggS") && (has(b, "OpusHead", 28) || has(b, [1, 118, 111, 114, 98, 105, 115], 28)) }],
]);

export type FilePurpose = "document" | "message" | "visual_report";

export function fileType(extension: string, purpose: FilePurpose) {
  if (documents.has(extension)) return documents.get(extension);
  if (purpose === "visual_report") return images.get(extension);
  if (purpose === "message") return images.get(extension) ?? audio.get(extension);
  return undefined;
}

export function acceptsMime(mime: string, purpose: FilePurpose) {
  return [
    ...documents.values(),
    ...(purpose === "visual_report" ? images.values() : []),
    ...(purpose === "message" ? [...images.values(), ...audio.values()] : []),
  ].some((type) => type.mime === mime);
}
