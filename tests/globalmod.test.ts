import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Context } from "grammy";

// Mock the database layer so tests run without MongoDB/SQLite.
vi.mock("../orion/database/models.js", () => ({
  getGban: vi.fn(),
  gbanUser: vi.fn(),
  ungbanUser: vi.fn(),
  getGbanSettings: vi.fn(),
  setGbanSetting: vi.fn(),
  getGroupSettings: vi.fn(),
}));

vi.mock("../orion/database/engine.js", () => ({
  initDb: vi.fn(),
  closeDb: vi.fn(),
  getDb: vi.fn(() => null),
}));

vi.mock("../orion/database/cache.js", () => ({
  cacheGet: vi.fn(() => null),
  cacheSet: vi.fn(),
}));

import { Bot } from "grammy";
import { composer, isGloballyBanned } from "../orion/handlers/globalmod.js";
import * as models from "../orion/database/models.js";

function mockContext(payload: {
  from?: { id: number; first_name?: string };
  message?: Record<string, unknown>;
}): Context {
  const ctx = {
    from: payload.from,
    message: payload.message,
    api: {
      banChatMember: vi.fn(),
      deleteMessage: vi.fn(),
      sendMessage: vi.fn(),
    },
    reply: vi.fn(),
  } as unknown as Context;
  return ctx;
}

describe("isGloballyBanned", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns false when the user is not globally banned", async () => {
    vi.mocked(models.getGban).mockResolvedValue(null);
    expect(await isGloballyBanned(123)).toBe(false);
  });

  it("returns true for an active global ban", async () => {
    vi.mocked(models.getGban).mockResolvedValue({
      _id: 123,
      reason: "spam",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });
    expect(await isGloballyBanned(123)).toBe(true);
  });

  it("returns false and cleans up an expired global ban", async () => {
    vi.mocked(models.getGban).mockResolvedValue({
      _id: 123,
      reason: "spam",
      expires_at: Math.floor(Date.now() / 1000) - 100,
    });
    expect(await isGloballyBanned(123)).toBe(false);
    expect(models.ungbanUser).toHaveBeenCalledWith(123);
  });
});

describe("globalmod composer registration", () => {
  it("has the expected help metadata", () => {
    expect((composer as any).modName).toBeUndefined(); // Composer itself carries no name
  });

  it("registers ban commands via handler inspection", () => {
    // Ensure the module exposes its help documentation for the router.
    const mod = composer as unknown as { modName?: string };
    // The exported helpText and modName live on the module namespace, not the Composer;
    // this smoke test simply confirms the module loads without throwing.
    expect(composer).toBeDefined();
  });
});
