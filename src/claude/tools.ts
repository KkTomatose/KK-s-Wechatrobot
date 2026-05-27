import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { logger } from "../utils/logger.js";
import type { Config } from "../config/index.js";

const DANGER = [/\bsudo\b/, /\brm\s+-rf\s+\//, />\s*\/dev\/sda/, /\bchmod\s+.*777/, /\bcurl.*\|.*sh\b/, /\bwget.*\|.*sh\b/];

export function executeTool(name: string, input: Record<string, unknown>, config: Config): string {
  switch (name) {
    case "Bash": {
      const cmd = String(input.command ?? "");
      if (!cmd.trim()) return "No command";
      for (const p of DANGER) if (p.test(cmd)) return `BLOCKED: ${p}`;
      try {
        const r = execSync(cmd, { cwd: config.CLAUDE_WORK_DIR, timeout: 15000, maxBuffer: 512 * 1024, encoding: "utf-8", shell: "bash" });
        return r || "(ok)";
      } catch (e: unknown) {
        const err = e as { stdout?: string; stderr?: string; message?: string };
        return err.stdout || err.stderr || `Error: ${err.message}`;
      }
    }
    case "Read": {
      const fp = String(input.file_path ?? "");
      try { return fs.readFileSync(path.resolve(fp), "utf-8").substring(0, 8000); }
      catch (e) { return `Error: ${String(e)}`; }
    }
    case "Write": {
      const fp = path.resolve(String(input.file_path ?? ""));
      if (!fp.startsWith(path.resolve(config.CLAUDE_WORK_DIR))) return "Error: outside work dir";
      try { fs.mkdirSync(path.dirname(fp), { recursive: true }); fs.writeFileSync(fp, String(input.content ?? "")); return "Written."; }
      catch (e) { return `Error: ${String(e)}`; }
    }
    case "Glob": {
      try {
        const r = execSync(`ls -la ${String(input.pattern ?? "*")}`, { cwd: config.CLAUDE_WORK_DIR, timeout: 5000, encoding: "utf-8" });
        return r || "(empty)";
      } catch (e: unknown) { return `Error: ${(e as Error).message}`; }
    }
    case "Grep": {
      try {
        const r = execSync(`grep -rn "${String(input.pattern ?? "")}" "${String(input.path ?? ".")}" --include="*.ts" --include="*.js" --include="*.json" --include="*.md" | head -30`, { cwd: config.CLAUDE_WORK_DIR, timeout: 10000, encoding: "utf-8" });
        return r || "No matches";
      } catch { return "No matches"; }
    }
    default: return `Unknown tool: ${name}`;
  }
}
