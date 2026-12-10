import type { Request, Response } from "express";
import { createApp } from "./create-app.js";

async function initialize() {
  const app = await createApp();
  await app.init();
  return app.getHttpAdapter().getInstance() as (req: Request, res: Response) => void;
}

let handler: ReturnType<typeof initialize> | undefined;

export async function handleRequest(req: Request, res: Response) {
  handler ??= initialize().catch((error: unknown) => {
    handler = undefined;
    throw error;
  });
  const serve = await handler;
  serve(req, res);
}
