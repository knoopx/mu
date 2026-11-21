import { describe, expect, test } from "bun:test";

import {
  ageLabel,
  bytesLabel,
  countLabel,
  dateOf,
  epochDateOf,
  epochIsoOf,
  freshnessLabel,
} from "./measures";

const DAY = Date.UTC(2026, 9, 30, 12, 4, 0);
const DAY_SECONDS = DAY / 1000;

describe("a date, from the unit the service answers in", () => {
  test("dateOf reads milliseconds, and an unparseable value says nothing", () => {
    expect(dateOf(DAY)).toBe("2026-10-30");
    expect(dateOf("2026-10-30T12:04:00.000Z")).toBe("2026-10-30");
    expect(dateOf("")).toBe("");
    expect(dateOf(undefined)).toBe("");
    expect(dateOf("not a date")).toBe("");
  });

  test("the epoch readers read seconds, so a seconds figure is not a 1970 date", () => {
    expect(epochDateOf(DAY_SECONDS)).toBe("2026-10-30");
    expect(epochIsoOf(DAY_SECONDS)).toBe("2026-10-30T12:04:00.000Z");

    expect(epochDateOf(DAY)).not.toBe("1970-01-01");
  });

  test("an epoch figure that is not a positive moment says nothing", () => {
    for (const given of [0, -1, Number.NaN, "", "later", null, undefined]) {
      expect(epochDateOf(given)).toBe("");
      expect(epochIsoOf(given)).toBe("");
    }

    expect(epochDateOf(String(DAY_SECONDS))).toBe("2026-10-30");
  });
});

describe("a measure said the way a person compares it", () => {
  test("bytes take the biggest unit that still says something", () => {
    expect(bytesLabel(0)).toBe("");
    expect(bytesLabel(512)).toBe("512 B");
    expect(bytesLabel(2 * 1024)).toBe("2.0 KB");
    expect(bytesLabel(7_615_616_512)).toBe("7.1 GB");
  });

  test("a count is rounded the way the crowd it names is read", () => {
    expect(countLabel(0)).toBe("0");
    expect(countLabel(377_412)).toBe("377k");
    expect(countLabel(1_500_000)).toBe("1.5M");
    expect(countLabel(12_000_000)).toBe("12M");
    expect(countLabel(-1)).toBe("");
  });

  test("an age runs on the scale its own thing lives on", () => {
    const now = Date.UTC(2026, 9, 30, 12, 0, 0);
    expect(freshnessLabel(new Date(now - 10_000).toISOString(), now)).toBe(
      "just now",
    );
    expect(freshnessLabel(new Date(now - 9 * 60_000).toISOString(), now)).toBe(
      "9m ago",
    );
    expect(
      freshnessLabel(new Date(now - 3 * 3_600_000).toISOString(), now),
    ).toBe("3h ago");
    expect(
      freshnessLabel(new Date(now - 4 * 86_400_000).toISOString(), now),
    ).toBe("4d ago");
    expect(freshnessLabel("nope", now)).toBe("");
  });

  test("a touch-date runs days, months, years", () => {
    const now = Date.UTC(2026, 9, 30, 12, 0, 0);
    expect(ageLabel(new Date(now - 3 * 86_400_000).toISOString(), now)).toBe(
      "3d ago",
    );
    expect(ageLabel(new Date(now - 90 * 86_400_000).toISOString(), now)).toBe(
      "3mo ago",
    );
    expect(ageLabel(new Date(now - 800 * 86_400_000).toISOString(), now)).toBe(
      "2.2y ago",
    );
  });
});
