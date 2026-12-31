import { sendPrivateFile } from "../../../platform/http/private-file-response.js";
import {
  BadRequestException, Controller, Get, Inject, Param, Post, Req, Res, UploadedFile, UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { FilesService } from "../application/files.service.js";
import { StageGuard } from "../../../platform/security/stage.guard.js";

const maxFileSize = Number(process.env.FILE_MAX_BYTES) || 25 * 1024 * 1024;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseFileId(id: string): string {
  if (!UUID_PATTERN.test(id)) throw new BadRequestException("شناسه فایل نامعتبر است");
  return id;
}

@ApiTags("Files")
@Controller("files")
@UseGuards(StageGuard)
export class FilesController {
  constructor(@Inject(FilesService) private readonly files: FilesService) {}

  @Post()
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: maxFileSize, files: 1 } }))
  async upload(@UploadedFile() file: { originalname: string; mimetype: string; size: number; buffer: Buffer }, @Req() request: any) {
    return this.files.upload(file, request.user.id);
  }

  @Post("visual-report")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: maxFileSize, files: 1 } }))
  async uploadVisualReport(@UploadedFile() file: { originalname: string; mimetype: string; size: number; buffer: Buffer }, @Req() request: any) {
    return this.files.upload(file, request.user.id, "visual_report");
  }

  @Post(":id/rescan")
  async rescan(@Param("id") id: string, @Req() request: any) {
    const fileId = parseFileId(id);
    const roles: string[] = request.user.roles ?? (request.user.role ? [request.user.role] : []);
    return this.files.rescan(fileId, request.user.id, roles);
  }

  @Get(":id/download")
  async download(@Param("id") id: string, @Req() request: any, @Res() response: Response) {
    const fileId = parseFileId(id);
    const roles: string[] = request.user.roles ?? (request.user.role ? [request.user.role] : []);
    const file = await this.files.getDownload(fileId, request.user.id, roles);
    sendPrivateFile(response, file);
  }
}
