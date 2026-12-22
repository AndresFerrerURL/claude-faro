import os from "node:os";
import path from "node:path";

const home = os.homedir(), env = process.env;
const support = {
  darwin: path.join(home, "Library", "Application Support"),
  win32: env.APPDATA ?? path.join(home, "AppData", "Roaming")
}[process.platform] ?? env.XDG_CONFIG_HOME ?? path.join(home, ".config");

/** `FARO_DATA` and `CLAUDE_CONFIG_DIR` let you try things without touching your own data. */
export function standardPaths() {
  const data = env.FARO_DATA ?? path.join(support, "Faro");
  return {
    claude: env.CLAUDE_CONFIG_DIR ?? path.join(home, ".claude"),
    desktop: path.join(support, "Claude", "claude-code-sessions"),
    data,
    config: path.join(data, "config.json"),
    requests: path.join(data, "requests")
  };
}
