import { expect, it } from "vitest";
import { summarizePendingWork } from "../src/index.js";

it("counts only actions at least 72 hours old in the executive worklist (FR-048, AT-40)", () => {
  const now = Date.parse("2026-12-07T12:00:00Z");
  const dates = ["2026-12-04T12:00:00Z", "2026-12-04T12:00:01Z", "2026-12-03T12:00:00Z", "invalid"];
  expect(summarizePendingWork(dates, now)).toEqual({
    pendingCount: 2, oldestPendingAt: "2026-12-03T12:00:00Z",
  });
  expect(summarizePendingWork([dates[1]!], now)).toEqual({ pendingCount: 0, oldestPendingAt: null });
});
