// Renders a 16:9 social image (3200x1800) announcing iPhone Duo support, for X and similar.
// Usage: node scripts/export-duo-social.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import { DUO_CSS, duo3d } from './export-duo-screenshots.mjs';

const ROOT = process.cwd();
const require = createRequire(path.join(ROOT, 'marketing/screenshots-editor/package.json'));
const { chromium } = require('playwright');
const png = (f) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
const shot = png(path.join(ROOT, 'marketing/app-preview-duo/screenshots/inner-1-split-maya.png'));
const mark = png(path.join(ROOT, 'assets/images/kindred-mark.png'));
const OUT = path.join(ROOT, 'marketing/app-store-export/duo/kindred-duo-social-x.png');

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${DUO_CSS}
  html, body { width: 1600px; height: 900px; }
  .slide { width: 1600px; height: 900px; }
  .copy { position: absolute; left: 96px; top: 0; bottom: 0; width: 560px; display: flex; flex-direction: column; justify-content: center; }
  .copy img { width: 72px; height: 72px; margin-bottom: 30px; }
  .copy .eyebrow { font-size: 22px; margin-bottom: 18px; }
  .copy .headline { font-size: 68px; letter-spacing: -1.4px; }
  .copy .sub { margin-top: 26px; font-size: 27px; line-height: 1.4; color: #57514A; }
  .copy .foot { margin-top: 34px; font-size: 22px; font-weight: 700; color: #1B4FD8; }
  .duo-3d .half { border-radius: 0; }
  .duo-3d .left { border-radius: 56px 0 0 56px; } .duo-3d .right { border-radius: 0 56px 56px 0; }
  .duo-3d .half .screen { top: 16px; bottom: 16px; }
  .duo-3d .left .screen { left: 16px; border-radius: 42px 0 0 42px; } .duo-3d .right .screen { right: 16px; border-radius: 0 42px 42px 0; }
  .duo-3d .half { box-shadow: 0 50px 100px rgba(24,22,20,0.28), 0 0 0 3px rgba(255,255,255,0.14) inset; }
</style></head><body><div class="slide light">
  <div class="copy">
    <img src="${mark}"/>
    <div class="eyebrow">New in Kindred 1.1</div>
    <div class="headline">Now made for iPhone&nbsp;Duo.</div>
    <div class="sub">Unfold to see everyone on one side and their birthdays and details on the other.</div>
    <div class="foot">Free on the App Store · Private, on-device</div>
  </div>
  ${duo3d({ src: shot, left: 690, top: 190, width: 860, angle: 18, extraStyle: 'transform: rotate(-2deg);' })}
</div></body></html>`;

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
});
const page = await browser.newPage({
  viewport: { width: 1600, height: 900 },
  deviceScaleFactor: 2,
});
await page.setContent(html);
await page.screenshot({ path: OUT });
await browser.close();
console.log(`Exported ${OUT}`);
