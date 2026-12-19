// Hand-in program for Sky Courier: Ring Run.
// Copies game/ and screenshots/ from this repository into the output
// directory and writes dossier.json with the kit's buildDossier, so
// the sealed gate can rebuild the same bytes and compare them.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

// Start from a clean output tree so two runs write identical bytes
// and no stale file from an earlier run can sneak into the dossier.
for (const name of ["game", "screenshots", "dossier.json"]) {
  rmSync(join(outputDir, name), { recursive: true, force: true });
}
mkdirSync(outputDir, { recursive: true });

cpSync(join(repoRoot, "game"), join(outputDir, "game"), { recursive: true });
cpSync(join(repoRoot, "screenshots"), join(outputDir, "screenshots"), { recursive: true });

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, "dossier.json"), dossier);

console.log(`Sky Courier dossier written: ${dossier.length} bytes`);
