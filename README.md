# WeChat-Claude Bridge

iPhone 微信 = Claude 电脑遥控器。在微信上发文字、语音、说"小洁"，直接控制电脑上的 Claude 干活。

## 功能

- 微信文字聊天（DeepSeek API）
- 语音输入（微信自动转写）
- 语音输出（Windows TTS → 语音消息）
- 小洁遥控（说"小洁"触发电脑端执行任务）
- VSCode 双向会话同步
- pm2 守护进程

## 快速开始

```bash
npm install
npm run dev    # 扫码登录微信
```

生产环境：

```bash
pm2 start ecosystem.config.cjs
pm2 save
```

## 项目结构

```
src/
  wechat/     iLink Bot API（微信通信）
  claude/     DeepSeek API + 小洁执行
  router/     消息路由
  config/     配置
  utils/      日志
scripts/
  launcher.cjs    pm2 启动器
  watch-sync.cjs  终端实时监控
  executor.cjs    小洁任务执行（备用）
  tts.cjs/ps1     Windows 语音合成
```

## 配置

复制 `CLAUDE.md` 中的环境变量到 `.env`，填入 DeepSeek API key。
