import { describe, expect, it, vi } from "vitest";
import { OrganizationService } from "./organization.service.js";

describe("OrganizationService provincial manager assignments (FR-024, AT-10)", () => {
  it("changes the current provincial manager and records the actor for audit", async () => {
    const repository = {
      assignProvincialManager: vi.fn().mockResolvedValue(undefined),
    };
    const audit = { recordEvent: vi.fn().mockResolvedValue(undefined) };
    const service = new OrganizationService(repository as never, audit as never);

    await service.assignProvincialManager("trainee-1", "director-2", "tracking-1");

    expect(repository.assignProvincialManager).toHaveBeenCalledWith(
      "trainee-1",
      "director-2",
      "tracking-1",
    );
    expect(audit.recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        aggregateType: "User",
        aggregateId: "trainee-1",
        actorId: "tracking-1",
        action: "PROVINCIAL_MANAGER_REASSIGNED",
        payload: { managerId: "director-2" },
      }),
    );
  });
});
