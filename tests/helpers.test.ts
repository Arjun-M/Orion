import { describe, it, expect } from "vitest";
import {
  escapeHtml,
  extractTime,
  formatDuration,
  splitMessage,
  isCommand,
  parseButtonMarkdown,
} from "../orion/utils/helpers.js";

describe("escapeHtml", () => {
  it("escapes the four HTML-unsafe characters", () => {
    expect(escapeHtml('<a href="x">1 & 2</a>')).toBe(
      "&lt;a href=&quot;x&quot;&gt;1 &amp; 2&lt;/a&gt;",
    );
  });

  it("leaves plain text untouched", () => {
    expect(escapeHtml("no special chars here")).toBe("no special chars here");
  });
});

describe("extractTime", () => {
  it("parses valid durations", () => {
    expect(extractTime("1m")).toBe(60);
    expect(extractTime("2h")).toBe(7200);
    expect(extractTime("3d")).toBe(259200);
    expect(extractTime("1w")).toBe(604800);
  });

  it("returns null for invalid input", () => {
    expect(extractTime("")).toBeNull();
    expect(extractTime("abc")).toBeNull();
    expect(extractTime("10")).toBeNull();
    expect(extractTime("1x")).toBeNull();
  });

  it("is case-insensitive", () => {
    expect(extractTime("2H")).toBe(7200);
    expect(extractTime("1D")).toBe(86400);
  });
});

describe("formatDuration", () => {
  it("formats seconds, minutes, hours, and days", () => {
    expect(formatDuration(45)).toBe("45s");
    expect(formatDuration(150)).toBe("2m");
    expect(formatDuration(7200)).toBe("2h");
    expect(formatDuration(172800)).toBe("2d");
  });
});

describe("splitMessage", () => {
  it("keeps short messages intact", () => {
    expect(splitMessage("hello", 4096)).toEqual(["hello"]);
  });

  it("splits long messages at line boundaries", () => {
    const text = "a\nb\nc".repeat(1500);
    const parts = splitMessage(text, 4096);
    expect(parts.every((p) => p.length <= 4096)).toBe(true);
    expect(parts.join("")).toBe(text);
  });
});

describe("isCommand", () => {
  it("detects slash commands with the bot's username", () => {
    expect(isCommand("/start@OrionGroupBot", "OrionGroupBot")).toBe("start");
    expect(isCommand("/start", "OrionGroupBot")).toBe("start");
  });

  it("supports the exclamation prefix when allowed", () => {
    expect(isCommand("!start", "OrionGroupBot", true)).toBe("start");
    expect(isCommand("!start", "OrionGroupBot", false)).toBeNull();
  });

  it("returns null for plain text", () => {
    expect(isCommand("just talking", "OrionGroupBot")).toBeNull();
    expect(isCommand(undefined, "OrionGroupBot")).toBeNull();
  });
});

describe("parseButtonMarkdown", () => {
  it("extracts buttonurl links and cleans the text", () => {
    const [clean, buttons] = parseButtonMarkdown(
      "Click me [here](buttonurl://https://example.com:same) or [there](buttonurl://https://other.com)",
    );
    expect(clean).toBe("Click me  or");
    expect(buttons).toEqual([
      ["here", "https://example.com", false],
      ["there", "https://other.com", false],
    ]);
  });

  it("handles text without buttons", () => {
    const [clean, buttons] = parseButtonMarkdown("just text");
    expect(clean).toBe("just text");
    expect(buttons).toEqual([]);
  });
});
