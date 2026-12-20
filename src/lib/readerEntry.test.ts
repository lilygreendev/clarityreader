import { describe, expect, test } from "bun:test";
import { documentTitle, readingMeasure, translationMeta } from "./readerEntry";

describe("document title", () => {
  test("a paste is shown as Untitled text", () => {
    expect(documentTitle("paste")).toBe("Untitled text");
    expect(documentTitle("paste", "ignored")).toBe("Untitled text");
  });
  test("a file keeps its name and a link shows its site", () => {
    expect(documentTitle("file", "notes.pdf")).toBe("notes.pdf");
    expect(documentTitle("link", "https://www.example.org/a/b?c=1")).toBe("example.org");
    expect(documentTitle("file", "  ")).toBe("Untitled text");
  });
});

describe("reading width", () => {
  test("the default width gives a character-based measure", () => {
    expect(readingMeasure(75, 20, 0.05)).toMatch(/px$/);
  });
  test("a custom width is honoured as chosen", () => {
    expect(readingMeasure(60, 20, 0.05)).toBe("60%");
    expect(readingMeasure(100, 20, 0.05)).toBe("100%");
  });
});

describe("translation metadata", () => {
  test("Arabic is right-to-left, Spanish left-to-right", () => {
    expect(translationMeta("ar")).toEqual({ label: "Arabic", dir: "rtl" });
    expect(translationMeta("es")).toEqual({ label: "Spanish", dir: "ltr" });
  });
});
