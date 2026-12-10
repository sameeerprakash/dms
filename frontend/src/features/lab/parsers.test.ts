import { describe, expect, it } from "vitest";
import { parseEdges, parseList, parsePairs } from "./common";

describe("lab input parsers", () => {
  it("splits and de-duplicates lists", () => {
    expect(parseList("a, b,\nc, a")).toEqual(["a", "b", "c"]);
  });

  it("reads pairs in several notations", () => {
    expect(parsePairs("(1,2) (2,3)")).toEqual([["1", "2"], ["2", "3"]]);
    expect(parsePairs("a-b; b-c")).toEqual([["a", "b"], ["b", "c"]]);
  });

  it("reads weighted and directed edges", () => {
    expect(parseEdges("A-B 4, B>C, C->D 2.5")).toEqual([["A", "B", 4], ["B", "C", 1], ["C", "D", 2.5]]);
  });

  it("explains an unreadable edge", () => {
    expect(() => parseEdges("A B C")).toThrow(/A-B/);
  });
});
