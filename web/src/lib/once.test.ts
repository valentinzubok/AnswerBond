import { describe, expect, it } from "vitest";
import { once } from "./once";

describe("once", () => {
  it("reads a record that exists a single time", async () => {
    let calls = 0;
    const read = async () => ({ n: ++calls });
    expect(await once("a", read)).toEqual({ n: 1 });
    expect(await once("a", read)).toEqual({ n: 1 });
    expect(calls).toBe(1);
  });

  it("asks again for a record that was not there yet, or whose read failed", async () => {
    let calls = 0;
    const missing = async () => {
      calls += 1;
      return null;
    };
    await once("b", missing);
    await once("b", missing);
    expect(calls).toBe(2);
    await expect(once("c", async () => Promise.reject(new Error("Failed to fetch")))).rejects.toThrow("Failed to fetch");
    expect(await once("c", async () => "now there")).toBe("now there");
  });
});
