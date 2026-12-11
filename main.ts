// Hand-in program for "When the Mountain Calls".
// Node 22, standard library only: copy the static game and its real screenshots beside this
// file to the platform's output directory, then write dossier.json with make.fun's vendored
// library, unmodified. Nothing here touches the network.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });

// game/: the playable game, exactly the static files the browser loads.
const gameDir = join(here, 'game');
if (!existsSync(gameDir)) {
  console.error('main.ts: game/ is missing beside main.ts');
  process.exit(1);
}
cpSync(gameDir, join(out, 'game'), { recursive: true, force: true });

// screenshots/: the real renders the cover and the judge's sheet show.
const shotsDir = join(here, 'screenshots');
const shotsOut = join(out, 'screenshots');
mkdirSync(shotsOut, { recursive: true });
if (existsSync(shotsDir)) {
  cpSync(shotsDir, shotsOut, { recursive: true, force: true });
}

// dossier.json: what the judge reads. The gate rebuilds it with the same library, so it must
// be byte for byte what buildDossier writes here.
const dossier = buildDossier(out, caps);
writeFileSync(join(out, 'dossier.json'), dossier);

// Small receipt for a local run (the platform only reads /output).
const images = existsSync(shotsOut)
  ? (await import('node:fs')).readdirSync(shotsOut).filter((f) => !f.startsWith('.'))
  : [];
console.log(`handed in: game/ + ${images.length} screenshot(s) + dossier.json (${dossier.length} bytes)`);
