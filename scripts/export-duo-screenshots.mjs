// Renders framed iPhone Duo App Store screenshots (2853x2007, landscape) from raw
// simulator captures in marketing/app-preview-duo/screenshots.
// Usage: node scripts/export-duo-screenshots.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const ROOT = process.cwd();
const require = createRequire(path.join(ROOT, 'marketing/screenshots-editor/package.json'));
const { chromium } = require('playwright');

const RAW = path.join(ROOT, 'marketing/app-preview-duo/screenshots');
const OUT_DIR = path.join(ROOT, 'marketing/app-store-export/duo');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const W = 2853;
const H = 2007;

fs.mkdirSync(OUT_DIR, { recursive: true });
const img = (name) =>
  `data:image/png;base64,${fs.readFileSync(path.join(RAW, `${name}.png`)).toString('base64')}`;
const shots = {
  home: img('outer-1-home'),
  personOuter: img('outer-2-person'),
  maya: img('inner-1-split-maya'),
  rose: img('inner-2-split-rose'),
  priya: img('inner-3-split-priya'),
};

export const DUO_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif;
    -webkit-font-smoothing: antialiased; }
  .slide { width: ${W}px; height: ${H}px; position: relative; overflow: hidden; }
  .light { background: radial-gradient(circle at 50% 14%, rgba(255,253,249,0.95) 0%, rgba(249,246,240,0.97) 55%, #EFE9DD 100%); color: #181614; }
  .grid { background: radial-gradient(circle at 50% 0%, rgba(27,79,216,0.07), transparent 55%),
      radial-gradient(rgba(24,22,20,0.065) 4px, transparent 4px), #F9F6F0;
    background-size: 100% 100%, 72px 72px, 100% 100%; color: #181614; }
  .dark { background: radial-gradient(circle at 50% 10%, rgba(79,125,240,0.2) 0%, rgba(20,18,16,0) 55%),
      radial-gradient(circle at 85% 90%, rgba(217,61,66,0.15) 0%, rgba(20,18,16,0) 45%), #141210; color: #F5F1EA; }
  .caption { position: absolute; left: 0; right: 0; top: 120px; text-align: center; z-index: 5; }
  .eyebrow { font-size: 46px; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase; margin-bottom: 30px; color: #1B4FD8; }
  .dark .eyebrow { color: #87AEFA; }
  .dark .duo-3d .half { box-shadow: 0 90px 170px rgba(0,0,0,0.5), 0 0 0 5px rgba(255,255,255,0.22) inset; background: #26241F; }
  .headline { font-family: Georgia, serif; font-size: 112px; line-height: 1.12; font-weight: 700; letter-spacing: -2px; }

  /* Open iPhone Duo: inner screen with bezel and a faint hinge crease. */
  .duo-open { position: absolute; isolation: isolate; background: #1B1A18; border-radius: 120px; padding: 34px;
    box-shadow: 0 90px 180px rgba(24,22,20,0.32), 0 0 0 5px rgba(255,255,255,0.14) inset; }
  .duo-open img { display: block; width: 100%; height: auto; border-radius: 88px; }
  .duo-open::after { content: ""; position: absolute; top: 34px; bottom: 34px; left: 50%; width: 36px;
    transform: translateX(-50%); pointer-events: none;
    background: linear-gradient(90deg, transparent, rgba(0,0,0,0.05) 45%, rgba(255,255,255,0.06) 55%, transparent); }
  .duo-open::before { content: ""; position: absolute; left: 50%; top: -10px; bottom: -10px; width: 64px;
    transform: translateX(-50%); border-radius: 18px; z-index: -1;
    background: linear-gradient(90deg, #2A2825, #57534C 50%, #2A2825); }

  /* Folded iPhone Duo: outer screen with the hinge spine on the left. */
  .duo-folded { position: absolute; isolation: isolate; background: #1B1A18; border-radius: 96px; padding: 28px;
    box-shadow: 0 80px 160px rgba(24,22,20,0.32), 0 0 0 5px rgba(255,255,255,0.14) inset; }
  .duo-folded img { display: block; width: 100%; height: auto; border-radius: 72px; }
  .duo-folded::before { content: ""; position: absolute; left: -30px; top: 40px; bottom: 40px; width: 70px;
    border-radius: 40px 0 0 40px; z-index: -1;
    background: linear-gradient(90deg, #3B3833, #6B665E 35%, #2A2825); }

  /* Half-open iPhone Duo in 3D: each half shows its side of the inner screen. */
  .duo-3d { position: absolute; perspective: 5200px; display: flex; }
  .duo-3d .half { position: relative; width: 50%; background: #1B1A18; overflow: hidden;
    box-shadow: 0 90px 170px rgba(24,22,20,0.3), 0 0 0 5px rgba(255,255,255,0.14) inset; }
  .duo-3d .half .screen { position: absolute; top: 34px; bottom: 34px; overflow: hidden; }
  .duo-3d .half img { position: absolute; top: 0; height: 100%; width: auto; }
  .duo-3d .left { transform-origin: right center; border-radius: 120px 0 0 120px; }
  .duo-3d .left .screen { left: 34px; right: 0; border-radius: 88px 0 0 88px; }
  .duo-3d .left img { left: 0; }
  .duo-3d .right { transform-origin: left center; border-radius: 0 120px 120px 0; }
  .duo-3d .right .screen { left: 0; right: 34px; border-radius: 0 88px 88px 0; }
  .duo-3d .shade { position: absolute; inset: 0; pointer-events: none; }
  .duo-3d .left .shade { background: linear-gradient(90deg, rgba(0,0,0,0.0), rgba(0,0,0,0.16)); }
  .duo-3d .right .shade { background: linear-gradient(90deg, rgba(255,255,255,0.10), rgba(0,0,0,0.0)); }

  .chip { position: absolute; z-index: 7; background: #FFFDF9; border: 5px solid #E5DDD0; border-radius: 999px;
    padding: 34px 58px; font-size: 52px; font-weight: 700; color: #181614;
    box-shadow: 0 50px 110px rgba(24,22,20,0.2); white-space: nowrap; }
  .chip .accent { color: #1B4FD8; }
  .chip.gold .accent { color: #B7791F; }
  .arrow { position: absolute; z-index: 6; font-size: 150px; color: #1B4FD8; font-weight: 300; }
  .pill-row { display: flex; gap: 26px; margin-top: 40px; justify-content: center; }
  .mini-pill { font-size: 42px; font-weight: 600; padding: 16px 40px; border-radius: 999px;
    background: rgba(245,241,234,0.1); color: #F5F1EA; border: 4px solid rgba(245,241,234,0.18); }
`;

// A half-open Duo `width` px wide (when flat), with each half turned `angle` degrees toward the viewer.
export function duo3d({ src, left, top, width, angle, extraStyle = '' }) {
  const height = Math.round(((width - 68) * H) / W) + 68;
  const imgH = height - 68;
  const imgW = Math.round((imgH * W) / H);
  return `
    <div class="duo-3d" style="left:${left}px;top:${top}px;width:${width}px;height:${height}px;${extraStyle}">
      <div class="half left" style="transform: rotateY(${angle}deg)">
        <div class="screen"><img src="${src}" style="width:${imgW}px"/></div><div class="shade"></div>
      </div>
      <div class="half right" style="transform: rotateY(${-angle}deg)">
        <div class="screen"><img src="${src}" style="width:${imgW}px;left:${-(imgW / 2)}px"/></div><div class="shade"></div>
      </div>
    </div>`;
}

const SLIDES = [
  {
    name: '01-kindred-duo-unfold.png',
    body: `
      <div class="slide light">
        <div class="caption">
          <div class="eyebrow">Made for iPhone Duo</div>
          <div class="headline">Unfold for the full picture.</div>
        </div>
        <div class="duo-folded" style="left:250px;top:620px;width:860px"><img src="${shots.home}"/></div>
        <div class="arrow" style="left:1170px;top:1060px">→</div>
        <div class="duo-open" style="left:1330px;top:700px;width:1400px"><img src="${shots.maya}"/></div>
      </div>`,
  },
  {
    name: '02-kindred-duo-side-by-side.png',
    body: `
      <div class="slide grid">
        <div class="caption">
          <div class="eyebrow">Side by side</div>
          <div class="headline">Everyone on one side.<br/>Their details on the other.</div>
        </div>
        <div class="duo-open" style="left:446px;top:660px;width:1960px"><img src="${shots.priya}"/></div>
        <div class="chip gold" style="left:2100px;top:620px;transform:rotate(2deg)"><span class="accent">★</span> Favorites stand out</div>
        <div class="chip" style="left:170px;top:1720px;transform:rotate(-2deg)"><span class="accent">Tap a name</span> · details open beside it</div>
      </div>`,
  },
  {
    name: '03-kindred-duo-fold.png',
    body: `
      <div class="slide light">
        <div class="caption">
          <div class="eyebrow">Fold or unfold anytime</div>
          <div class="headline">Fold it, and you stay<br/>on the same person.</div>
        </div>
        ${duo3d({ src: shots.maya, left: 190, top: 760, width: 1560, angle: 24 })}
        <div class="arrow" style="left:1790px;top:1120px">→</div>
        <div class="duo-folded" style="left:1990px;top:660px;width:780px"><img src="${shots.personOuter}"/></div>
      </div>`,
  },
  {
    name: '04-kindred-duo-private.png',
    body: `
      <div class="slide dark">
        <div class="caption">
          <div class="eyebrow">Free &amp; private</div>
          <div class="headline">Unlimited dates.<br/>Stays on your iPhone.</div>
          <div class="pill-row">
            <span class="mini-pill">No account</span>
            <span class="mini-pill">No paywall</span>
            <span class="mini-pill">On-device</span>
          </div>
        </div>
        ${duo3d({ src: shots.rose, left: 576, top: 700, width: 1700, angle: 20 })}
      </div>`,
  },
];

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)
) {
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  for (const slide of SLIDES) {
    if (process.argv[2] && !slide.name.startsWith(process.argv[2])) continue;
    await page.setContent(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${DUO_CSS}</style></head><body>${slide.body}</body></html>`,
    );
    const out = path.join(OUT_DIR, slide.name);
    await page.screenshot({ path: out });
    console.log(`Exported ${out}`);
  }
  await browser.close();
}
