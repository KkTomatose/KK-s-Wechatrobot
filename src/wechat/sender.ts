import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { sendMessage as apiSendMessage, getUploadUrl, uploadToCdn, encryptAesEcb } from "./client.js";
import type { WeixinMsg, CDNMedia } from "./client.js";
import { getBotToken } from "./auth.js";
import { logger } from "../utils/logger.js";

function generateClientId(): string {
  return `wechat-claude-${crypto.randomUUID()}`;
}

export async function sendTextMessage(
  toUserId: string,
  text: string,
  contextToken?: string,
): Promise<void> {
  const token = getBotToken();
  if (!token) throw new Error("未登录");

  const msg: WeixinMsg = {
    to_user_id: toUserId,
    client_id: generateClientId(),
    message_type: 2,
    message_state: 2,
    ...(contextToken ? { context_token: contextToken } : {}),
    item_list: [{ type: 1, text_item: { text } }],
  };

  logger.info(`发送到 ${toUserId}: ${text.substring(0, 50)}`);
  await apiSendMessage(token, msg);
  logger.info(`发送成功`);
}

/** Full voice pipeline: TTS → encrypt → upload → send */
export async function sendVoiceReply(
  toUserId: string,
  text: string,
  contextToken?: string,
): Promise<boolean> {
  const token = getBotToken();
  if (!token) return false;

  const tempDir = path.resolve("data/temp");
  fs.mkdirSync(tempDir, { recursive: true });
  const wavPath = path.join(tempDir, `tts-${Date.now()}.wav`);

  try {
    // 1. Generate WAV via Windows TTS
    const psScript = path.resolve("scripts/tts.ps1");
    execSync(`powershell -ExecutionPolicy Bypass -File "${psScript}" -text "${text.replace(/"/g, '\\"')}" -output "${wavPath}"`, {
      timeout: 15000,
    });

    if (!fs.existsSync(wavPath)) return false;
    const wavBuf = fs.readFileSync(wavPath);
    const playtime = Math.round((wavBuf.length - 44) / 32000 * 1000); // rough estimate: 16kHz 16bit mono

    // 2. Encrypt with AES-128-ECB
    const aesKey = crypto.randomBytes(16);
    const encrypted = encryptAesEcb(wavBuf, aesKey);

    // 3. Upload to CDN
    const { uploadUrl } = await getUploadUrl(token, 4, encrypted.length, aesKey.toString("base64"));
    if (!uploadUrl) { fs.unlinkSync(wavPath); return false; }
    await uploadToCdn(uploadUrl, encrypted);

    // 4. Build CDN reference and send
    // The encrypt_query_param is derived from the upload response
    const media: CDNMedia = {
      encrypt_query_param: uploadUrl.split("/").pop() || "",
      aes_key: aesKey.toString("base64"),
    };

    const msg: WeixinMsg = {
      to_user_id: toUserId,
      client_id: generateClientId(),
      message_type: 2,
      message_state: 2,
      ...(contextToken ? { context_token: contextToken } : {}),
      item_list: [{
        type: 3,
        voice_item: {
          media,
          encode_type: 1, // PCM
          bits_per_sample: 16,
          sample_rate: 16000,
          playtime,
        },
      }],
    };

    await apiSendMessage(token, msg);
    logger.info(`语音发送成功, ${playtime}ms`);
    return true;
  } catch (err) {
    logger.error(`语音发送失败: ${String(err)}`);
    return false;
  } finally {
    try { if (fs.existsSync(wavPath)) fs.unlinkSync(wavPath); } catch { /* */ }
  }
}

