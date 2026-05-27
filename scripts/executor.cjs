// 小洁执行器 — bot 调用此脚本来执行电脑端任务
// 用法: node scripts/executor.cjs "<任务描述>"
// 输出: JSON { success: true, result: "..." }

const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const WORK_DIR = path.resolve(__dirname, "..");
const RESULT_FILE = path.join(WORK_DIR, "data/sessions/shared/xiaojie-result.json");

const task = process.argv[2];
if (!task) {
  console.log(JSON.stringify({ success: false, result: "没有收到任务" }));
  process.exit(1);
}

function run(cmd) {
  try {
    const r = execSync(cmd, { cwd: WORK_DIR, timeout: 30000, maxBuffer: 1024 * 1024, encoding: "utf-8", shell: "bash" });
    return r || "(完成)";
  } catch (e) {
    return e.stdout || e.stderr || `错误: ${e.message}`;
  }
}

function readFile(fp) {
  try { return fs.readFileSync(path.resolve(WORK_DIR, fp), "utf-8").substring(0, 4000); }
  catch (e) { return `无法读取: ${e.message}`; }
}

// Analyze the task and execute appropriate commands
let result = "";

const lower = task.toLowerCase();

if (lower.includes("开发日志") || lower.includes("日志")) {
  result = "📋 开发日志:\n\n" + readFile("开发日志/2026-05-25.md");
} else if (lower.includes("目录") || lower.includes("文件结构") || lower.includes("项目结构")) {
  result = "📁 项目结构:\n" + run('ls -la');
} else if (lower.includes("package.json") || lower.includes("依赖")) {
  result = "📦 package.json:\n" + readFile("package.json");
} else if (lower.includes("状态") || lower.includes("git")) {
  result = "📊 项目状态:\n" + run("git status 2>/dev/null || echo '不是git仓库'");
} else if (lower.includes("编译") || lower.includes("tsc") || lower.includes("检查")) {
  result = "🔨 TypeScript编译:\n" + run("npx tsc --noEmit 2>&1");
} else if (lower.includes("代码") || lower.includes("源码") || lower.includes("src")) {
  result = "📂 src/ 目录:\n" + run('ls -la src/ && echo "---" && ls -la src/*/');
} else if (lower.includes("env") || lower.includes("配置")) {
  result = "⚙️ 配置:\n" + readFile(".env").replace(/=.*/g, "=***");
} else {
  // Default: generic response for unrecognized tasks
  result = "收到任务: " + task + "\n\n可用的命令: 开发日志、目录、package.json、状态、编译、代码、配置";
}

// Save result for VSCode sync
fs.mkdirSync(path.dirname(RESULT_FILE), { recursive: true });
fs.writeFileSync(RESULT_FILE, JSON.stringify({
  task,
  result,
  time: Date.now(),
}, null, 2), "utf-8");

// Write to sync file for WeChat bot to pick up
const SYNC_FILE = path.join(WORK_DIR, "data/sessions/shared", (process.env.WECHAT_USER_ID || "shared-user") + ".json");
try {
  if (fs.existsSync(SYNC_FILE)) {
    const sync = JSON.parse(fs.readFileSync(SYNC_FILE, "utf-8"));
    sync.messages.push({
      role: "assistant",
      content: `[小洁执行结果]\n${result}`,
      time: Date.now(),
      source: "wechat",
    });
    sync.updatedAt = Date.now();
    fs.writeFileSync(SYNC_FILE, JSON.stringify(sync, null, 2), "utf-8");
  }
} catch (e) { /* ignore */ }

console.log(JSON.stringify({ success: true, result }));
