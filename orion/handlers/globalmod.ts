import { Composer } from "grammy";
import type { Context } from "grammy";
import type { Message, User } from "grammy/types";
import {
  GBAN_TEXTS,
  UNGBAN_TEXTS,
  KICK_TEXTS,
  pick,
} from "../utils/texts.js";
import {
  requireGroup,
  escapeHtml,
  extractTime,
} from "../utils/helpers.js";
import {
  getGban,
  gbanUser,
  ungbanUser,
  getGbanSettings,
  setGbanSetting,
  getGroupSettings,
} from "../database/models.js";
import {
  requireAdmin,
  requireDev,
  fetchAndCacheAdmins,
  OWNER_IDS,
  DEV_USERS,
  SUDO_USERS,
} from "../utils/permissions.js";
import { config } from "../config.js";

export const composer = new Composer<Context>();

export const modName = "Global Hunt";

export const helpText =
  "Some beasts roam every camp. I mark them once — and every camp that knows my name " +
  "keeps them out.\n\n" +
  "<b>Global (owner/dev/sudo only):</b>\n" +
  "• <code>/gban &lt;user&gt; [reason]</code> — Mark a soul across all lands\n" +
  "• <code>/tgban &lt;user&gt; &lt;time&gt; [reason]</code> — Temporary global exile\n" +
  "• <code>/ungban &lt;user&gt;</code> — Pardon a global exile\n" +
  "• <code>/gbanlist</code> — See who is globally hunted\n\n" +
  "<b>Per-camp (admin only):</b>\n" +
  "• <code>/gbanmode</code> — Toggle whether this camp enforces global bans\n" +
  "• <code>/purge</code> — Delete a thread of messages up to the replied one\n\n" +
  "<b>How it works:</b> Global bans are stored across every camp. When strict GBAN mode is on " +
  "(the default) and the camp has not disabled it, any globally marked user is banned the moment " +
  "they speak in a group. Sudo users may also issue global bans.";

function targetFromReplyOrMention(msg: Message): User | null {
  if (msg.reply_to_message?.from) return msg.reply_to_message.from;
  const entity = msg.entities?.find((e) => e.type === "text_mention");
  return entity && "user" in entity ? entity.user : null;
}

async function isGroupAdminFresh(
  ctx: Context,
  msg: Message,
): Promise<boolean> {
  const admins = await fetchAndCacheAdmins(msg.chat.id, ctx.api);
  const ids = admins.map((a) => a.user.id);
  return ids.includes(msg.from!.id);
}

// ── Global bans (owner / dev / sudo) ──

composer.command("gban", async (ctx: Context) => {
  const msg = ctx.message as Message;
  if (!msg) return;
  const user = ctx.from;
  if (!user || !DEV_USERS.has(user.id) && !SUDO_USERS.has(user.id) && !OWNER_IDS.has(user.id)) {
    await ctx.reply(pick(["Only the master hunter may mark a soul across all lands."]));
    return;
  }
  const target = targetFromReplyOrMention(msg);
  if (!target) {
    await ctx.reply("Reply to or @mention the one I should hunt everywhere.");
    return;
  }
  if (DEV_USERS.has(target.id) || SUDO_USERS.has(target.id) || OWNER_IDS.has(target.id)) {
    await ctx.reply("I do not mark my own hunters. The stars themselves are off limits.");
    return;
  }
  if (target.is_bot) {
    await ctx.reply("Bots are machines. I hunt living prey only.");
    return;
  }

  const parts = msg.text?.split(/\s+/) || [];
  const reason = parts.slice(2).join(" ") || "No reason given";

  const existing = await getGban(target.id);
  if (existing) {
    await ctx.reply(
      `<b>${escapeHtml(target.first_name)}</b> is already marked across all lands. ` +
        `Their ban runs until <b>${new Date((existing.expires_at as number) * 1000).toISOString().slice(0, 19)} UTC</b>.`,
    );
    return;
  }

  await gbanUser(target.id, target.first_name || null, reason, null);

  if (config.gbanLogChannel) {
    try {
      await ctx.api.sendMessage(
        config.gbanLogChannel,
        `🌑 <b>Global ban</b>\n<b>${escapeHtml(target.first_name)}</b> (<code>${target.id}</code>)\nReason: <i>${escapeHtml(reason)}</i>\nBy: <a href="tg://user?id=${user.id}">${escapeHtml(user.first_name || "Unknown")}</a>`,
      );
    } catch {
      // ignore log channel failures
    }
  }

  await ctx.reply(pick(GBAN_TEXTS, {
    user: escapeHtml(target.first_name),
    reason: escapeHtml(reason),
  }));
});

