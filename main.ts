// Oathline — entry program for make.fun's
// "Make the best turn-based tactics game" bounty.
//
// The game itself is the static site in game/: four banner-knights
// cross the salt flats in speed-order activations, and allies who
// stand shoulder to shoulder swear a golden oathline that adds
// damage and softens hits. Brush gives cover, mesa tops give
// range, every strike shows an honest damage preview first, and
// three battles with boon drafts and a road map end the run.
//
// This program hands the entry in. It copies game/ and
// screenshots/ beside this file into the output directory and
// writes dossier.json there with the vendored make.fun library,
// which is what the judge reads: the screenshots first (the
// first by name is the cover, and ours is mid-battle gameplay,
// never a menu), then an outline of the source.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the game locally with any static server, or open
// game/index.html in Chrome. Add ?seed=N for a different run of
// hit rolls and boon drafts, ?shot=cover|ability|map for the
// staged screenshot states declared in shots.json.
//
// Revision note: the screenshot cap check below was tightened
// after the first local run so an oversized cover fails here,
// with its byte count, instead of at the grader.

import {
  cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');

function fail(message: string): never {
  throw new Error('Oathline entry: ' + message);
}

// The entry must be complete before it is handed in: a game with
// an index page, and exactly the three screenshots the judge
// will see, gameplay first.
if (!existsSync(join(gameDir, 'index.html'))) {
  fail('game/index.html is missing');
}
if (!existsSync(shotsDir)) {
  fail('screenshots/ is missing');
}
const screenshots = readdirSync(shotsDir)
  .filter((name) => /\.(png|jpe?g)$/i.test(name))
  .sort();
if (screenshots.length !== 3) {
  fail('expected 3 screenshots, found ' + screenshots.length);
}
for (const name of screenshots) {
  const size = statSync(join(shotsDir, name)).size;
  if (size === 0 || size > 262144) {
    fail('screenshot ' + name + ' is ' + size + ' bytes, outside the cap');
  }
}
if (!screenshots[0].startsWith('1-')) {
  fail('the cover screenshot must sort first and show gameplay');
}

mkdirSync(out, { recursive: true });
cpSync(gameDir, join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

// The scorer's caps for this competition: the dossier text
// budget, at most four screenshots of 256 KiB each, and the
// game tree limits. We ship three screenshots on purpose, so
// each one the judge sees is larger.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const dossier = buildDossier(out, caps);
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(
  'Oathline: game, ' + screenshots.length
  + ' screenshots and dossier (' + dossier.length
  + ' chars) written to ' + out,
);
