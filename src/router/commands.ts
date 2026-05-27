export function isCommand(text: string): boolean {
  return text.startsWith("/");
}

export function handleCommand(text: string): string {
  const parts = text.split(/\s+/);
  const cmdName = (parts[0]?.slice(1) ?? "").toLowerCase();
  const args = parts.slice(1).join(" ");

  switch (cmdName) {
    case "help":
      return [
        "可用命令:",
        "/help      - 显示此帮助",
        "/clear     - 清除会话，开始新对话",
        "/status    - 查看状态",
        "/voice on  - 开启语音回复",
        "/voice off - 关闭语音回复",
        "/perm      - 查看当前权限模式",
        "",
        "直接发送任何文字消息即可与 Claude 对话。",
        "Claude 需要执行操作时，会在微信里向你确认（Y/N）。",
      ].join("\n");

    case "clear":
      return "会话已清除。新对话已就绪。";

    case "status":
      return "状态正常 | 已接入 Claude Code | 权限模式: default";

    case "voice":
      if (args === "on") return "语音回复已开启（将在 Phase 3 实现）";
      if (args === "off") return "语音回复已关闭";
      return "用法: /voice on|off";

    case "perm":
      return [
        "当前权限模式: default",
        "操作（Bash/Write/Edit）需要你在微信里审批。",
      ].join("\n");

    default:
      return `未知命令: ${cmdName}。输入 /help 查看可用命令。`;
  }
}
