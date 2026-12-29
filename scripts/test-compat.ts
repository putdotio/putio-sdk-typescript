import { run } from "./compat-support.ts";

for (const target of ["node", "browser", "bun"]) {
  await run(process.execPath, [`./scripts/test-compat-${target}.ts`, ...process.argv.slice(2)], {
    cwd: process.cwd(),
  });
}
