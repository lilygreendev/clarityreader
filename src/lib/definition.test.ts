import { describe, expect, test } from "bun:test";
import { findSavedWord, parseDefinition } from "./definition";

describe("saved word definitions", () => {
  test("a dictionary entry gives the word once, then pronunciation, part of speech and definition", () => {
    const d = parseDefinition("**Word**: lantern\n**Pronunciation**: /ˈlæntən/\n**noun 1**: A case that holds a light.\n**noun 2**: A lamp.\n**verb**: To light up.\n**Example**: Carry a lantern. / Lantern the path.");
    expect(d.word).toBe("lantern");
    expect(d.pronunciation).toBe("/ˈlæntən/");
    expect(d.senses).toEqual([
      { partOfSpeech: "noun", text: "A case that holds a light." },
      { partOfSpeech: "noun", text: "A lamp." },
      { partOfSpeech: "verb", text: "To light up." },
    ]);
    expect(d.examples).toEqual(["Carry a lantern.", "Lantern the path."]);
  });

  test("the short AI format and plain text are still readable", () => {
    expect(parseDefinition("**Word**: brisk\n**Means**: quick and lively\n**Example**: A brisk walk.").senses).toEqual([{ partOfSpeech: undefined, text: "quick and lively" }]);
    expect(parseDefinition("just a plain note").senses).toEqual([{ text: "just a plain note" }]);
    expect(parseDefinition("").senses).toEqual([]);
  });

  test("a word is a duplicate whatever its capitals or spacing", () => {
    const words = [{ id: "1", word: "Lantern", definition: "", createdAt: 0 }];
    expect(findSavedWord(words, "  lantern ")?.id).toBe("1");
    expect(findSavedWord(words, "lanterns")).toBeUndefined();
    expect(findSavedWord(words, " ")).toBeUndefined();
  });
});
