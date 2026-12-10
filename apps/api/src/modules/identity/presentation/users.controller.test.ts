import { ForbiddenException } from "@nestjs/common";
import { ManagerRoleSchema } from "@tstaff/contracts";
import { describe, expect, it, vi } from "vitest";
import type { IdentityService } from "../application/identity.service.js";
import { UsersController } from "./users.controller.js";

const manager = {
  fullName: "آزمون مدیر",
  phoneNumber: "09120000000",
  password: "example-password",
};

function setup() {
  const createManager = vi.fn().mockResolvedValue({ toJSON: () => ({ id: "manager" }) });
  const controller = new UsersController({ createManager } as unknown as IdentityService);
  return { controller, createManager };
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
