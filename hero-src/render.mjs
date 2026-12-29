// Renders hero.html, build.html and tools.html to animated images in ../assets.
// Needs ffmpeg and Chrome. Run: npm install && npm run build
import { createServer } from 'node:http';
import { readFile, mkdir, rm, copyFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const modules = process.env.MODULES ?? path.join(here, 'node_modules');
const assets = path.join(here, '..', 'assets');
const frames = path.join(tmpdir(), 'profile-hero-frames');
const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const PAGES = [
  { name: 'hero', height: 560, count: 160, fps: 20 },
  { name: 'build', height: 840, count: 128, fps: 16 },
  { name: 'tools', height: 260, count: 240, fps: 20 },
];

const server = createServer(async (req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const file = url.startsWith('/nm/') ? path.join(modules, url.slice(4)) : path.join(here, url.slice(1));
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0);

await mkdir(assets, { recursive: true });
const browser = await puppeteer.launch({ executablePath: chrome, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

for (const { name, height, count, fps } of PAGES) {
  await rm(frames, { recursive: true, force: true });
  await mkdir(frames, { recursive: true });
  const page = await browser.newPage();
  page.on('pageerror', e => console.error(e.message));
  await page.setViewport({ width: 1200, height });
  await page.goto(`http://localhost:${server.address().port}/${name}.html`);
  await page.waitForFunction('window.ready', { timeout: 60000 });
  for (let i = 0; i < count; i++) {
    await page.evaluate(p => window.draw(p), i / count);
    await page.screenshot({ path: path.join(frames, `${String(i).padStart(3, '0')}.png`) });
  }
  await page.close();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(frames, '%03d.png'),
    '-c:v', 'libwebp_anim', '-quality', '82', '-compression_level', '5', '-loop', '0', path.join(assets, `${name}.webp`)]);
  await copyFile(path.join(frames, '000.png'), path.join(tmpdir(), `${name}-first.png`));
  console.log(`Wrote assets/${name}.webp`);
}
// Still pieces: the intro panel and the two link buttons.
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 800 });
await page.goto(`http://localhost:${server.address().port}/static.html`, { waitUntil: 'networkidle0' });
await page.evaluate(() => Promise.all(['400', '600'].map(w => document.fonts.load(`${w} 30px "IBM Plex Sans"`))));
for (const id of ['about', 'portfolio', 'email']) {
  await (await page.$('#' + id)).screenshot({ path: path.join(assets, `${id}.png`), omitBackground: true });
}
await browser.close();
server.close();
await rm(frames, { recursive: true, force: true });
