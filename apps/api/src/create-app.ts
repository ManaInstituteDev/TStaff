import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module.js";
import { ProblemDetailsFilter } from "./platform/errors/problem-details.filter.js";

export async function createApp() {
  const app = await NestFactory.create(AppModule, { abortOnError: false });
  app.useGlobalFilters(new ProblemDetailsFilter());
  app.setGlobalPrefix("api/v1");
  app.enableCors({
    origin: [
      process.env.CORS_ORIGIN || "http://localhost:3100",
      "http://localhost:3000",
      "http://localhost:3100",
      "http://127.0.0.1:3100",
      "http://127.0.0.1:3000",
    ],
    credentials: true,
    exposedHeaders: ["Content-Disposition"],
  });

  const config = new DocumentBuilder()
    .setTitle("TStaff Core API")
    .setDescription("مستندات رابط برنامه‌نویسی سامانه مدیریت شبکه پژوهشگران و فرایندهای پژوهشی")
    .setVersion("0.1.0")
    .addBearerAuth()
    .build();
  SwaggerModule.setup("api/docs", app, SwaggerModule.createDocument(app, config));
  return app;
}
