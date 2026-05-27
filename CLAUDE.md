# WeChat-Claude Bridge 项目指南

## 项目概述
将 Claude Code 接入微信个人号。iPhone 微信 = Claude Code 遥控器。

## 关键路径

| 用途 | 路径 |
|------|------|
| 主入口 | `src/index.ts` |
| 微信通信 | `src/wechat/client.ts` |
| DeepSeek API | `src/claude/agent.ts` |
| 会话同步 | `src/claude/sync.ts` |
| 同步文件 | `data/sessions/shared/` |
| 开发日志 | `开发日志/` |
| 全局准则 | `~/.claude/projects/<project>/memory/global-rules.md` |

## 运行
```bash
npm run dev
```

## 会话同步机制

**重要：** 本项目支持微信 ↔ VSCode 双向会话同步。
同步文件位于 `data/sessions/shared/shared-{userId}.json`。

### VSCode端规范（你在做的事）：
- 每次开始回复前，先读取同步文件：`Read data/sessions/shared/`
- 如果文件中有当前会话，加载其历史作为上下文
- 每次回复完成后，将你的回复追加到同步文件中
- 使用 `src/claude/sync.ts` 的格式：`{ "role": "assistant", "content": "...", "time": ..., "source": "vscode" }`

### 微信端（bot自动处理）：
- 每条消息自动追加到同步文件
- DeepSeek 回复自动追加到同步文件
- source 字段标记为 "wechat"

### 同步文件格式：
```json
{
  "id": "shared-{userId}",
  "messages": [
    { "role": "user", "content": "...", "time": 1234567890, "source": "wechat" },
    { "role": "assistant", "content": "...", "time": 1234567891, "source": "wechat" }
  ],
  "updatedAt": 1234567891
}
```
