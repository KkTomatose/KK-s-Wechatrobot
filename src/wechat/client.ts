/**
 * Direct iLink Bot HTTP client — no dependency on OpenClaw framework.
 *
 * API endpoints (all POST, all JSON):
 *   ilink/bot/get_bot_qrcode    — get QR code for login
 *   ilink/bot/get_qrcode_status — poll QR scan status
 *   ilink/bot/getupdates        — long-poll for new messages
 *   ilink/bot/sendmessage       — send a message
 *   ilink/bot/getuploadurl      — get CDN upload pre-signed URL
 *   ilink/bot/getconfig         — get account config (typing ticket etc.)
 *   ilink/bot/sendtyping        — send typing indicator
 *
 * Headers:
 *   Content-Type: application/json
 *   AuthorizationType: ilink_bot_token
 *   Authorization: Bearer <token>
 *   X-WECHAT-UIN: random uint32 base64
 *   iLink-App-Id: (from package.json)
 *   iLink-App-ClientVersion: (from version, encoded)
 */
import crypto from "node:crypto";

// ── Config ──────────────────────────────────────────────────────────
const FIXED_BASE_URL = "https://ilinkai.weixin.qq.com";
const DEFAULT_LONG_POLL_TIMEOUT_MS = 35_000;
const DEFAULT_API_TIMEOUT_MS = 15_000;
const DEFAULT_CONFIG_TIMEOUT_MS = 10_000;

// ── Header helpers ──────────────────────────────────────────────────

function randomWechatUin(): string {
  const uint32 = crypto.randomBytes(4).readUInt32BE(0);
  return Buffer.from(String(uint32), "utf-8").toString("base64");
}

function buildHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    AuthorizationType: "ilink_bot_token",
    "X-WECHAT-UIN": randomWechatUin(),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

// ── HTTP wrappers ───────────────────────────────────────────────────

async function apiGet(
  endpoint: string,
  timeoutMs: number = DEFAULT_LONG_POLL_TIMEOUT_MS,
): Promise<string> {
  const url = new URL(endpoint, FIXED_BASE_URL);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers: buildHeaders(),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`GET ${endpoint} ${res.status}: ${body}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function apiPost(
  endpoint: string,
  body: Record<string, unknown>,
  token?: string,
  timeoutMs: number = DEFAULT_API_TIMEOUT_MS,
): Promise<string> {
  const url = new URL(endpoint, FIXED_BASE_URL);
  const controller = new AbortController();
  const timer =
    timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : undefined;

  try {
    const res = await fetch(url.toString(), {
      method: "POST",
      headers: buildHeaders(token),
      body: JSON.stringify(body),
      signal: timeoutMs > 0 ? controller.signal : undefined,
    });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`POST ${endpoint} ${res.status}: ${errBody}`);
    }
    return await res.text();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ── QR Login ────────────────────────────────────────────────────────

export interface QRCodeResponse {
  qrcode: string;
  qrcode_img_content: string;
}

export async function fetchQRCode(botType = "3"): Promise<QRCodeResponse> {
  const raw = await apiPost(
    `ilink/bot/get_bot_qrcode?bot_type=${encodeURIComponent(botType)}`,
    { local_token_list: [] },
  );
  return JSON.parse(raw) as QRCodeResponse;
}

export interface QRStatusResponse {
  status: string;
  bot_token?: string;
  ilink_bot_id?: string;
  baseurl?: string;
  ilink_user_id?: string;
  redirect_host?: string;
}

export async function pollQRStatus(
  qrcode: string,
  verifyCode?: string,
): Promise<QRStatusResponse> {
  let endpoint = `ilink/bot/get_qrcode_status?qrcode=${encodeURIComponent(qrcode)}`;
  if (verifyCode) {
    endpoint += `&verify_code=${encodeURIComponent(verifyCode)}`;
  }
  try {
    const raw = await apiGet(endpoint, DEFAULT_LONG_POLL_TIMEOUT_MS);
    return JSON.parse(raw) as QRStatusResponse;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { status: "wait" };
    }
    return { status: "wait" };
  }
}

// ── Messenger ───────────────────────────────────────────────────────

export async function getUpdates(
  token: string,
  cursor: string,
  timeoutMs = DEFAULT_LONG_POLL_TIMEOUT_MS,
): Promise<{
  ret?: number;
  errcode?: number;
  errmsg?: string;
  msgs?: WeixinMsg[];
  get_updates_buf?: string;
  longpolling_timeout_ms?: number;
}> {
  try {
    const raw = await apiPost(
      "ilink/bot/getupdates",
      { get_updates_buf: cursor },
      token,
      timeoutMs,
    );
    return JSON.parse(raw);
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ret: 0, msgs: [], get_updates_buf: cursor };
    }
    throw err;
  }
}

export async function sendMessage(
  token: string,
  msg: WeixinMsg,
): Promise<void> {
  await apiPost("ilink/bot/sendmessage", { msg }, token, DEFAULT_API_TIMEOUT_MS);
}

// ── Types (subset needed by client) ─────────────────────────────────

export interface WeixinMsg {
  to_user_id?: string;
  from_user_id?: string;
  client_id?: string;
  message_id?: number;
  session_id?: string;
  message_type?: number; // 1=USER, 2=BOT
  message_state?: number; // 0=NEW, 1=GENERATING, 2=FINISH
  item_list?: MsgItem[];
  context_token?: string;
}

export interface MsgItem {
  type?: number; // 1=TEXT, 2=IMAGE, 3=VOICE, 4=FILE, 5=VIDEO
  text_item?: { text?: string };
  image_item?: ImageItem;
  voice_item?: VoiceItem;
  file_item?: FileItem;
  video_item?: VideoItem;
}

export interface ImageItem {
  media?: CDNMedia;
  thumb_media?: CDNMedia;
  aeskey?: string;
}

export interface VoiceItem {
  media?: CDNMedia;
  encode_type?: number;
  bits_per_sample?: number;
  sample_rate?: number;
  playtime?: number;
  text?: string;
}

export interface FileItem {
  media?: CDNMedia;
  file_name?: string;
  md5?: string;
  len?: string;
}

export interface VideoItem {
  media?: CDNMedia;
  thumb_media?: CDNMedia;
  play_length?: number;
}

export interface CDNMedia {
  encrypt_query_param?: string;
  aes_key?: string;
  full_url?: string;
}

// ── AES-128-ECB for CDN ────────────────────────────────────────────

export function encryptAesEcb(data: Buffer, key: Buffer): Buffer {
  const cipher = crypto.createCipheriv("aes-128-ecb", key, null);
  return Buffer.concat([cipher.update(data), cipher.final()]);
}

// ── Voice Upload ────────────────────────────────────────────────────

export async function getUploadUrl(
  token: string,
  mediaType: number, // 4 = VOICE
  fileSize: number,
  aesKey: string,
): Promise<{ uploadUrl: string }> {
  const raw = await apiPost("ilink/bot/getuploadurl", {
    media_type: mediaType,
    rawsize: fileSize,
    filesize: fileSize,
    aeskey: aesKey,
  }, token);
  const data = JSON.parse(raw);
  return { uploadUrl: data.upload_full_url || data.upload_param || "" };
}

export async function uploadToCdn(uploadUrl: string, encryptedData: Buffer): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(uploadUrl, {
      method: "PUT",
      body: new Uint8Array(encryptedData),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Upload failed: ${res.status}`);
    }
  } finally {
    clearTimeout(timer);
  }
}
