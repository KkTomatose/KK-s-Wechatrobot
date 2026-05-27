# WeChat-Claude Bridge

**核心能力：在微信上用语音跟 AI Agent 交流，直接控制电脑干活。**

像微信语音聊天一样说话，AI 就能听懂并执行任务——读代码、写文件、跑命令、搜项目。全程语音交互，不用打字。

## 为什么选这个

- **无需魔法上网**：DeepSeek API 国内直连，零延迟
- **本地部署**：跑在自己 Windows 电脑上，数据不出门
- **微信原生体验**：就是微信聊天，不需要装任何 App
- **轻量**：整个项目 47MB，运行时内存 ~100MB
- **免费**：DeepSeek API 免费额度够用，Edge TTS 免费

## 功能

| 功能 | 说明 |
|------|------|
| 文字聊天 | DeepSeek API，秒级响应 |
| 语音输入 | 微信自动转写，无需额外 STT |
| 语音输出 | Windows 自带 TTS → 语音消息回复 |
| 小洁遥控 | 说"小洁 XX"触发电脑端执行命令 |
| 会话同步 | 微信 ↔ VSCode 双向同步 |
| 崩溃自愈 | pm2 守护，崩溃自动重启 |

## 快速开始

### 1. 准备 DeepSeek API Key

注册 [DeepSeek 开放平台](https://platform.deepseek.com/)，获取 API Key。

### 2. 配置

```bash
git clone <this-repo>
cd KK-s-Wechatrobot
npm install
cp .env.example .env
# 编辑 .env，填入 DeepSeek API Key
```

或者在 `~/.claude/settings.json` 中添加：

```json
{
  "env": {
    "ANTHROPIC_AUTH_TOKEN": "sk-your-deepseek-key",
    "ANTHROPIC_BASE_URL": "https://api.deepseek.com/anthropic",
    "ANTHROPIC_MODEL": "deepseek-v4-pro"
  }
}
```

### 3. 启动

```bash
npm run dev    # 终端扫码登录微信
```

### 4. 生产环境

```bash
npm install -g pm2
pm2 start ecosystem.config.cjs
pm2 save
```

## 使用

- **聊天**：微信上给 bot 发消息，DeepSeek 自动回复
- **语音输入**：发微信语音，自动转文字后回复
- **语音输出**：发 `/voice on` 开启语音回复
- **遥控电脑**：发 `小洁 帮我看看开发日志`，bot 自动执行
- **终端监控**：`node scripts/watch-sync.cjs` 实时看聊天记录

## 项目结构

```
src/
  wechat/     iLink Bot API（微信通信）
  claude/     DeepSeek API + 小洁遥控
  router/     消息路由
scripts/
  launcher.cjs     pm2 启动器
  watch-sync.cjs   终端实时监控
  tts.cjs/ps1      Windows 语音合成
```

## 技术栈

Node.js 25 + TypeScript ESM + iLink Bot API + DeepSeek + pm2 + Windows TTS
