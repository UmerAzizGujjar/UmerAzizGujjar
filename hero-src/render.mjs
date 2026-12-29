// Renders hero.html to ../assets/hero.webp (animated) and hero.png (still).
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
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const COUNT = 160, FPS = 20;

const server = createServer(async (req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const file = url.startsWith('/nm/') ? path.join(modules, url.slice(4)) : path.join(here, url.slice(1));
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0);

await rm(frames, { recursive: true, force: true });
await mkdir(frames, { recursive: true });
await mkdir(assets, { recursive: true });

const browser = await puppeteer.launch({ executablePath: chrome, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('pageerror', e => console.error(e.message));
await page.setViewport({ width: 1200, height: 560 });
await page.goto(`http://localhost:${server.address().port}/hero.html`);
await page.waitForFunction('window.ready', { timeout: 60000 });

for (let i = 0; i < COUNT; i++) {
  await page.evaluate(p => window.draw(p), i / COUNT);
  await page.screenshot({ path: path.join(frames, `${String(i).padStart(3, '0')}.png`) });
}
await browser.close();
server.close();

execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(frames, '%03d.png'),
  '-c:v', 'libwebp_anim', '-quality', '82', '-compression_level', '5', '-loop', '0', path.join(assets, 'hero.webp')]);
// Still for people who prefer reduced motion: end of the last segment.
await copyFile(path.join(frames, '158.png'), path.join(assets, 'hero.png'));
await rm(frames, { recursive: true, force: true });
console.log('Wrote assets/hero.webp and assets/hero.png');
