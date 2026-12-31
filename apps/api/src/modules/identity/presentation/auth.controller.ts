import { Controller, Post, Get, Patch, Body, HttpCode, HttpException, HttpStatus, Inject, Optional, Req, Res, UseGuards } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse } from "@nestjs/swagger";
import { randomBytes } from "node:crypto";
import type { Request, Response } from "express";
import { AccountProfileDetailsSchema, ChangePasswordDtoSchema, LoginDtoSchema, ProfileAvatarDtoSchema } from "@tstaff/contracts";
import { IdentityService } from "../application/identity.service.js";
import { LoginRateLimiter } from "../infrastructure/login-rate-limiter.js";
import { StageGuard } from "../../../platform/security/stage.guard.js";

@ApiTags("Auth (احراز هویت و ورود)")
@Controller("auth")
export class AuthController {
  constructor(
    @Inject(IdentityService)
    private readonly identityService: IdentityService,
    @Optional()
    @Inject(LoginRateLimiter)
    private readonly loginRateLimiter?: LoginRateLimiter,
  ) {}

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "ورود به سامانه با شماره همراه و گذرواژه (فاز ۱ - OTP موکول به فاز بعد)",
  })
  @ApiResponse({ status: 200, description: "ورود موفق و صدور توکن نشست" })
  async login(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const validated = LoginDtoSchema.parse(body);
    const clientIp = request.ip || request.socket?.remoteAddress || "unknown";
    if (this.loginRateLimiter) {
      const check = this.loginRateLimiter.check(clientIp, validated.phoneNumber);
      if (!check.allowed) {
        response.setHeader("Retry-After", String(check.retryAfterSeconds));
        throw new HttpException(
          {
            code: "TOO_MANY_REQUESTS",
            message: "تعداد تلاش‌های ورود بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.",
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      this.loginRateLimiter.recordAttempt(clientIp);
    }
    let result: Awaited<ReturnType<IdentityService["login"]>>;
    try {
      result = await this.identityService.login(validated);
    } catch (error) {
      this.loginRateLimiter?.recordFailure(validated.phoneNumber);
      throw error;
    }
    this.loginRateLimiter?.resetPhone(validated.phoneNumber);
    const { user, token } = result;
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    const common = `Path=/; HttpOnly; SameSite=Lax; Max-Age=28800${secure}`;
    const csrf = randomBytes(24).toString("base64url");
    response.setHeader("Set-Cookie", [
      `tstaff_session=${encodeURIComponent(token)}; ${common}`,
      `tstaff_csrf=${encodeURIComponent(csrf)}; Path=/; SameSite=Lax; Max-Age=28800${secure}`,
    ]);
    return {
      user: { ...user.toJSON(), avatarUrl: user.avatarUrl },
    };
  }

  @Get("session")
  @UseGuards(StageGuard)
  async session(@Req() request: Request & { user?: { id: string } }) {
    const user = await this.identityService.getById(request.user!.id);
    const account = await this.identityService.ensureUserCode(user);
    return { user: { ...account.toJSON(), avatarUrl: account.avatarUrl } };
  }

  @Get("profile")
  @UseGuards(StageGuard)
  profile(@Req() request: Request & { user?: { id: string } }) {
    return this.identityService.getAccountProfile(request.user!.id);
  }

  @Patch("profile")
  @UseGuards(StageGuard)
  updateProfile(@Req() request: Request & { user?: { id: string } }, @Body() body: unknown) {
    return this.identityService.updateAccountProfile(request.user!.id, AccountProfileDetailsSchema.parse(body));
  }

  @Post("change-password")
  @UseGuards(StageGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "تغییر رمز عبور کاربر و ذخیره هش جدید" })
  async changePassword(
    @Req() request: Request & { user?: { id: string } },
    @Body() body: unknown,
  ) {
    const validated = ChangePasswordDtoSchema.parse(body);
    const updated = await this.identityService.changePassword(request.user!.id, validated);
    return {
      user: { ...updated.toJSON(), avatarUrl: updated.avatarUrl },
    };
  }

  @Post("avatar")
  @UseGuards(StageGuard)
  @HttpCode(HttpStatus.OK)
  async updateAvatar(
    @Req() request: Request & { user?: { id: string } },
    @Body() body: unknown,
  ) {
    const { avatarUrl } = ProfileAvatarDtoSchema.parse(body);
    await this.identityService.updateAvatar(request.user!.id, avatarUrl);
    return { avatarUrl };
  }

  @Post("logout")
  @UseGuards(StageGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const cookie = request.headers.cookie ?? "";
    const token = cookie.match(/(?:^|;\s*)tstaff_session=([^;]+)/)?.[1];
    if (token) {
      let decoded = token;
      try {
        decoded = decodeURIComponent(token);
      } catch {
        // Ignore malformed cookie encoding
      }
      await this.identityService.revokeSession(decoded);
    }
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    response.setHeader("Set-Cookie", [
      `tstaff_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`,
      `tstaff_csrf=; Path=/; SameSite=Lax; Max-Age=0${secure}`,
    ]);
  }
}
