// 微信对话实时监控 — 在 VSCode 终端运行: node scripts/watch-sync.js
const fs = require("fs");
const path = require("path");

// Auto-detect the sync file (first shared-*.json in directory)
const sharedDir = path.resolve(__dirname, "../data/sessions/shared");
let SYNC_FILE = "";
try {
  const files = fs.readdirSync(sharedDir).filter(f => f.startsWith("shared-") && f.endsWith(".json"));
  if (files.length > 0) SYNC_FILE = path.join(sharedDir, files[0]);
} catch(e) {}
if (!SYNC_FILE) { console.error("找不到同步文件，请先启动bot"); process.exit(1); }
const MARKER_FILE = path.resolve(
  __dirname,
  "../data/sessions/shared/last-watch.txt",
);

let lastTime = 0;
try { lastTime = parseInt(fs.readFileSync(MARKER_FILE, "utf-8")) || 0; } catch {}

function saveMarker(t) {
  fs.mkdirSync(path.dirname(MARKER_FILE), { recursive: true });
  fs.writeFileSync(MARKER_FILE, String(t), "utf-8");
}

function check() {
  let session;
  try { session = JSON.parse(fs.readFileSync(SYNC_FILE, "utf-8")); } catch { return; }

  const news = session.messages.filter(
    (m) => m.time > lastTime && m.source === "wechat",
  );
  if (news.length === 0) return;

  let maxTime = lastTime;
  for (const m of news) {
    const role = m.role === "user" ? "🧑 你" : "🤖 bot";
    const time = new Date(m.time).toLocaleTimeString("zh-CN");
    console.log(`\n${role}  [${time}]`);
    console.log(m.content.substring(0, 300));
    console.log("─".repeat(40));
    if (m.time > maxTime) maxTime = m.time;
  }
  lastTime = maxTime;
  saveMarker(maxTime);
}

console.log("=== 微信对话监控 (每3秒刷新) ===\n");
setInterval(check, 3000);
check();
