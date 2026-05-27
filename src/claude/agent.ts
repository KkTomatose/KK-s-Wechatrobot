import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { getConfig } from "../config/index.js";
import { logger } from "../utils/logger.js";
import { buildSyncContext, appendMessage } from "./sync.js";

function loadSettings(): Record<string, string> {
  try { const p = path.join(os.homedir(), ".claude", "settings.json"); if (fs.existsSync(p)) return (JSON.parse(fs.readFileSync(p, "utf-8")).env ?? {}) as Record<string, string>; } catch { /* */ }
  return {};
}

function getAuth() {
  const env = loadSettings();
  return {
    apiKey: process.env.ANTHROPIC_AUTH_TOKEN || env.ANTHROPIC_AUTH_TOKEN || "",
    baseUrl: (process.env.ANTHROPIC_BASE_URL || env.ANTHROPIC_BASE_URL || "").replace(/\/$/, ""),
    model: (env.ANTHROPIC_MODEL || getConfig().CLAUDE_MODEL).replace(/\[.*\]$/, "").trim(),
  };
}

export interface ClaudeResponse { text: string; }

export async function chat(userId: string, prompt: string, sessionId: string): Promise<ClaudeResponse> {
  const config = getConfig();
  const auth = getAuth();
  if (!auth.apiKey) return { text: "错误: 找不到 API key" };
  if (!prompt.trim()) return { text: "" };

  appendMessage(sessionId, "user", prompt, "wechat");

  const syncCtx = buildSyncContext(sessionId);
  const system = [
    `You are a helpful assistant. Reply in Chinese. Keep it short — user is on mobile.`,
    syncCtx,
  ].filter(Boolean).join("\n");

  const c = new AbortController(); const t = setTimeout(() => c.abort(), 60000);
  try {
    const r = await fetch(`${auth.baseUrl}/v1/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": auth.apiKey },
      body: JSON.stringify({ model: auth.model, max_tokens: 2048, system, messages: [{ role: "user", content: prompt }] }),
      signal: c.signal,
    });
    const txt = await r.text();
    if (!r.ok) { logger.error(`API ${r.status}: ${txt.substring(0, 200)}`); return { text: `API错误(${r.status})` }; }
    const data = JSON.parse(txt) as { content?: Array<{ type: string; text?: string }> };
    const parts: string[] = [];
    for (const b of data.content ?? []) { if (b.type === "text" && b.text) parts.push(b.text); }
    const reply = parts.join("") || "(无回复)";
    appendMessage(sessionId, "assistant", reply, "wechat");
    logger.info(`Reply: ${reply.substring(0, 80)}`);
    return { text: reply };
  } catch (err) {
    logger.error(`Fetch: ${String(err)}`);
    return { text: `请求失败: ${String(err)}` };
  } finally { clearTimeout(t); }
}