composer.command("tgban", async (ctx: Context) => {
  const msg = ctx.message as Message;
  if (!msg) return;
  const user = ctx.from;
  if (!user || !DEV_USERS.has(user.id) && !SUDO_USERS.has(user.id) && !OWNER_IDS.has(user.id)) {
    await ctx.reply("Only the master hunter may issue a temporary global exile.");
    return;
  }
  const target = targetFromReplyOrMention(msg);
  if (!target) {
    await ctx.reply("Reply to or @mention the one I should hunt everywhere, for a time.");
    return;
  }
  const parts = msg.text?.split(/\s+/) || [];
  if (parts.length < 2 || !/^\d/.test(parts[1])) {
    await ctx.reply("Specify a time after the target. Example: <code>/tgban 2h reason</code>");
    return;
  }
  const seconds = extractTime(parts[1]);
  if (!seconds) {
    await ctx.reply("Invalid time. Use <code>1m</code>, <code>2h</code>, <code>3d</code>, etc.");
    return;
  }
  const reason = parts.slice(3).join(" ") || "No reason given";
  await gbanUser(target.id, target.first_name || null, reason, Math.floor(Date.now() / 1000) + seconds);
  await ctx.reply(
    `<b>${escapeHtml(target.first_name)}</b> is hunted across all lands until <b>${new Date(Date.now() + seconds * 1000).toISOString().slice(0, 19)} UTC</b>.`,
  );
});

composer.command("ungban", async (ctx: Context) => {
  const msg = ctx.message as Message;
  if (!msg) return;
  const user = ctx.from;
  if (!user || !DEV_USERS.has(user.id) && !SUDO_USERS.has(user.id) && !OWNER_IDS.has(user.id)) {
    await ctx.reply("Only the master hunter may pardon a global exile.");
    return;
  }
  const target = targetFromReplyOrMention(msg);
  if (!target) {
    await ctx.reply("Reply to or @mention the one I should pardon.");
    return;
  }
  await ungbanUser(target.id);
  await ctx.reply(pick(UNGBAN_TEXTS, { user: escapeHtml(target.first_name) }));
});

composer.command("gbanlist", async (ctx: Context) => {
  const msg = ctx.message as Message;
  if (!msg) return;
  const user = ctx.from;
  if (!user || !DEV_USERS.has(user.id) && !SUDO_USERS.has(user.id) && !OWNER_IDS.has(user.id)) {
    await ctx.reply("Only the master hunter may see the global hunt list.");
    return;
  }
  const list = await getGbanList();
  const rows = list
    .filter((e) => !e.expires_at || e.expires_at * 1000 > Date.now())
    .map((e) => `• <code>${e.user_id}</code> — <i>${escapeHtml((e.reason as string) || "No reason")}</i>`);
  if (rows.length === 0) {
    await ctx.reply("No souls are marked across all lands. The skies are clear.");
  } else {
    await ctx.reply(`<b>Globally hunted:</b>\n${rows.join("\n")}`);
  }
});

// ── Per-camp gban toggle (admin) ──

composer.command("gbanmode", async (ctx: Context) => {
  const msg = ctx.message as Message;
  if (!msg || !(await requireGroup(ctx))) return;
  if (await isGroupAdminFresh(ctx, msg)) {
    const settings = await getGroupSettings(msg.chat.id);
    const enabled = settings.gban_enabled !== false;
    await setGbanSetting(msg.chat.id, enabled);
    await ctx.reply(`Global bans <b>${enabled ? "disabled" : "enabled"}</b> in this camp.`);
    return;
  }
  await ctx.reply(pick(["Only a camp leader may decide whether global hunts apply here."]));
});

