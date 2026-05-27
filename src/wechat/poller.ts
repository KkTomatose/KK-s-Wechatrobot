import { getUpdates } from "./client.js";
import type { WeixinMsg } from "./client.js";
import { getBotToken } from "./auth.js";
import { logger } from "../utils/logger.js";

let cursor = "";
let running = false;

export type MessageHandler = (msg: WeixinMsg) => Promise<void>;
export type IdleHandler = () => Promise<void>;

let handler: MessageHandler | null = null;
let idleHandler: IdleHandler | null = null;

export function onMessage(fn: MessageHandler): void { handler = fn; }
export function onIdle(fn: IdleHandler): void { idleHandler = fn; }

export function stopPolling(): void {
  running = false;
}

export async function startPolling(): Promise<void> {
  const token = getBotToken();
  if (!token) throw new Error("未登录：请先扫码连接微信");

  running = true;
  logger.info("开始轮询微信消息...");

  while (running) {
    try {
      const resp = await getUpdates(token, cursor);

      if (resp.errcode) {
        logger.error(`getUpdates error: code=${resp.errcode} msg=${resp.errmsg}`);
        if (resp.errcode === -14) {
          logger.warn("Session expired, 需要重新登录");
          running = false;
          break;
        }
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }

      // Update cursor
      if (resp.get_updates_buf) {
        cursor = resp.get_updates_buf;
      }

      // Process messages
      const msgs = resp.msgs ?? [];
      for (const msg of msgs) {
        if (!running) break;
        try {
          if (handler) await handler(msg);
        } catch (err) {
          logger.error(`处理消息出错: ${String(err)}`);
        }
      }

      // Check for pending task results to push
      if (idleHandler) {
        try { await idleHandler(); } catch (err) { logger.error(`idle处理出错: ${String(err)}`); }
      }
    } catch (err) {
      if (!running) break;
      logger.error(`Poll error: ${String(err)}`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }

  logger.info("轮询循环结束");
}
