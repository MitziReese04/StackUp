// Post-process generated TS bindings so bundlers (Turbopack) can resolve them:
// drop the ESM ".js" suffix from relative imports ("./types.js" -> "./types").
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
for (const f of readdirSync(dir).filter((x) => x.endsWith(".ts"))) {
  const p = join(dir, f);
  const src = readFileSync(p, "utf8");
  writeFileSync(p, src.replace(/(from\s+['"]\.\/[\w-]+)\.js(['"])/g, "$1$2"));
}
