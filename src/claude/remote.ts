import fs from "node:fs";
import path from "node:path";
import { getConfig } from "../config/index.js";

export const TRIGGER = "小洁";
// 语音转文字可能识别成同音字
const TRIGGERS = ["小洁", "小杰", "小姐", "小节", "小结", "晓洁"];

export function isRemoteCommand(text: string): boolean {
  return TRIGGERS.some((t) => text.includes(t));
}

interface RemoteTask {
  content: string;
  time: number;
}

function getQueuePath(): string {
  const config = getConfig();
  const dir = path.resolve(config.DATA_DIR, "sessions", "shared");
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, "remote-queue.json");
}

function getDonePath(): string {
  const config = getConfig();
  const dir = path.resolve(config.DATA_DIR, "sessions", "shared");
  return path.join(dir, "remote-done.json");
}


/** Extract the actual task from a remote command */
export function extractTask(text: string): string {
  return text.replace(TRIGGER, "").trim();
}

/** Save a task to the remote queue */
export function enqueueTask(task: string, time: number): void {
  const tasks = loadQueue();
  tasks.push({ content: task, time });
  fs.writeFileSync(getQueuePath(), JSON.stringify(tasks, null, 2), "utf-8");
}

/** Load pending tasks */
export function loadQueue(): RemoteTask[] {
  try {
    const p = getQueuePath();
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, "utf-8")) as RemoteTask[];
    }
  } catch { /* */ }
  return [];
}

/** Mark tasks as done and save results */
export function saveResult(result: string): void {
  const done = loadDone();
  done.push({ content: result, time: Date.now() });
  // Keep only last 20
  fs.writeFileSync(getDonePath(), JSON.stringify(done.slice(-20), null, 2), "utf-8");
  // Clear queue
  fs.writeFileSync(getQueuePath(), "[]", "utf-8");
}

function loadDone(): RemoteTask[] {
  try {
    const p = getDonePath();
    if (fs.existsSync(p)) {
      return JSON.parse(fs.readFileSync(p, "utf-8")) as RemoteTask[];
    }
  } catch { /* */ }
  return [];
}

/** Get the result string for the bot to relay, then clear the file */
export function getPendingResults(): string {
  try {
    const p = getDonePath();
    if (fs.existsSync(p)) {
      const done = JSON.parse(fs.readFileSync(p, "utf-8")) as RemoteTask[];
      const valid = done.filter((d) => d.content && d.content.trim());
      if (valid.length > 0) {
        // Clear file immediately to prevent re-sending
        fs.writeFileSync(p, "[]", "utf-8");
        return valid.map((d) => `${d.content}`).join("\n---\n");
      }
    }
  } catch { /* */ }
  return "";
}
