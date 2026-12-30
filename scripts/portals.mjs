import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
if (existsSync(".env")) process.loadEnvFile(".env");
const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const cmd = process.argv[2];
const children = ["doctor", "patient"].map((role, i) =>
  spawn(
    process.execPath,
    [
      next,
      cmd,
      ...(cmd === "dev" ? ["--webpack"] : []),
      "-p",
      i ? "8000" : "5000",
    ],
    { cwd: role + "-portal", stdio: "inherit" },
  ),
);
let closing = false;
function stop(code) {
  if (closing) return;
  closing = true;
  process.exitCode = code;
  for (const child of children) child.kill("SIGTERM");
}
children.forEach((c) => c.on("exit", (code) => stop(code ?? 1)));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => stop(0));
