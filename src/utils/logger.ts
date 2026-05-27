import pino from "pino";
import { getConfig } from "../config/index.js";

let _logger: pino.Logger | null = null;

export function getLogger(): pino.Logger {
  if (_logger) return _logger;
  const config = getConfig();
  _logger = pino({
    level: config.LOG_LEVEL,
    transport: {
      target: "pino/file",
      options: { destination: 1 },
    },
  });
  return _logger;
}

export const logger = {
  get debug() { return getLogger().debug.bind(getLogger()); },
  get info() { return getLogger().info.bind(getLogger()); },
  get warn() { return getLogger().warn.bind(getLogger()); },
  get error() { return getLogger().error.bind(getLogger()); },
};
