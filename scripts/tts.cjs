// Edge TTS — 文字转语音，输出MP3
// 用法: node scripts/tts.cjs "要转换的文字" output.mp3
const https = require("https");
const http = require("http");
const fs = require("fs");

const text = process.argv[2];
const outputPath = process.argv[3] || "output.mp3";

if (!text) { console.log("用法: node tts.cjs <文字> [输出文件]"); process.exit(1); }
if (text.length > 500) { console.log("文字过长，截断到500字符"); }

// Edge TTS 免费语音合成
const VOICE = "zh-CN-XiaoxiaoNeural";
const RATE = "+5%";

async function synthesize() {
  // 1. 创建SSML
  const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="zh-CN">
    <voice name="${VOICE}">
      <prosody rate="${RATE}">
        ${text.substring(0, 500).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}
      </prosody>
    </voice>
  </speak>`;

  // Edge TTS (free, no auth required for basic usage)
  const postData = ssml;

  return new Promise((resolve, reject) => {
    const req = https.request(
      "https://eastus.tts.speech.microsoft.com/cognitiveservices/v1",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/ssml+xml",
          "X-Microsoft-OutputFormat": "audio-16khz-128kbitrate-mono-mp3",
          "User-Agent": "Mozilla/5.0",
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          if (res.statusCode === 200) {
            const buf = Buffer.concat(chunks);
            fs.writeFileSync(outputPath, buf);
            console.log(JSON.stringify({ success: true, file: outputPath, size: buf.length }));
            resolve();
          } else {
            console.log(JSON.stringify({ success: false, error: `HTTP ${res.statusCode}` }));
            resolve();
          }
        });
      },
    );
    req.on("error", (e) => {
      console.log(JSON.stringify({ success: false, error: e.message }));
      resolve();
    });
    req.write(postData);
    req.end();
  });
}

synthesize();
