import type { Response } from "express";
import type { Readable } from "node:stream";

export function sendPrivateFile(response: Response, file: { stream: Readable; name: string; mimeType: string }) {
  response.setHeader("Cache-Control", "private, no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Content-Type", file.mimeType);
  response.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`);
  file.stream.on("error", () => {
    if (!response.headersSent) response.status(404).end();
    else response.destroy();
  });
  file.stream.pipe(response);
}
