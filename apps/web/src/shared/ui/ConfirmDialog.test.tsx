import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog, isManagerRole } from "./ConfirmDialog.js";

describe("ConfirmDialog", () => {
  it("renders a native modal dialog with accessible labels and Persian actions", () => {
    const markup = renderToStaticMarkup(
      <ConfirmDialog
        open={false}
        title="تأیید رد متقاضی"
        message="آیا از رد این پرونده مطمئن هستید؟"
        confirmLabel="تایید"
        cancelLabel="لغو"
        onResolve={vi.fn()}
      />,
    );

    expect(markup).toContain("<dialog");
    expect(markup).toContain('closedby="any"');
    expect(markup).toContain("aria-labelledby=");
    expect(markup).toContain("aria-describedby=");
    expect(markup).not.toContain('role="dialog"');
    expect(markup).not.toContain("aria-modal=");
    expect(markup).toContain('method="dialog"');
    expect(markup).toContain('value="confirm"');
    expect(markup).toContain('value="cancel"');
    expect(markup).toContain("تأیید رد متقاضی");
    expect(markup).toContain("آیا از رد این پرونده مطمئن هستید؟");
    expect(markup).toContain(">تایید<");
    expect(markup).toContain(">لغو<");
  });

  it("identifies all manager roles and excludes non-manager roles", () => {
    expect(isManagerRole("SCIENTIFIC_SUPERVISOR")).toBe(true);
    expect(isManagerRole("PROVINCIAL_DIRECTOR")).toBe(true);
    expect(isManagerRole("TRACKING_DIRECTOR")).toBe(true);
    expect(isManagerRole("EXECUTIVE_DIRECTOR")).toBe(true);
    expect(isManagerRole("SUPPORT_DIRECTOR")).toBe(true);
    expect(isManagerRole("SYSTEM_ADMIN")).toBe(true);

    expect(isManagerRole("APPRENTICE")).toBe(false);
    expect(isManagerRole("INTERN")).toBe(false);
    expect(isManagerRole("ACTIVIST")).toBe(false);
    expect(isManagerRole(null)).toBe(false);
    expect(isManagerRole(undefined)).toBe(false);
  });
});
