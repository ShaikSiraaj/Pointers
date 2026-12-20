import { spawn } from "node:child_process";

const minimumLineCoverage = 60;
const child = spawn(process.execPath, ["--experimental-test-coverage", "--test", "test/*.test.mjs"], {
  stdio: ["ignore", "pipe", "inherit"],
  shell: false,
});

let output = "";
child.stdout.setEncoding("utf8");
child.stdout.on("data", (chunk) => {
  output += chunk;
  process.stdout.write(chunk);
});

child.on("close", (code) => {
  const allFiles = output.match(/# all files\s*\|\s*([\d.]+)\s*\|/);
  const lineCoverage = allFiles ? Number(allFiles[1]) : Number.NaN;
  if (!Number.isFinite(lineCoverage)) {
    console.error("Could not parse overall line coverage.");
    process.exitCode = code || 1;
    return;
  }
  console.log(`Overall line coverage: ${lineCoverage.toFixed(2)}% (minimum ${minimumLineCoverage}%)`);
  if (code !== 0 || lineCoverage < minimumLineCoverage) process.exitCode = 1;
});
