import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AllocationQueueRows } from "./ApplicantAllocationQueue.js";

describe("responsive allocation queue (FR-001, FR-002, FR-063 / AT-01)", () => {
  it("renders a closed phone disclosure and preserves the desktop table", () => {
    const markup = renderToStaticMarkup(
      <AllocationQueueRows
        items={[{ id: "applicant", fullName: "متقاضی نمونه", createdAt: "2026-01-01", waitingDays: 2 }]}
        supervisors={[]}
        selected={{}}
        busyId={null}
        onSelect={vi.fn()}
        onAllocate={vi.fn()}
      />,
    );

    expect(markup).toContain("<table");
    expect(markup).toMatch(/<details class="[^"]+"><summary/);
    expect(markup).toContain("در انتظار انتساب");
    expect(markup).toContain('id="allocate-applicant"');
    expect(markup).toContain('id="allocate-mobile-applicant"');
    expect(markup.match(/disabled=""/g)).toHaveLength(2);
  });

  it("reflects the same selected supervisor in both layouts", () => {
    const markup = renderToStaticMarkup(
      <AllocationQueueRows
        items={[{ id: "applicant", fullName: "متقاضی نمونه", createdAt: "2026-01-01", waitingDays: 2 }]}
        supervisors={[{ id: "manager", fullName: "مدیر نمونه", phoneNumber: "", isActive: true }]}
        selected={{ applicant: "manager" }}
        busyId={null}
        onSelect={vi.fn()}
        onAllocate={vi.fn()}
      />,
    );

    expect(markup.match(/<option value="manager" selected="">/g)).toHaveLength(2);
    expect(markup).not.toContain('disabled=""');
  });
});