// ── Purge (admin) ──

composer.command("purge", async (ctx: Context) => {
  const msg = ctx.message as Message;
  if (!msg || !(await requireGroup(ctx))) return;
  if (!(await isGroupAdminFresh(ctx, msg))) {
    await ctx.reply(pick(["Only a camp leader may sweep the grounds."]));
    return;
  }
  const replied = msg.reply_to_message;
  if (!replied || !replied.from) {
    await ctx.reply("Reply to a message and I will purge the thread up to it.");
    return;
  }
  const fromId = replied.message_id;
  const toId = msg.message_id;
  let deleted = 0;
  for (let id = fromId; id < toId; id += 100) {
    const ids: number[] = [];
    for (let i = id; i < Math.min(id + 100, toId); i++) {
      ids.push(i);
    }
    if (ids.length === 0) break;
    try {
      await ctx.api.deleteMessages(msg.chat.id, ids);
      deleted += ids.length;
    } catch {
      // stop on first permission failure
      break;
    }
  }
  if (deleted > 0) {
    await ctx.reply(`I swept <b>${deleted}</b> message(s) from the grounds.`);
  } else {
    await ctx.reply("I could not strike — give me delete rights first.");
  }
});

// ── Strict GBAN enforcement ──

export async function isGloballyBanned(userId: number): Promise<boolean> {
  const record = await getGban(userId);
  if (!record) return false;
  if (record.expires_at && (record.expires_at as number) * 1000 <= Date.now()) {
    await ungbanUser(userId);
    return false;
  }
  return true;
}

composer.on("message", async (ctx: Context, next: () => Promise<void>) => {
  const msg = ctx.message as Message;
  if (!msg || msg.chat.type === "private" || !msg.from) {
    await next();
    return;
  }
  if (!config.strictGban) {
    await next();
    return;
  }
  const fromId = msg.from.id;
  if (DEV_USERS.has(fromId) || SUDO_USERS.has(fromId) || OWNER_IDS.has(fromId)) {
    await next();
    return;
  }
  const gbanRecord = await getGban(fromId);
  if (!gbanRecord) {
    await next();
    return;
  }
  if (gbanRecord.expires_at && (gbanRecord.expires_at as number) * 1000 <= Date.now()) {
    await ungbanUser(fromId);
    await next();
    return;
  }
  const settings = await getGroupSettings(msg.chat.id);
  if (settings.gban_enabled === false) {
    await next();
    return;
  }
  // Enforce: delete the offending message and ban the globally marked user
  try {
    await ctx.api.deleteMessage(msg.chat.id, msg.message_id);
  } catch {
    // ignore
  }
  try {
    await ctx.api.banChatMember(msg.chat.id, fromId);
  } catch {
    await next();
    return;
  }
  if (config.gbanLogChannel) {
    try {
      await ctx.api.sendMessage(
        config.gbanLogChannel,
        `⚔️ <b>Strict GBAN enforced</b>\n<b>${escapeHtml(msg.from.first_name)}</b> (<code>${fromId}</code>) banned in <b>${escapeHtml(msg.chat.title || String(msg.chat.id))}</b>`,
      );
    } catch {
      // ignore
    }
  }
  await ctx.reply(pick(KICK_TEXTS, { user: escapeHtml(msg.from.first_name) }));
});

interface GbanEntry {
  user_id: number;
  reason?: string | null;
  expires_at?: number | null;
}

async function getGbanList(): Promise<GbanEntry[]> {
  // Lightweight aggregation-free listing of the global_bans collection.
  const { getDb } = await import("../database/engine.js");
  const db = getDb();
  if (!db) return [];
  try {
    const docs = await db.collection("global_bans").find().toArray();
    return docs.map((d: Record<string, unknown>) => ({
      user_id: d._id as number,
      reason: typeof d.reason === "string" ? d.reason : null,
      expires_at: typeof d.expires_at === "number" ? d.expires_at : null,
    }));
  } catch {
    return [];
  }
}
