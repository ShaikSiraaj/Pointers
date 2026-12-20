import { copyFile, access } from "node:fs/promises";
import { spawn } from "node:child_process";

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

if (!(await exists(".env"))) await copyFile("feedback360.env.example", ".env");

const command = process.platform === "win32" ? "npm.cmd" : "npm";
const install = spawn(command, ["ci"], { stdio: "inherit", shell: false });
install.on("exit", (code) => {
  if (code !== 0) {
    process.exitCode = code || 1;
    return;
  }
  const dev = spawn(command, ["run", "dev", "--", "--host", "127.0.0.1"], { stdio: "inherit", shell: false });
  dev.on("exit", (devCode) => {
    if (devCode) process.exitCode = devCode;
  });
});
