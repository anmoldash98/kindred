import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = process.cwd();
const SHOTS = path.join(ROOT, 'marketing/screenshots-editor/public/screenshots');
const MARK = path.join(ROOT, 'assets/images/kindred-mark.png');
const OUT_DIR = path.join(ROOT, 'marketing/app-store-export');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

fs.mkdirSync(OUT_DIR, { recursive: true });

function dataUri(filePath) {
  const b64 = fs.readFileSync(filePath).toString('base64');
  return `data:image/png;base64,${b64}`;
}

const imgs = {
  homeLight: dataUri(path.join(SHOTS, 'home-light.png')),
  homeDark: dataUri(path.join(SHOTS, 'home-dark.png')),
  personLight: dataUri(path.join(SHOTS, 'person-light.png')),
  settingsLight: dataUri(path.join(SHOTS, 'settings-light.png')),
  mark: dataUri(MARK),
};

const BASE_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1320px;
    height: 2868px;
    overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .slide {
    width: 1320px;
    height: 2868px;
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    overflow: hidden;
  }
  .slide.light {
    background: radial-gradient(circle at 50% 18%, rgba(255,253,249,0.92) 0%, rgba(249,246,240,0.97) 55%, #EFE9DD 100%);
    color: #181614;
  }
  .slide.light-grid {
    background:
      radial-gradient(circle at 50% 0%, rgba(27,79,216,0.06), transparent 55%),
      radial-gradient(rgba(24,22,20,0.065) 3px, transparent 3px),
      #F9F6F0;
    background-size: 100% 100%, 56px 56px, 100% 100%;
    color: #181614;
  }
  .slide.dark {
    background:
      radial-gradient(circle at 50% 15%, rgba(79,125,240,0.18) 0%, rgba(20,18,16,0) 58%),
      radial-gradient(circle at 80% 85%, rgba(217,61,66,0.14) 0%, rgba(20,18,16,0) 50%),
      #141210;
    color: #F5F1EA;
  }
  .caption {
    padding: 136px 76px 56px;
    text-align: center;
    z-index: 4;
    flex-shrink: 0;
  }
  .eyebrow {
    font-size: 36px;
    font-weight: 800;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    margin-bottom: 26px;
  }
  .slide.light .eyebrow, .slide.light-grid .eyebrow { color: #1B4FD8; }
  .slide.dark .eyebrow { color: #87AEFA; }
  .headline {
    font-family: Georgia, serif;
    font-size: 86px;
    line-height: 1.15;
    font-weight: 700;
    letter-spacing: -1.6px;
  }
  .phone-wrap {
    flex: 1;
    width: 100%;
    display: flex;
    justify-content: center;
    position: relative;
    min-height: 0;
  }
  .phone-frame {
    width: 1020px;
    border-radius: 106px;
    padding: 24px;
    background: #1B1A18;
    box-shadow: 0 76px 150px rgba(24,22,20,0.3), 0 0 0 4px rgba(255,255,255,0.14) inset;
    position: absolute;
    top: 24px;
  }
  .phone-frame img {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 82px;
  }

  /* Slide 1: Pop-out Today Card */
  .popout-card {
    position: absolute;
    z-index: 6;
    width: 1140px;
    left: 90px;
    top: 660px;
    background: #FFFDF9;
    border-radius: 56px;
    border: 5px solid #CFDDF5;
    padding: 44px 48px;
    box-shadow: 0 68px 140px rgba(27,79,216,0.22), 0 18px 44px rgba(24,22,20,0.14);
    transform: rotate(-1.4deg);
  }
  .pop-top { display: flex; align-items: center; gap: 34px; }
  .pop-avatar {
    width: 124px; height: 124px; border-radius: 62px;
    background: #EFEAE0; color: #181614;
    font-size: 42px; font-weight: 700;
    display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  }
  .pop-copy { flex: 1; min-width: 0; }
  .pop-name { font-size: 48px; font-weight: 700; color: #181614; letter-spacing: -0.6px; }
  .pop-meta { font-size: 40px; color: #57514A; margin-top: 6px; }
  .pop-meta span { color: #1B4FD8; font-weight: 700; }
  .pop-date { font-size: 36px; font-weight: 800; color: #1B4FD8; letter-spacing: 1.5px; }
  .pop-cta {
    margin-top: 32px; display: inline-block;
    background: #181614; color: #FFFDF9;
    font-size: 39px; font-weight: 600;
    padding: 24px 42px; border-radius: 30px;
  }

  /* Slide 2: Tilted Phone + Floating Occasion Card */
  .tilted-phone { transform: rotate(2.4deg) translateY(20px); width: 996px; }
  .occasion-card {
    position: absolute;
    z-index: 7;
    width: 1120px;
    left: 100px;
    bottom: 92px;
    background: #FFFDF9;
    border: 4px solid #E5DDD0;
    border-radius: 56px;
    padding: 42px 46px;
    box-shadow: 0 64px 132px rgba(24,22,20,0.22);
    transform: rotate(-1.2deg);
  }
  .occ-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 30px;
  }
  .occ-title { font-size: 38px; font-weight: 700; color: #181614; letter-spacing: -0.4px; }
  .occ-sync { font-size: 34px; font-weight: 700; color: #237A57; }
  .occ-chips { display: flex; flex-wrap: wrap; gap: 18px; }
  .occ-chip {
    font-size: 34px; font-weight: 700;
    padding: 16px 32px; border-radius: 999px; border: 3px solid;
  }
  .occ-chip.blue { background: #EAEFF9; border-color: #CFDDF5; color: #1B4FD8; }
  .occ-chip.red { background: #FBECEC; border-color: #F1CFCF; color: #C42F35; }
  .occ-chip.amber { background: #FAF2E2; border-color: #EAD7B0; color: #A36008; }
  .occ-chip.neutral { background: #EFEAE0; border-color: #E5DDD0; color: #57514A; }

  /* Slide 3: Floating iOS Notification Banner */
  .notif-banner {
    position: absolute; z-index: 7; width: 1164px; left: 78px; top: 8px;
    background: rgba(255, 253, 249, 0.97);
    border: 3px solid rgba(24,22,20,0.1);
    border-radius: 56px; padding: 36px 40px;
    display: flex; align-items: center; gap: 32px;
    box-shadow: 0 48px 112px rgba(24,22,20,0.18);
  }
  .notif-icon {
    width: 108px; height: 108px; border-radius: 26px; overflow: hidden;
    flex-shrink: 0; background: #F9F6F0; border: 3px solid #E5DDD0; padding: 8px;
  }
  .notif-icon img { width: 100%; height: 100%; object-fit: contain; }
  .notif-body { flex: 1; min-width: 0; }
  .notif-head { display: flex; justify-content: space-between; align-items: center; }
  .notif-app { font-size: 38px; font-weight: 700; color: #181614; }
  .notif-time { font-size: 33px; color: #827A70; }
  .notif-text { font-size: 36px; color: #57514A; line-height: 1.28; margin-top: 6px; }
  .phone-pushed { top: 176px; }

  /* Slide 4: Dual Fanned Light + Dark Closer */
  .dual-back { width: 860px; right: 72px; top: 96px; transform: rotate(7deg); z-index: 1; }
  .dual-front { width: 890px; left: 72px; top: 28px; transform: rotate(-4.5deg); z-index: 2; }
  .pill-row { display: flex; gap: 20px; margin-top: 34px; justify-content: center; flex-wrap: wrap; }
  .mini-pill {
    font-size: 32px; font-weight: 600; padding: 12px 30px; border-radius: 999px;
    background: rgba(245,241,234,0.1); color: #F5F1EA;
    border: 3px solid rgba(245,241,234,0.18);
  }
`;

const SLIDES = [
  {
    name: '01-kindred-today-6.9.png',
    body: `
      <div class="slide light">
        <div class="caption">
          <div class="eyebrow">KINDRED</div>
          <div class="headline">Remember every<br/>birthday &amp; date.</div>
        </div>
        <div class="phone-wrap">
          <div class="phone-frame"><img src="${imgs.homeLight}" /></div>
          <div class="popout-card">
            <div class="pop-top">
              <div class="pop-avatar">DH</div>
              <div class="pop-copy">
                <div class="pop-name">Daniel Higgins Jr.</div>
                <div class="pop-meta">32nd Birthday · <span>Today</span></div>
              </div>
              <div class="pop-date">NOV 26</div>
            </div>
            <div class="pop-cta">Send birthday message</div>
          </div>
        </div>
      </div>
    `,
  },
  {
    name: '02-kindred-milestones-6.9.png',
    body: `
      <div class="slide light-grid">
        <div class="caption">
          <div class="eyebrow">BIRTHDAYS &amp; ANNIVERSARIES</div>
          <div class="headline">Every milestone,<br/>synced with Contacts.</div>
        </div>
        <div class="phone-wrap">
          <div class="phone-frame tilted-phone"><img src="${imgs.personLight}" /></div>
          <div class="occasion-card">
            <div class="occ-head">
              <span class="occ-title">Add any occasion</span>
              <span class="occ-sync">✓ Apple Contacts</span>
            </div>
            <div class="occ-chips">
              <span class="occ-chip blue">Birthday</span>
              <span class="occ-chip red">Wedding Anniversary</span>
              <span class="occ-chip amber">Work Anniversary</span>
              <span class="occ-chip neutral">Custom</span>
            </div>
          </div>
        </div>
      </div>
    `,
  },
  {
    name: '03-kindred-reminders-6.9.png',
    body: `
      <div class="slide light">
        <div class="caption">
          <div class="eyebrow">TIMELY REMINDERS</div>
          <div class="headline">Nudges ahead of time.<br/>One-tap wishes.</div>
        </div>
        <div class="phone-wrap">
          <div class="notif-banner">
            <div class="notif-icon"><img src="${imgs.mark}" /></div>
            <div class="notif-body">
              <div class="notif-head">
                <span class="notif-app">Kindred</span>
                <span class="notif-time">9:00 AM</span>
              </div>
              <div class="notif-text">Anna Haro’s 25th Anniversary is in 2 days.</div>
            </div>
          </div>
          <div class="phone-frame phone-pushed"><img src="${imgs.settingsLight}" /></div>
        </div>
      </div>
    `,
  },
  {
    name: '04-kindred-private-6.9.png',
    body: `
      <div class="slide dark">
        <div class="caption">
          <div class="eyebrow">FREE &amp; PRIVATE</div>
          <div class="headline">Unlimited dates.<br/>Stays on your iPhone.</div>
          <div class="pill-row">
            <span class="mini-pill">No account</span>
            <span class="mini-pill">No paywall</span>
            <span class="mini-pill">On-device</span>
          </div>
        </div>
        <div class="phone-wrap">
          <div class="phone-frame dual-back"><img src="${imgs.homeDark}" /></div>
          <div class="phone-frame dual-front"><img src="${imgs.homeLight}" /></div>
        </div>
      </div>
    `,
  },
];

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kindred-shots-'));
try {
  for (const slide of SLIDES) {
    const htmlPath = path.join(tmpDir, `${slide.name}.html`);
    const outPath = path.join(OUT_DIR, slide.name);
    fs.writeFileSync(
      htmlPath,
      `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${BASE_CSS}</style></head><body>${slide.body}</body></html>`,
    );
    execFileSync(
      CHROME,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        '--window-size=1320,2868',
        `--screenshot=${outPath}`,
        `file://${htmlPath}`,
      ],
      { stdio: 'pipe' },
    );
    console.log(`Exported ${outPath}`);
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
