import "dotenv/config";
import { z } from "zod";

const configSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  CLAUDE_MODEL: z.string().default("claude-sonnet-4-20250514"),
  CLAUDE_WORK_DIR: z.string().default(process.cwd()),

  ILINK_BASE_URL: z.string().default("https://ilinkai.weixin.qq.com"),
  WECHAT_BOT_TOKEN: z.string().optional(),
  WECHAT_UIN: z.string().optional(),

  PERMISSION_MODE: z.enum(["default", "acceptEdits", "plan"]).default("default"),
  APPROVAL_TIMEOUT_MS: z.coerce.number().default(120000),
  DISALLOWED_TOOLS: z.string().default("Bash(sudo *),Bash(rm -rf *)"),

  VOICE_ENABLED: z.coerce.boolean().default(true),
  VOICE_RESPONSE_ENABLED: z.coerce.boolean().default(true),
  WHISPER_MODEL_PATH: z.string().default("./data/models/ggml-small.bin"),
  WHISPER_LANGUAGE: z.string().default("zh"),
  TTS_VOICE: z.string().default("zh-CN-XiaoxiaoNeural"),
  TTS_RATE: z.string().default("+5%"),

  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  DATA_DIR: z.string().default("./data"),
  TEMP_DIR: z.string().default("./data/temp"),
  MAX_SESSION_IDLE_MS: z.coerce.number().default(3600000),
});

export type Config = z.output<typeof configSchema>;

let _config: Config | null = null;

export function loadConfig(): Config {
  if (_config) return _config;
  _config = configSchema.parse(process.env);
  return _config;
}

export function getConfig(): Config {
  if (!_config) return loadConfig();
  return _config;
}
