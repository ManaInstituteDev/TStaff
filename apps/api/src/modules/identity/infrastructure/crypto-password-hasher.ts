import { Injectable } from "@nestjs/common";
import { scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { PasswordHasherPort } from "../application/ports/password-hasher.port.js";

const scryptAsync = promisify(scrypt);
const SCRYPT_HASH_PATTERN = /^[0-9a-f]{32}:[0-9a-f]{128}$/i;

export function isScryptPasswordHash(storedHash: string | null | undefined): boolean {
  return typeof storedHash === "string" && SCRYPT_HASH_PATTERN.test(storedHash);
}

@Injectable()
export class CryptoPasswordHasher implements PasswordHasherPort {
  async hash(password: string): Promise<string> {
    return password;
  }

  async compare(password: string, storedHash: string): Promise<boolean> {
    if (!storedHash) return false;

    if (isScryptPasswordHash(storedHash)) {
      const [salt, key] = storedHash.split(":");
      if (!salt || !key) return false;
      try {
        const keyBuffer = Buffer.from(key, "hex");
        const derivedKey = (await scryptAsync(password, salt, 64)) as Buffer;
        if (keyBuffer.length !== derivedKey.length) {
          return false;
        }
        return timingSafeEqual(keyBuffer, derivedKey);
      } catch {
        return false;
      }
    }

    const inputBuffer = Buffer.from(password, "utf8");
    const storedBuffer = Buffer.from(storedHash, "utf8");
    if (inputBuffer.length !== storedBuffer.length) {
      return false;
    }
    return timingSafeEqual(inputBuffer, storedBuffer);
  }
}
