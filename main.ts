// The Ninth Bell — entrypoint (Node 22, plain JavaScript, standard library
// only). The game is the static site under game/: open game/index.html in a
// desktop browser and it plays offline with keyboard and mouse. This
// program hands the entry in — it copies game/ and screenshots/ from
// beside this file into the output directory and writes dossier.json
// there, the summary the judge reads, using the vendored make.fun library.
//
// Local run:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally:
//   node serve.ts   then open http://localhost:8080

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: at most 4 screenshots of 256 KiB each, a bounded
// game/ tree, and a dossier text budget. Only text_max_bytes shapes the
// bytes; the rest refuse an entry the scorer would refuse anyway.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('The Ninth Bell: game/, screenshots/ and dossier.json written to ' + out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('main.ts: no dossier.json written: ' + err.message);
  console.error('Check screenshots/ holds 3-4 PNG/JPEG files under 256 KiB each,');
  console.error('and that game/index.html exists with every asset under game/.');
  process.exitCode = 1;
}
