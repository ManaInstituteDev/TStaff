import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { MagazineController } from "./magazine.controller.js";
import { MagazineService } from "../application/magazine.service.js";
import { StageGuard } from "../../../platform/security/stage.guard.js";

function contextFor(
  handler: Function,
  headers: Record<string, string>,
): {
  context: ExecutionContext;
  request: {
    headers: Record<string, string>;
    user?: { id: string; role?: string; roles?: string[] };
  };
} {
  const request = { headers };
  return {
    request,
    context: {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => handler,
      getClass: () => MagazineController,
    } as unknown as ExecutionContext,
  };
}

function guardWithSession(user?: { id: string; stage: string; role?: string }) {
  const prisma = user
    ? {
        userSession: {
          findUnique: vi.fn(async () => ({
            expiresAt: new Date(Date.now() + 60_000),
            user: {
              id: user.id,
              stage: user.stage,
              isActive: true,
              userRoles: user.role ? [{ role: { name: user.role } }] : [],
            },
          })),
        },
      }
    : undefined;
  return new StageGuard(new Reflector(), prisma as any);
}

describe("MagazineController delete authorization & audit (D-04)", () => {
  beforeEach(() => vi.stubEnv("NODE_ENV", "test"));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("blocks unauthenticated requests from deleting an article", async () => {
    const guard = guardWithSession();
    const { context } = contextFor(MagazineController.prototype.remove, {});
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it.each([
    "APPRENTICE",
    "INTERN",
    "ACTIVIST",
    "SCIENTIFIC_SUPERVISOR",
    "PROVINCIAL_DIRECTOR",
    "SUPPORT_DIRECTOR",
  ])("blocks %s from deleting a magazine article via StageGuard", async (role) => {
    const guard = guardWithSession({ id: "user-1", stage: "INTERN", role });
    const { context } = contextFor(MagazineController.prototype.remove, {
      authorization: "Bearer session-token",
    });
    await expect(guard.canActivate(context)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it.each(["TRACKING_DIRECTOR", "SYSTEM_ADMIN", "EXECUTIVE_DIRECTOR"])(
    "allows %s to delete a magazine article and records an audit event",
    async (role) => {
      const guard = guardWithSession({ id: "manager-1", stage: "INTERN", role });
      const prisma = {
        magazineArticle: {
          findUnique: vi.fn(async () => ({
            id: "article-1",
            title: "مقاله نمونه",
            topic: "پژوهش",
            authorId: "author-1",
            status: "PUBLISHED",
            bannerFileId: "banner-1",
          })),
          delete: vi.fn(async () => ({ id: "article-1" })),
        },
      };
      const audit = { recordEvent: vi.fn(async () => undefined) };
      const service = new MagazineService(
        prisma as never,
        {} as never,
        undefined,
        audit as never,
      );
      const controller = new MagazineController(service);

      const { context, request } = contextFor(
        MagazineController.prototype.remove,
        {
          authorization: "Bearer session-token",
        },
      );
      await expect(guard.canActivate(context)).resolves.toBe(true);
      await expect(controller.remove("article-1", request)).resolves.toEqual({
        deleted: true,
        id: "article-1",
      });
      expect(prisma.magazineArticle.delete).toHaveBeenCalledWith({
        where: { id: "article-1" },
      });
      expect(audit.recordEvent).toHaveBeenCalledWith({
        aggregateType: "MagazineArticle",
        aggregateId: "article-1",
        actorId: "manager-1",
        action: "MAGAZINE_ARTICLE_DELETED",
        payload: {
          title: "مقاله نمونه",
          topic: "پژوهش",
          authorId: "author-1",
          status: "PUBLISHED",
          bannerFileId: "banner-1",
        },
      });
    },
  );

  it("enforces authorization and not-found checks inside MagazineService.remove", async () => {
    const prisma = {
      magazineArticle: {
        findUnique: vi.fn(async () => null),
        delete: vi.fn(),
      },
    };
    const service = new MagazineService(prisma as never, {} as never);

    await expect(
      service.remove("article-1", "user-1", ["SCIENTIFIC_SUPERVISOR"]),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.magazineArticle.findUnique).not.toHaveBeenCalled();

    await expect(
      service.remove("missing", "admin-1", ["SYSTEM_ADMIN"]),
    ).rejects.toThrow(NotFoundException);
    expect(prisma.magazineArticle.delete).not.toHaveBeenCalled();
  });
});
