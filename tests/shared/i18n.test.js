import { describe, expect, it } from "vitest";
import {
  BUNDLED_TRANSLATIONS,
  EN_KEYS,
  EN_STRINGS,
  createTranslator,
  interpolate,
  isValidTranslation,
  placeholdersOf,
} from "../../src/shared/index.js";

describe("translation data", () => {
  it("every key can be stored in the database (same shape rule as the translations table)", () => {
    for (const key of EN_KEYS) expect(key).toMatch(/^[A-Za-z0-9_.]{1,120}$/);
  });

  it("every English string is non-empty and at most 500 characters", () => {
    for (const [key, text] of Object.entries(EN_STRINGS)) {
      expect(text.length, key).toBeGreaterThan(0);
      expect(text.length, key).toBeLessThanOrEqual(500);
    }
  });

  for (const [code, bundle] of Object.entries(BUNDLED_TRANSLATIONS)) {
    it(`${code}: only translates keys that exist in English, with valid placeholders`, () => {
      for (const [key, value] of Object.entries(bundle)) {
        expect(isValidTranslation(key, value), `${code}:${key}`).toBe(true);
      }
    });

    it(`${code}: keeps every {{placeholder}} the English text has (nothing would print blank)`, () => {
      for (const [key, value] of Object.entries(bundle)) {
        expect([...placeholdersOf(value)].sort(), `${code}:${key}`).toEqual(
          [...placeholdersOf(EN_STRINGS[key])].sort(),
        );
      }
    });
  }
});

describe("interpolate", () => {
  it("fills placeholders as plain text", () => {
    expect(interpolate("Hi {{name}}!", { name: "Asha" })).toBe("Hi Asha!");
    expect(interpolate("{{a}} and {{ b }}", { a: 1, b: 2 })).toBe("1 and 2");
  });

  it("a missing value becomes empty instead of printing the placeholder or 'undefined'", () => {
    expect(interpolate("Hi {{name}}!", {})).toBe("Hi !");
    expect(interpolate("Hi {{name}}!")).toBe("Hi !");
  });

  it("does not look up inherited properties", () => {
    expect(interpolate("{{constructor}}|{{toString}}", {})).toBe("|");
  });

  it("does not interpret the inserted value as another template", () => {
    expect(interpolate("Hi {{name}}", { name: "{{secret}}" })).toBe("Hi {{secret}}");
  });
});

describe("isValidTranslation", () => {
  it("refuses unknown keys, empty or oversized text, and placeholders English does not have", () => {
    expect(isValidTranslation("common.save", "सहेजें")).toBe(true);
    expect(isValidTranslation("nope.key", "x")).toBe(false);
    expect(isValidTranslation("common.save", "")).toBe(false);
    expect(isValidTranslation("common.save", "x".repeat(501))).toBe(false);
    expect(isValidTranslation("common.save", "Save {{evil}}")).toBe(false);
    expect(isValidTranslation("auth.codeSentTo", "कोड {{email}}")).toBe(true);
    expect(isValidTranslation("auth.codeSentTo", "कोड {{email}} {{other}}")).toBe(false);
    expect(isValidTranslation("constructor", "x")).toBe(false); // not an own key
  });
});

describe("createTranslator", () => {
  it("looks in the bundles first, then English, then returns the key", () => {
    const t = createTranslator([{ "common.save": "सहेजें" }, { "common.cancel": "रद्द" }]);
    expect(t("common.save")).toBe("सहेजें");
    expect(t("common.cancel")).toBe("रद्द");
    expect(t("common.retry")).toBe("Try again"); // falls back to English
    expect(t("totally.unknown")).toBe("totally.unknown");
  });

  it("interpolates and has English as the default", () => {
    expect(createTranslator()("auth.codeSentTo", { email: "a@b.co" })).toBe(
      "We sent a code to a@b.co",
    );
  });

  it("an earlier bundle wins over a later one", () => {
    const t = createTranslator([{ "common.save": "A" }, { "common.save": "B" }]);
    expect(t("common.save")).toBe("A");
  });
});
