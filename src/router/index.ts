import type { WeixinMsg, MsgItem } from "../wechat/client.js";
import { sendTextMessage, sendVoiceReply } from "../wechat/sender.js";
import { logger } from "../utils/logger.js";
import { handleCommand, isCommand } from "./commands.js";
import { chat } from "../claude/agent.js";
import { getOrCreateSessionId } from "../claude/sync.js";
import { isRemoteCommand, enqueueTask } from "../claude/remote.js";

let voiceEnabled = false;

export async function routeMessage(msg: WeixinMsg): Promise<void> {
  const userId = msg.from_user_id;
  if (!userId) return;
  for (const item of msg.item_list ?? []) {
    await routeItem(item, userId, msg.context_token);
  }
}

async function routeItem(item: MsgItem, userId: string, contextToken?: string): Promise<void> {
  const text = item.text_item?.text?.trim() ?? "";
  const isVoice = item.type === 3 && item.voice_item;
  const transcribed = item.voice_item?.text?.trim() ?? "";

  if (item.type !== 1 && !isVoice && item.type !== 2) return;

  // Image
  if (item.type === 2) {
    await sendTextMessage(userId, "[图片] 暂不支持", contextToken);
    return;
  }

  // Determine prompt
  const prompt = isVoice ? `[语音]${transcribed}` : text;
  if (!prompt) return;

  logger.info(`${isVoice ? "语音" : "文字"}: ${prompt.substring(0, 80)}`);

  // Voice toggle
  if (prompt === "/voice on") { voiceEnabled = true; await sendTextMessage(userId, "语音回复已开启。发语音给你回语音，发文字回文字。", contextToken); return; }
  if (prompt === "/voice off") { voiceEnabled = false; await sendTextMessage(userId, "语音回复已关闭", contextToken); return; }

  // 小洁 — enqueue (容错同音字)
  if (isRemoteCommand(prompt)) {
    // Remove trigger word(s) from task
    const triggers = ["小洁", "小杰", "小姐", "小节", "小结", "晓洁"];
    let task = prompt;
    for (const t of triggers) {
      task = task.replace(t, "").trim();
    }
    if (!task) task = prompt;
    enqueueTask(task, Date.now());
    await sendTextMessage(userId, `收到，小洁正在处理: "${task}"`, contextToken);
    return;
  }

  // Commands
  if (isCommand(prompt)) {
    await sendTextMessage(userId, handleCommand(prompt), contextToken);
    return;
  }

  // Chat
  const sessionId = getOrCreateSessionId(userId);
  try {
    const { text: reply } = await chat(userId, prompt, sessionId);
    const finalReply = reply || "(无回复)";

    // Voice in → voice out. Text in → text out (unless /voice on)
    const shouldVoice = isVoice || voiceEnabled;
    if (shouldVoice) {
      await sendTextMessage(userId, finalReply, contextToken);
      sendVoiceReply(userId, finalReply, contextToken).catch(() => {});
    } else {
      await sendTextMessage(userId, finalReply, contextToken);
    }
  } catch (err) {
    logger.error(`出错: ${String(err)}`);
    await sendTextMessage(userId, `出错: ${String(err)}`, contextToken);
  }
}
