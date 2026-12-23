import { describe, expect, test } from "bun:test";
import { formatBytes, formatNumber, formatToman, slugify, toFa } from "./format";

describe("toFa", () => {
  test("converts Latin digits to Persian", () => {
    expect(toFa("2026")).toBe("۲۰۲۶");
    expect(toFa(42)).toBe("۴۲");
  });
});

describe("formatToman", () => {
  test("formats prices with separators and Toman label", () => {
    expect(formatToman(380000)).toBe("۳۸۰,۰۰۰ تومان");
  });
  test("returns a dash for missing values", () => {
    expect(formatToman(null)).toBe("—");
  });
});

describe("formatNumber", () => {
  test("formats numbers with separators", () => {
    expect(formatNumber(1234)).toBe("۱,۲۳۴");
  });
  test("returns a dash for null", () => {
    expect(formatNumber(null)).toBe("—");
  });
});

describe("formatBytes", () => {
  test("returns a dash for zero or missing", () => {
    expect(formatBytes(0)).toBe("—");
    expect(formatBytes(null)).toBe("—");
  });
  test("formats kilobytes and megabytes", () => {
    expect(formatBytes(1536)).toBe("۱.۵ KB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("۵.۰ MB");
  });
});

describe("slugify", () => {
  test("keeps Persian letters and turns spaces into hyphens", () => {
    expect(slugify("ریمپ پژو 206")).toBe("ریمپ-پژو-206");
    expect(slugify("  ECU File!! ")).toBe("ecu-file");
  });
  test("collapses repeated hyphens and trims the edges", () => {
    expect(slugify("--a   b--")).toBe("a-b");
    expect(slugify("!!!")).toBe("");
  });
});
