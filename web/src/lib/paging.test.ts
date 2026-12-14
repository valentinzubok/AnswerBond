import { describe, expect, it } from "vitest";
import { clampOffset, pageLabel, pageOffsetFor, pageOffsets, parseIndex, PER_PAGE } from "./paging";

describe("paging: every challenge and answer stays reachable", () => {
  it("puts item 20 and later on a page of their own", () => {
    expect(PER_PAGE).toBe(20);
    expect(pageOffsetFor(0)).toBe(0);
    expect(pageOffsetFor(19)).toBe(0);
    expect(pageOffsetFor(20)).toBe(20);
    expect(pageOffsetFor(69)).toBe(60);
    expect(pageOffsetFor(-3)).toBe(0);
  });

  it("lists every page offset, and one page when empty", () => {
    expect(pageOffsets(0)).toEqual([0]);
    expect(pageOffsets(20)).toEqual([0]);
    expect(pageOffsets(21)).toEqual([0, 20]);
    expect(pageOffsets(70)).toEqual([0, 20, 40, 60]);
  });

  it("clamps a requested offset onto a real page", () => {
    expect(clampOffset(500, 21)).toBe(20);
    expect(clampOffset(-5, 21)).toBe(0);
    expect(clampOffset(33, 70)).toBe(20);
    expect(clampOffset(10, 0)).toBe(0);
  });

  it("labels a page with its noun", () => {
    expect(pageLabel(20, 21)).toBe("challenges 20–20 of 21");
    expect(pageLabel(0, 3, "answers")).toBe("answers 0–2 of 3");
    expect(pageLabel(0, 0, "answers")).toBe("no answers yet");
  });

  it("accepts only a whole index inside the list", () => {
    expect(parseIndex("4", 5)).toBe(4);
    expect(parseIndex("5", 5)).toBe(-1);
    expect(parseIndex("-1", 5)).toBe(-1);
    expect(parseIndex("2.5", 5)).toBe(-1);
    expect(parseIndex(" 3 ", 5)).toBe(3);
  });
});
