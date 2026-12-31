import { Injectable } from "@nestjs/common";
import { Socket } from "node:net";
import type { VirusScanResult, VirusScannerPort } from "../application/ports/files.ports.js";

const EICAR_SIGNATURE = Buffer.from(
  "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*",
  "ascii",
);

const MAX_RESPONSE_BYTES = 4096;
const CLEAN_PATTERN = /^stream:\s*OK\0?$/i;
const INFECTED_PATTERN = /^stream:\s*.+\s+FOUND\0?$/i;

@Injectable()
export class ClamAvVirusScanner implements VirusScannerPort {
  scan(contents: Buffer): Promise<VirusScanResult> {
    const host = process.env.CLAMAV_HOST?.trim();
    if (!host) {
      // H-7: Fail closed in production when ClamAV is not configured
      if (process.env.NODE_ENV === "production") {
        return Promise.resolve("UNAVAILABLE");
      }
      return Promise.resolve(contents.includes(EICAR_SIGNATURE) ? "INFECTED" : "CLEAN");
    }

    const port = Number(process.env.CLAMAV_PORT ?? 3310);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return Promise.resolve("UNAVAILABLE");
    }
    return new Promise((resolveResult) => {
      const socket = new Socket();
      let response = "";
      let settled = false;
      const finish = (result: VirusScanResult) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        resolveResult(result);
      };
      const parseResponse = (raw: string): VirusScanResult | null => {
        const normalized = raw.replace(/\0/g, "").trim();
        if (!normalized) return null;
        if (INFECTED_PATTERN.test(normalized)) return "INFECTED";
        if (CLEAN_PATTERN.test(normalized)) return "CLEAN";
        return null;
      };
      socket.setTimeout(15000, () => finish("UNAVAILABLE"));
      socket.on("error", () => finish("UNAVAILABLE"));
      socket.on("data", (chunk) => {
        if (response.length + chunk.length > MAX_RESPONSE_BYTES) {
          finish("UNAVAILABLE");
          return;
        }
        response += chunk.toString("utf8");
        const parsed = parseResponse(response);
        if (parsed) finish(parsed);
      });
      socket.on("end", () => finish(parseResponse(response) ?? "UNAVAILABLE"));
      socket.connect(port, host, () => {
        socket.write(Buffer.concat([Buffer.from("zINSTREAM"), Buffer.from([0])]));
        for (let offset = 0; offset < contents.length; offset += 64 * 1024) {
          const chunk = contents.subarray(offset, Math.min(offset + 64 * 1024, contents.length));
          const length = Buffer.alloc(4);
          length.writeUInt32BE(chunk.length);
          socket.write(length);
          socket.write(chunk);
        }
        socket.write(Buffer.alloc(4));
      });
    });
  }
}
