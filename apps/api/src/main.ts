import { Logger } from "@nestjs/common";
import { createApp } from "./create-app.js";

async function bootstrap() {
  const logger = new Logger("Bootstrap");
  const app = await createApp();
  const port = process.env.PORT || 4000;
  await app.listen(port);
  logger.log(`TStaff Core API running on http://localhost:${port}/api/v1`);
  logger.log(`OpenAPI (Swagger) Docs available on http://localhost:${port}/api/docs`);
}

bootstrap();
