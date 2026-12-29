// Renders a short promo video of Kindred on an iPhone Duo that swings open, for the
// website and social posts (not an App Store preview: those must be screen captures only).
// Usage: node scripts/render-duo-promo.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const ROOT = process.cwd();
const require = createRequire(path.join(ROOT, 'marketing/screenshots-editor/package.json'));
const { chromium } = require('playwright');

const RAW = path.join(ROOT, 'marketing/app-preview-duo/screenshots');
const OUT = path.join(ROOT, 'marketing/app-preview-duo/kindred-duo-promo-1920x1080.mp4');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const FPS = 30;
const DURATION = 14;
const VW = 1920;
const VH = 1080;

const png = (file) => `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
const outerHome = png(path.join(RAW, 'outer-1-home.png'));
const inner = ['inner-1-split-maya', 'inner-3-split-priya', 'inner-2-split-rose'].map((n) =>
  png(path.join(RAW, `${n}.png`)),
);
const mark = png(path.join(ROOT, 'assets/images/kindred-mark.png'));

// Device geometry (px): each half shows half of the 2853x2007 inner screen.
const SH = 640;
const SW = Math.round((SH * 2853) / 2007 / 2);
const B = 14;
const R = 56;

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${VW}px; height: ${VH}px; overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif; -webkit-font-smoothing: antialiased;
    background: radial-gradient(circle at 50% 12%, rgba(255,253,249,0.95) 0%, rgba(249,246,240,0.97) 55%, #EFE9DD 100%); color: #181614; }
  .cap { position: absolute; left: 0; right: 0; top: 64px; text-align: center; }
  .eyebrow { font-size: 26px; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase; color: #1B4FD8; margin-bottom: 14px; }
  .headline { font-family: Georgia, serif; font-size: 66px; line-height: 1.1; font-weight: 700; letter-spacing: -1.2px; }
  .end { display: flex; flex-direction: column; align-items: center; }
  .end img { width: 92px; height: 92px; margin-bottom: 18px; }
  .end .sub { margin-top: 14px; font-size: 32px; font-weight: 600; color: #57514A; }
  #scene { position: absolute; inset: 0; perspective: 2600px; }
  #group { position: absolute; top: 300px; left: 0; width: 0; height: 0; transform-style: preserve-3d; }
  .panel { position: absolute; top: 0; left: 0; width: ${SW + B}px; height: ${SH + 2 * B}px; background: #1B1A18;
    box-shadow: 0 0 0 3px rgba(255,255,255,0.12) inset; }
  .screen { position: absolute; top: ${B}px; width: ${SW}px; height: ${SH}px; overflow: hidden; background: #F9F6F0; }
  .screen img { position: absolute; top: 0; height: ${SH}px; width: ${SW * 2}px; }
  #base { border-radius: 0 ${R}px ${R}px 0; box-shadow: 0 60px 120px rgba(24,22,20,0.28), 0 0 0 3px rgba(255,255,255,0.12) inset; }
  #base .screen { left: 0; border-radius: 0 ${R - B}px ${R - B}px 0; }
  #base .screen img { left: ${-SW}px; }
  #flap { position: absolute; top: 0; left: 0; width: ${SW + B}px; height: ${SH + 2 * B}px;
    transform-origin: 0 50%; transform-style: preserve-3d; }
  #flap .face { backface-visibility: hidden; -webkit-backface-visibility: hidden; }
  #front { border-radius: 0 ${R}px ${R}px 0; }
  #front .screen { left: 0; border-radius: 0 ${R - B}px ${R - B}px 0; }
  #front .screen img { left: 0; width: ${SW}px; height: ${SH}px; object-fit: cover; }
  #back { transform: rotateY(180deg); border-radius: ${R}px 0 0 ${R}px; }
  #back .screen { left: ${B}px; border-radius: ${R - B}px 0 0 ${R - B}px; }
  #back .screen img { left: 0; }
  .shade { position: absolute; inset: 0; border-radius: inherit; background: #000; opacity: 0; pointer-events: none; }
  #spine { position: absolute; top: -4px; left: -7px; width: 14px; height: ${SH + 2 * B + 8}px; border-radius: 7px;
    background: linear-gradient(90deg, #2A2825, #6B665E 50%, #2A2825); transform: translateZ(1px); }
  .tap { position: absolute; width: 64px; height: 64px; margin: -32px 0 0 -32px; border-radius: 50%;
    background: rgba(27,79,216,0.28); border: 3px solid rgba(27,79,216,0.55); opacity: 0; }
</style></head><body>
  <div class="cap" id="c1"><div class="eyebrow">Made for iPhone Duo</div><div class="headline">Unfold for the full picture.</div></div>
  <div class="cap" id="c2"><div class="eyebrow">Side by side</div><div class="headline">Everyone on one side. Their details on the other.</div></div>
  <div class="cap end" id="c3"><img src="${mark}"/><div class="headline">Kindred: Birthdays &amp; Dates</div><div class="sub">Free on the App Store · Private, on-device</div></div>
  <div id="scene"><div id="group">
    <div class="panel" id="base"><div class="screen">${inner.map((s, i) => `<img class="in" data-i="${i}" src="${s}"/>`).join('')}</div><div class="shade" id="baseShade"></div></div>
    <div id="flap">
      <div class="panel face" id="front"><div class="screen"><img src="${outerHome}"/></div><div class="shade" id="frontShade"></div></div>
      <div class="panel face" id="back"><div class="screen">${inner.map((s, i) => `<img class="in" data-i="${i}" src="${s}"/>`).join('')}
        <div class="tap" id="tap1" style="left:${Math.round(SW * 0.5)}px;top:${Math.round(SH * 0.733)}px"></div>
        <div class="tap" id="tap2" style="left:${Math.round(SW * 0.5)}px;top:${Math.round(SH * 0.94)}px"></div>
      </div><div class="shade" id="backShade"></div></div>
    </div>
    <div id="spine"></div>
  </div></div>
<script>
  const SW = ${SW}, B = ${B}, VW = ${VW};
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const seg = (t, a, b) => ease((t - a) / (b - a));
  const fade = (t, a, b, c, d) => Math.min(clamp((t - a) / (b - a)), 1 - clamp((t - c) / (d - c)));
  const $ = (id) => document.getElementById(id);
  window.render = (t) => {
    // Opening 1.4s→3.4s, then a hero pose (partly folded, turning) from 10.6s.
    const open = seg(t, 1.4, 3.4);
    const hero = seg(t, 10.4, 11.8);
    const theta = 180 * open - 32 * hero;
    const ry = -22 * (1 - open) + hero * (-10 + 6 * Math.sin((t - 10.4) * 0.9));
    const rx = 12 * (1 - open) + 6 * hero;
    const float = Math.sin(t * 1.6) * 6 * (1 - open * (1 - hero));
    const hingeX = (VW / 2 - (SW + B) / 2) * (1 - open) + (VW / 2) * open;
    const top = 300 + 90 * hero;
    $('group').style.top = top + 'px';
    $('group').style.transform = 'translateX(' + hingeX + 'px) translateY(' + float + 'px) scale(' + (1 - 0.1 * hero) + ') rotateX(' + rx + 'deg) rotateY(' + ry + 'deg)';
    $('flap').style.transform = 'translateZ(2px) rotateY(' + -theta + 'deg)';
    const s = Math.sin((theta * Math.PI) / 180);
    $('frontShade').style.opacity = 0.35 * s;
    $('backShade').style.opacity = theta > 90 ? 0.12 * s : 0;
    $('baseShade').style.opacity = 0.18 * (1 - open);
    // People: Maya, then Priya at 6.0s, then Grandma Rose at 8.2s.
    const w1 = clamp((t - 6.0) / 0.35), w2 = clamp((t - 8.2) / 0.35);
    document.querySelectorAll('img.in').forEach((el) => {
      const i = +el.dataset.i;
      el.style.opacity = i === 0 ? 1 : i === 1 ? w1 : w2;
    });
    const tap = (el, at) => { const p = (t - at) / 0.55; el.style.opacity = p > 0 && p < 1 ? (1 - p) : 0;
      el.style.transform = 'scale(' + (0.6 + 0.8 * clamp(p)) + ')'; };
    tap($('tap1'), 5.7); tap($('tap2'), 7.9);
    $('c1').style.opacity = fade(t, -1, 0, 3.6, 4.2);
    $('c2').style.opacity = fade(t, 4.0, 4.6, 10.2, 10.8);
    $('c3').style.opacity = fade(t, 10.8, 11.6, 99, 100);
  };
  window.render(0);
</script></body></html>`;

const browser = await chromium.launch({ executablePath: CHROME });
const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
await page.setContent(html);
await page.waitForTimeout(300);

const ffmpeg = spawn(
  'ffmpeg',
  [
    '-v',
    'error',
    '-y',
    '-f',
    'image2pipe',
    '-framerate',
    String(FPS),
    '-i',
    '-',
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '16',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    OUT,
  ],
  { stdio: ['pipe', 'inherit', 'inherit'] },
);
const frames = FPS * DURATION;
const only = process.argv[2] ? Number(process.argv[2]) : null;
for (let f = 0; f < frames; f++) {
  const t = only ?? f / FPS;
  await page.evaluate((time) => window.render(time), t);
  const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
  if (only !== null) {
    fs.writeFileSync(process.argv[3], buf);
    break;
  }
  if (!ffmpeg.stdin.write(buf)) await new Promise((r) => ffmpeg.stdin.once('drain', r));
}
ffmpeg.stdin.end();
await new Promise((r) => ffmpeg.on('close', r));
await browser.close();
if (only === null) console.log(`Rendered ${OUT}`);
