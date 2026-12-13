// Regenerate the Oathline screenshots with headless Chrome:
// 1280x720 JPEGs of the game's own staged states
// (?shot=cover|ability|map), exactly as shots.json declares.
// Mid-battle gameplay is the cover shot; the title never leads.
//
// Run: node shoot.mjs
import puppeteer from '/home/hatch/workspace/ui-test/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  const file = join(here, 'game', path === '/' ? 'index.html' : path);
  try {
    const body = await readFile(file);
    const type = TYPES[file.slice(file.lastIndexOf('.'))] || 'application/octet-stream';
    res.writeHead(200, { 'content-type': type });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

const browser = await puppeteer.launch({
  executablePath: '/home/hatch/.cache/puppeteer/chrome-headless-shell/linux-155.0.8059.84/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
page.on('pageerror', (err) => console.error('PAGE ERROR:', err.message));
page.on('console', (msg) => {
  if (msg.type() === 'error') console.error('CONSOLE:', msg.text());
});

const shots = [
  ['1-cover.jpg', '?shot=cover&seed=7'],
  ['2-volley.jpg', '?shot=ability&seed=7'],
  ['3-road.jpg', '?shot=map&seed=7'],
];
for (const [name, query] of shots) {
  await page.goto('http://127.0.0.1:' + port + '/' + query, { waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 900));
  await page.screenshot({
    path: join(here, 'screenshots', name), type: 'jpeg', quality: 88,
  });
  console.log('shot', name);
}
await browser.close();
server.close();
