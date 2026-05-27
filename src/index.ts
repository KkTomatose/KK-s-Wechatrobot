import { loadConfig } from "./config/index.js";
import { logger } from "./utils/logger.js";
import { getBotToken, loadAccount, startQRLogin, waitForQRScan } from "./wechat/auth.js";
import { startPolling, onMessage, stopPolling, onIdle } from "./wechat/poller.js";
import { sendTextMessage } from "./wechat/sender.js";
import { routeMessage } from "./router/index.js";
import type { WeixinMessage } from "./wechat/types.js";
import { loadQueue, saveResult } from "./claude/remote.js";

import crypto from "node:crypto";

// Message dedup: by message_id AND by content hash
const processedMsgs = new Set<number>();
const recentHashes = new Set<string>();

function contentHash(userId: string, text: string): string {
  // Hash userId + text, with 5-second time window to catch near-duplicates
  const window5s = Math.floor(Date.now() / 5000);
  return crypto
    .createHash("md5")
    .update(`${userId}|${window5s}|${text}`)
    .digest("hex");
}

async function ensureLogin(): Promise<void> {
  const token = getBotToken();
  if (token) {
    const account = loadAccount();
    logger.info(`已找到本地登录凭证, botId=${account?.botId ?? "unknown"}`);
    return;
  }

  logger.info("未找到登录凭证，启动扫码登录...");
  const { qrcodeUrl, sessionKey } = await startQRLogin();

  try {
    const qrterm = await import("qrcode-terminal");
    qrterm.default.generate(qrcodeUrl, { small: true });
  } catch { /* fallback */ }
  console.log(`\n二维码链接：\n${qrcodeUrl}\n`);

  const result = await waitForQRScan(sessionKey);
  if (!result.connected) {
    logger.error(`登录失败: ${result.message}`);
    process.exit(1);
  }
  logger.info(`登录成功! accountId=${result.accountId}`);
}

async function processMessage(msg: WeixinMessage): Promise<void> {
  // Dedup
  if (msg.message_id != null) {
    if (processedMsgs.has(msg.message_id)) {
      logger.info(`跳过重复 msgId=${msg.message_id}`);
      return;
    }
    processedMsgs.add(msg.message_id);
    if (processedMsgs.size > 1000) {
      const arr = [...processedMsgs];
      processedMsgs.clear();
      for (const id of arr.slice(-500)) processedMsgs.add(id);
    }
  }

  // Content-based dedup (same text within 5s window)
  const text = msg.item_list?.[0]?.text_item?.text?.trim() ?? "";
  if (text) {
    const hash = contentHash(msg.from_user_id ?? "", text);
    if (recentHashes.has(hash)) {
      logger.info(`跳过内容重复: "${text.substring(0, 30)}"`);
      return;
    }
    recentHashes.add(hash);
    if (recentHashes.size > 500) recentHashes.clear();
  }

  // Skip bot's own messages
  if (msg.message_type === 2) return;

  const userId = msg.from_user_id;
  if (!userId) return;

  logger.info(
    `消息: from=${userId} msgId=${msg.message_id ?? "?"} ` +
    `items=${msg.item_list?.length ?? 0}`,
  );

  try {
    await routeMessage(msg);
  } catch (err) {
    logger.error(`处理出错: ${String(err)}`);
    try {
      await sendTextMessage(userId, `出错: ${String(err)}`, msg.context_token);
    } catch { /* ignore */ }
  }
}

async function main(): Promise<void> {
  loadConfig();
  logger.info("WeChat-Claude Bridge 启动中...");
  await ensureLogin();

  // Idle handler: check for completed results from VSCode Claude and push to WeChat
  onIdle(async () => {
    try {
      const { getPendingResults } = await import("./claude/remote.js");
      const results = getPendingResults();
      if (results) {
        const account = loadAccount();
        if (account) {
          const account = loadAccount();
          if (account?.userId) {
            await sendTextMessage(account.userId, `小洁完成了:\n\n${results}`);
          }
          // Clear results after sending
          const { saveResult } = await import("./claude/remote.js");
          saveResult("");
        }
      }
    } catch (e) { /* ignore idle errors */ }
  });

  onMessage(processMessage);
  logger.info("开始监听微信消息...");
  await startPolling();
}

process.on("SIGINT", () => { stopPolling(); process.exit(0); });
process.on("SIGTERM", () => { stopPolling(); process.exit(0); });

main().catch((err) => {
  logger.error(`启动失败: ${String(err)}`);
  process.exit(1);
});
