import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { ManagerRoleSchema } from "@tstaff/contracts";
import { describe, expect, it, vi } from "vitest";
import type { IdentityService } from "../application/identity.service.js";
import { UsersController } from "./users.controller.js";

const manager = {
  fullName: "آزمون مدیر",
  phoneNumber: "09120000000",
  password: "example-password",
};

function setup(overrides: Record<string, unknown> = {}) {
  const createManager = vi.fn().mockResolvedValue({ toJSON: () => ({ id: "manager" }) });
  const updateManager = vi.fn().mockResolvedValue({ toJSON: () => ({ id: "manager" }) });
  const suspendUser = vi.fn().mockResolvedValue({ toJSON: () => ({ id: "target", isActive: false }) });
  const reactivateUser = vi.fn().mockResolvedValue({ toJSON: () => ({ id: "target", isActive: true }) });
  const controller = new UsersController({
    createManager,
    updateManager,
    suspendUser,
    reactivateUser,
    ...overrides,
  } as unknown as IdentityService);
  return { controller, createManager, updateManager, suspendUser, reactivateUser };
}

describe("Manager creation (D-11)", () => {
  it("denies support manager creation to a tracking manager", async () => {
    const { controller, createManager } = setup();
    await expect(controller.createManager(
      { ...manager, role: "SUPPORT_DIRECTOR" },
      { user: { id: "tracking", roles: ["TRACKING_DIRECTOR"] } },
    )).rejects.toBeInstanceOf(ForbiddenException);
    expect(createManager).not.toHaveBeenCalled();
  });

  it.each(ManagerRoleSchema.options)("lets a system admin create %s", async (role) => {
    const { controller, createManager } = setup();
    await expect(controller.createManager(
      { ...manager, role },
      { user: { id: "admin", roles: ["SYSTEM_ADMIN"] } },
    )).resolves.toEqual({ id: "manager" });
    expect(createManager).toHaveBeenCalledWith({ ...manager, role }, "admin");
  });
});

describe("UsersController security checks (H-2, H-4, H-5)", () => {
  it("restricts PROVINCIAL_DIRECTOR GET /users/:id to their provincial scope (H-2)", async () => {
    const isUserInProvincialScope = vi.fn().mockResolvedValue(false);
    const getById = vi.fn().mockResolvedValue({ toJSON: () => ({ id: "other" }) });
    const { controller } = setup({ isUserInProvincialScope, getById });

    await expect(
      controller.getUser("other", { user: { id: "prov-1", roles: ["PROVINCIAL_DIRECTOR"] } }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(isUserInProvincialScope).toHaveBeenCalledWith("other", "prov-1");
    expect(getById).not.toHaveBeenCalled();

    isUserInProvincialScope.mockResolvedValueOnce(true);
    await expect(
      controller.getUser("other", { user: { id: "prov-1", roles: ["PROVINCIAL_DIRECTOR"] } }),
    ).resolves.toEqual({ id: "other" });
  });

  it("passes caller identity and roles to study exam archive (H-4)", async () => {
    const getStudyExamArchive = vi.fn().mockResolvedValue([]);
    const { controller } = setup({ getStudyExamArchive });
    await controller.getStudyExamArchive({
      user: { id: "sup-1", roles: ["SCIENTIFIC_SUPERVISOR"] },
    });
    expect(getStudyExamArchive).toHaveBeenCalledWith("sup-1", ["SCIENTIFIC_SUPERVISOR"]);
  });

  it("blocks updateManager on non-manager accounts (H-5)", async () => {
    const getById = vi.fn().mockResolvedValue({
      role: "APPRENTICE",
      toJSON: () => ({ id: "app-1", roles: ["APPRENTICE"] }),
    });
    const { controller, updateManager } = setup({ getById });
    await expect(
      controller.updateManager(
        "app-1",
        { fullName: "تست", phoneNumber: "09120000099", role: "PROVINCIAL_DIRECTOR" },
        { user: { id: "track-1", roles: ["TRACKING_DIRECTOR"] } },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(updateManager).not.toHaveBeenCalled();
  });

  it("blocks SUPPORT_DIRECTOR from suspending SYSTEM_ADMIN or TRACKING_DIRECTOR (H-5)", async () => {
    const getById = vi.fn().mockResolvedValue({
      role: "SYSTEM_ADMIN",
      toJSON: () => ({ id: "admin-1", roles: ["SYSTEM_ADMIN"] }),
    });
    const { controller, suspendUser } = setup({ getById });
    await expect(
      controller.suspendUser(
        "admin-1",
        { user: { id: "sup-dir", roles: ["SUPPORT_DIRECTOR"] } },
        { reason: "تست غیرمجاز" },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(suspendUser).not.toHaveBeenCalled();
  });

  it("blocks self-suspension (H-5)", async () => {
    const { controller, suspendUser } = setup();
    await expect(
      controller.suspendUser(
        "admin-1",
        { user: { id: "admin-1", roles: ["SYSTEM_ADMIN"] } },
        { reason: "خودتعلیقی" },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(suspendUser).not.toHaveBeenCalled();
  });
});
