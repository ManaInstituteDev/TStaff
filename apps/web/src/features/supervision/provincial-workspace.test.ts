import { describe, expect, it } from "vitest";
import { activeProvincialCities } from "./provincial-workspace.js";

describe("Active provincial cities (FR-026, AT-09, AT-15)", () => {
  it("counts unique cities with a scoped user and excludes pending, blank and cross-province records", () => {
    const row = { provinceId: "province", accountStage: "APPRENTICE" as const, city: " اراك " };
    const people: Parameters<typeof activeProvincialCities>[0] = [row, { ...row, accountStage: "INTERN", city: "اراک" },
      { ...row, accountStage: null, city: "محلات" },
      { ...row, city: "تهران", provinceId: "referred-province" },
      { ...row, city: " " }];
    expect(activeProvincialCities(people, ["province"])).toEqual(["اراک"]);
  });
});
