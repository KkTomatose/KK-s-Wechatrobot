// pm2 launcher — spawns tsx to run the bot
const { spawn } = require("child_process");
const path = require("path");

const cwd = path.resolve(__dirname, "..");
const node = process.execPath;

const tsxBin = path.join(cwd, "node_modules", ".bin", "tsx.cmd");
const entry = path.join(cwd, "src", "index.ts");

const child = spawn(tsxBin, [entry], {
  cwd,
  stdio: "inherit",
  shell: true,
  env: { ...process.env },
});

child.on("exit", (code) => {
  process.exit(code || 0);
});
