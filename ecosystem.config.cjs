module.exports = {
  apps: [{
    name: "wechat-bot",
    script: "node_modules/.bin/tsx.cmd",
    args: "src/index.ts",
    cwd: __dirname,
    autorestart: true,
    max_restarts: 10,
    restart_delay: 3000,
  }],
};
