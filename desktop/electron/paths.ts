import os from "node:os"
import path from "node:path"

/** Everything ClickBuddy keeps lives in this one folder: delete it and it's all gone. */
export const HOME_DIR = process.env.CLICKBUDDY_HOME ?? path.join(os.homedir(), ".clickbuddy")
