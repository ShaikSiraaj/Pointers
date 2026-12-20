import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const port = 3210;
const vite = spawn(process.execPath, [
  "node_modules/vite/bin/vite.js",
  "dev",
  "--host",
  "127.0.0.1",
  "--port",
  String(port),
  "--bypass-lock",
], { stdio: "ignore", shell: false });

async function waitForServer(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return response;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Server did not start: ${url}`);
}

test("main public routes load through the running application", { timeout: 40_000 }, async () => {
  try {
    const home = await waitForServer(`http://127.0.0.1:${port}/`);
    const track = await fetch(`http://127.0.0.1:${port}/track`);
    assert.equal(home.status, 200);
    assert.equal(track.status, 200);
  } finally {
    vite.kill();
  }
});
