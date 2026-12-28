import { describe, expect, it } from "vitest";
import { clock12, localMoment, nextOpening, validHours } from "../../src/shared/hours.js";

const at = (iso) => new Date(`${iso}+05:30`);
const daily = Array(7).fill(["09:00", "22:30"]);

describe("opening hours", () => {
  it("accepts seven days of nothing or two times, and nothing else", () => {
    expect(validHours(daily)).toBe(true);
    expect(validHours(Array(7).fill(null))).toBe(true);
    for (const bad of [
      null,
      {},
      [],
      daily.slice(1),
      [["9:00", "22:00"], ...daily.slice(1)],
      [["09:00", "24:00"], ...daily.slice(1)],
      [["09:00"], ...daily.slice(1)],
    ])
      expect(validHours(bad)).toBe(false);
  });

  it("reads the clock in India, whatever the phone is set to", () => {
    expect(localMoment(new Date("2026-12-20T19:00:00Z"))).toEqual({ day: 1, time: "00:30" });
  });

  it("finds the next opening: later today, tomorrow, or after days off", () => {
    expect(nextOpening(daily, at("2026-12-20T08:00:00"))).toEqual({
      inDays: 0,
      day: 0,
      time: "09:00",
    });
    expect(nextOpening(daily, at("2026-12-20T23:00:00"))).toEqual({
      inDays: 1,
      day: 1,
      time: "09:00",
    });
    const weekend = [["10:00", "20:00"], null, null, null, null, null, null];
    expect(nextOpening(weekend, at("2026-12-20T21:00:00"))).toEqual({
      inDays: 7,
      day: 0,
      time: "10:00",
    });
  });

  it("says nothing when it never opens or never closes", () => {
    expect(nextOpening(Array(7).fill(null), at("2026-12-20T08:00:00"))).toBeNull();
    expect(nextOpening(Array(7).fill(["00:00", "00:00"]), at("2026-12-20T08:00:00"))).toBeNull();
    expect(nextOpening(null)).toBeNull();
  });

  it("writes times the way people read them", () => {
    expect(["00:00", "09:05", "12:00", "22:30"].map(clock12)).toEqual([
      "12:00 AM",
      "9:05 AM",
      "12:00 PM",
      "10:30 PM",
    ]);
  });
});
