import fs from "node:fs";
import path from "node:path";
import { getConfig } from "../config/index.js";
import { logger } from "../utils/logger.js";

interface SyncMessage {
  role: "user" | "assistant";
  content: string;
  time: number;
  source: "wechat" | "vscode";
}

interface SyncSession {
  id: string;
  messages: SyncMessage[];
  updatedAt: number;
}

function getSyncDir(): string {
  const config = getConfig();
  const dir = path.resolve(config.DATA_DIR, "sessions", "shared");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getSyncPath(sessionId: string): string {
  return path.join(getSyncDir(), `${sessionId}.json`);
}

export function loadSyncSession(sessionId: string): SyncSession {
  try {
    const p = getSyncPath(sessionId);
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, "utf-8")) as SyncSession;
    }
  } catch { /* ignore */ }
  return { id: sessionId, messages: [], updatedAt: 0 };
}

export function saveSyncSession(session: SyncSession): void {
  session.updatedAt = Date.now();
  fs.writeFileSync(getSyncPath(session.id), JSON.stringify(session, null, 2), "utf-8");
}

export function appendMessage(
  sessionId: string,
  role: "user" | "assistant",
  content: string,
  source: "wechat" | "vscode",
): void {
  const session = loadSyncSession(sessionId);
  session.messages.push({ role, content, time: Date.now(), source });
  saveSyncSession(session);
}

/** Build a context string from recent messages for the Claude system prompt */
export function buildSyncContext(sessionId: string, maxMessages = 20): string {
  const session = loadSyncSession(sessionId);
  const recent = session.messages.slice(-maxMessages);
  if (recent.length === 0) return "";

  return [
    "以下是本次会话的历史记录（手机微信 + VSCode 同步）：",
    ...recent.map((m) => `[${m.role === "user" ? "用户" : "Claude"}] (${m.source}): ${m.content}`),
    "---",
    "请基于以上上下文继续对话。",
  ].join("\n");
}

export function getOrCreateSessionId(userId: string): string {
  const dir = getSyncDir();
  // Look for existing session for this user
  const safe = userId.replace(/[^a-zA-Z0-9_-]/g, "_");
  return `shared-${safe}`;
}
