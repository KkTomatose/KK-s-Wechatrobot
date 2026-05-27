import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getConfig } from "../config/index.js";
import { logger } from "../utils/logger.js";
import { fetchQRCode, pollQRStatus } from "./client.js";

// ── Account storage ─────────────────────────────────────────────────

interface AccountData {
  token: string;
  botId: string;
  baseUrl: string;
  userId?: string;
  savedAt: string;
}

function getAccountFilePath(): string {
  const config = getConfig();
  const dir = path.resolve(config.DATA_DIR, "accounts");
  fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, "wechat-account.json");
}

export function loadAccount(): AccountData | null {
  try {
    const filePath = getAccountFilePath();
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, "utf-8")) as AccountData;
  } catch {
    return null;
  }
}

export function saveAccount(data: AccountData): void {
  const dir = path.dirname(getAccountFilePath());
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(getAccountFilePath(), JSON.stringify(data, null, 2), "utf-8");
}

// ── Helpers ─────────────────────────────────────────────────────────

export function getBotToken(): string | undefined {
  const config = getConfig();
  if (config.WECHAT_BOT_TOKEN) return config.WECHAT_BOT_TOKEN;
  const account = loadAccount();
  return account?.token;
}

export function getAccount(): AccountData | null {
  return loadAccount();
}

// ── QR Login flow ───────────────────────────────────────────────────

type ActiveLogin = {
  sessionKey: string;
  qrcode: string;
  qrcodeUrl: string;
  startedAt: number;
};

const activeLogins = new Map<string, ActiveLogin>();

export async function startQRLogin(): Promise<{ qrcodeUrl: string; sessionKey: string }> {
  const sessionKey = randomUUID();
  const qrResponse = await fetchQRCode();
  logger.info(`QR code URL: ${qrResponse.qrcode_img_content}`);

  // Write QR URL to temp file for quick access
  fs.mkdirSync(path.resolve(getConfig().TEMP_DIR), { recursive: true });
  fs.writeFileSync(path.resolve(getConfig().TEMP_DIR, "qr-url.txt"), qrResponse.qrcode_img_content);

  activeLogins.set(sessionKey, {
    sessionKey,
    qrcode: qrResponse.qrcode,
    qrcodeUrl: qrResponse.qrcode_img_content,
    startedAt: Date.now(),
  });

  return { qrcodeUrl: qrResponse.qrcode_img_content, sessionKey };
}

export interface QRWaitResult {
  connected: boolean;
  botToken?: string;
  accountId?: string;
  baseUrl?: string;
  userId?: string;
  message: string;
}

const MAX_QR_REFRESH = 6;

async function displayQRCode(qrcodeUrl: string): Promise<void> {
  try {
    const qrterm = await import("qrcode-terminal");
    qrterm.default.generate(qrcodeUrl, { small: true });
  } catch {
    // fallback
  }
  console.log(`\n如果二维码无法显示，请访问以下链接：\n${qrcodeUrl}\n`);
}

export async function waitForQRScan(sessionKey: string): Promise<QRWaitResult> {
  const activeLogin = activeLogins.get(sessionKey);
  if (!activeLogin) {
    return { connected: false, message: "没有进行中的登录" };
  }

  const deadline = Date.now() + 480_000; // 8 minutes
  let scannedPrinted = false;
  let refreshCount = 1;

  while (Date.now() < deadline) {
    const statusResponse = await pollQRStatus(activeLogin.qrcode);

    switch (statusResponse.status) {
      case "wait":
        break;

      case "scaned":
        if (!scannedPrinted) {
          console.log("\n正在验证...\n");
          scannedPrinted = true;
        }
        break;

      case "confirmed": {
        if (!statusResponse.ilink_bot_id) {
          activeLogins.delete(sessionKey);
          return { connected: false, message: "登录失败：服务器未返回 ilink_bot_id" };
        }

        const token = statusResponse.bot_token!;
        const botId = statusResponse.ilink_bot_id;
        const baseUrl = statusResponse.baseurl || "https://ilinkai.weixin.qq.com";
        const userId = statusResponse.ilink_user_id;

        saveAccount({
          token,
          botId,
          baseUrl,
          userId,
          savedAt: new Date().toISOString(),
        });

        activeLogins.delete(sessionKey);
        logger.info(`Login confirmed: botId=${botId}`);

        console.log("\n✅ 登录成功！已连接到微信。\n");
        return { connected: true, botToken: token, accountId: botId, baseUrl, userId, message: "已连接到微信" };
      }

      case "expired": {
        if (refreshCount >= MAX_QR_REFRESH) {
          activeLogins.delete(sessionKey);
          return { connected: false, message: "二维码多次过期，请重试" };
        }
        refreshCount++;
        console.log(`\n⏳ 二维码已过期，正在刷新 (${refreshCount}/${MAX_QR_REFRESH})...\n`);
        try {
          const qrResponse = await fetchQRCode();
          activeLogin.qrcode = qrResponse.qrcode;
          activeLogin.qrcodeUrl = qrResponse.qrcode_img_content;
          activeLogin.startedAt = Date.now();
          scannedPrinted = false;
          await displayQRCode(qrResponse.qrcode_img_content);
          console.log("🔄 二维码已更新，请重新扫描。\n");
        } catch (err) {
          logger.error(`刷新二维码失败: ${String(err)}`);
          activeLogins.delete(sessionKey);
          return { connected: false, message: `刷新二维码失败: ${String(err)}` };
        }
        break;
      }

      case "binded_redirect":
        activeLogins.delete(sessionKey);
        return { connected: false, message: "已连接过，无需重复连接" };

      default:
        break;
    }

    await new Promise((r) => setTimeout(r, 1000));
  }

  activeLogins.delete(sessionKey);
  return { connected: false, message: "扫码超时" };
}
