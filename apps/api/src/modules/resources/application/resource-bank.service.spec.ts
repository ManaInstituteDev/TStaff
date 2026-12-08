import { describe, expect, it, vi } from "vitest";
import { ResourceBankService } from "./resource-bank.service.js";

describe("Resource bank report authorization (FR-014, FR-043, AT-18, AT-30)", () => {
  it("checks current access to the parent case and keeps attachment IDs out of bank metadata", async () => {
    const item = { id: "resource-1", researchCaseId: "case-1", reportFileId: "file-1" };
    const repository = { find: vi.fn(async () => item) };
    const research = { canUserAccessCase: vi.fn(async () => false) };
    const files = {
      isAvailable: vi.fn(async () => true),
      getReadyFileForLibrary: vi.fn(async () => ({ name: "report.pdf" })),
    };
    const service = new ResourceBankService(
      repository as never, { provinceIds: async () => ["province-1"] } as never, {} as never,
      research as never, files as never,
    );
    const actor = { id: "manager-1", roles: ["PROVINCIAL_DIRECTOR"] };

    await expect(service.get(item.id, actor)).resolves.toEqual({ id: item.id, canDownloadReport: false });
    await expect(service.getReport(item.id, actor)).rejects.toMatchObject({ status: 404 });
    expect(files.getReadyFileForLibrary).not.toHaveBeenCalled();

    research.canUserAccessCase.mockResolvedValue(true);
    await expect(service.get(item.id, actor)).resolves.toEqual({ id: item.id, canDownloadReport: true });
    await expect(service.getReport(item.id, actor)).resolves.toEqual({ name: "report.pdf" });
    expect(research.canUserAccessCase).toHaveBeenCalledWith(item.researchCaseId, actor.id, actor.roles);

    research.canUserAccessCase.mockResolvedValue(false);
    await expect(service.getReport(item.id, actor)).rejects.toMatchObject({ status: 404 });
    expect(files.getReadyFileForLibrary).toHaveBeenCalledTimes(1);
  });
});
