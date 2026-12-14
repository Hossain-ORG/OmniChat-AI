// PM2 process file. Start or reload with: pm2 startOrReload deploy/ecosystem.config.cjs --update-env
//
// One process only (fork mode): the comment reply queue (src/lib/comment-queue.ts) and the Meta
// page-picker store (src/lib/meta-pending.ts) live in memory, so a cluster would split them.
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
// deploy.sh builds into .next-a / .next-b in turn and writes the live one here,
// so a build never overwrites the folder the running server is reading.
let distDir = ".next";
try {
  distDir = fs.readFileSync(path.join(root, ".active-dist"), "utf8").trim() || ".next";
} catch {}

module.exports = {
  apps: [
    {
      name: "aialap",
      cwd: root,
      script: "node_modules/next/dist/bin/next",
      args: "start -H 127.0.0.1 -p 3000",
      exec_mode: "fork",
      instances: 1,
      env: {
        NODE_ENV: "production",
        NEXT_DIST_DIR: distDir,
      },
      // Give in-flight AI replies (run after the webhook response) time to finish on restart.
      kill_timeout: 20000,
      max_memory_restart: "1G",
      time: true,
    },
  ],
};
