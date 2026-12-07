import { describe, expect, it } from "vitest";
import { addRecent, parseRecent, RECENT_MAX, removeRecent, type RecentStatement } from "../src/lib/recent";

const entry = (id: string, at = "2026-12-07T10:00:00.000Z"): RecentStatement => ({ id, wallet: "8r2EpKVHLf1ASuDtj2up8TDwjkTbHbDY94UcT7jcEQ1s", currency: "NGN", totalMinor: 6878600, from: "2024-12-07", to: "2026-12-06", at, sample: false });

describe("recent statements kept on the device", () => {
  it("puts the newest first and keeps one entry per statement", () => {
    let list = addRecent([], entry("jYeneB7VY9F"));
    list = addRecent(list, entry("3mKq8PzzWx1"));
    list = addRecent(list, entry("jYeneB7VY9F", "2026-12-08T10:00:00.000Z"));
    expect(list.map((e) => e.id)).toEqual(["jYeneB7VY9F", "3mKq8PzzWx1"]);
    expect(list[0]?.at).toBe("2026-12-08T10:00:00.000Z");
  });

  it("never grows past the limit", () => {
    let list: RecentStatement[] = [];
    for (let i = 0; i < RECENT_MAX + 5; i++) list = addRecent(list, entry(`abcdefgh${String.fromCharCode(97 + i)}`));
    expect(list).toHaveLength(RECENT_MAX);
  });

  it("removes one entry and leaves the rest", () => {
    const list = removeRecent([entry("jYeneB7VY9F"), entry("3mKq8PzzWx1")], "jYeneB7VY9F");
    expect(list.map((e) => e.id)).toEqual(["3mKq8PzzWx1"]);
  });

  it("ignores saved data that is broken or not a statement", () => {
    expect(parseRecent(null)).toEqual([]);
    expect(parseRecent("{not json")).toEqual([]);
    expect(parseRecent('{"id":"x"}')).toEqual([]);
    const mixed = JSON.stringify([entry("jYeneB7VY9F"), { id: "../../api/health", wallet: "w" }, { ...entry("okokokok"), id: "javascript:alert(1)" }, { ...entry("okokokok"), id: "short" }, 7]);
    expect(parseRecent(mixed).map((e) => e.id)).toEqual(["jYeneB7VY9F"]);
  });

  it("refuses to add an entry whose name could not be a statement link", () => {
    expect(addRecent([], { ...entry("jYeneB7VY9F"), id: "a/b" })).toEqual([]);
  });
});
