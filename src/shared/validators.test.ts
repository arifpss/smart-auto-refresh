import { describe, expect, it } from "vitest";
import { defaultDefaults, defaultStorageRoot } from "./constants";
import { migrateStorageRoot, sanitizeRefreshDefaults, validateImportStorageRoot, validateIntervalSeconds } from "./validators";

describe("validateIntervalSeconds", () => {
  it("rejects non-numbers", () => {
    const res = validateIntervalSeconds(Number.NaN);
    expect(res.ok).toBe(false);
  });

  it("enforces minimum", () => {
    expect(validateIntervalSeconds(4).ok).toBe(false);
    expect(validateIntervalSeconds(5)).toEqual({ ok: true, value: 5 });
  });
});

describe("sanitizeRefreshDefaults", () => {
  it("clamps interval and normalizes jitter", () => {
    const fallback = defaultDefaults();
    const sanitized = sanitizeRefreshDefaults(
      {
        intervalSeconds: 1,
        advanced: { jitter: { enabled: true, minSeconds: 1, maxSeconds: 2 } },
      },
      fallback,
    );

    expect(sanitized.intervalSeconds).toBeGreaterThanOrEqual(5);
    expect(sanitized.advanced?.jitter?.enabled).toBe(true);
    expect(sanitized.advanced?.jitter?.minSeconds).toBeGreaterThanOrEqual(5);
    expect(sanitized.advanced?.jitter?.maxSeconds).toBeGreaterThanOrEqual(
      sanitized.advanced?.jitter?.minSeconds ?? 5,
    );
  });
});

describe("storage migration + import validation", () => {
  it("migrates missing values to defaults", () => {
    const migrated = migrateStorageRoot({ schemaVersion: 1, globals: { advancedMode: true } });
    expect(migrated.schemaVersion).toBe(1);
    expect(migrated.globals.advancedMode).toBe(true);
    expect(migrated.defaults.intervalSeconds).toBeGreaterThanOrEqual(5);
  });

  it("rejects imports from newer schema versions", () => {
    const base = defaultStorageRoot();
    const res = validateImportStorageRoot({ ...base, schemaVersion: 999 });
    expect(res.ok).toBe(false);
  });
});
