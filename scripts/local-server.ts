import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, normalize, resolve } from 'node:path';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { createApp } from '../src/server/app';
import { ensureBankLoaded, getBundledBank } from '../src/server/core/bank';
import { recordFinishStats } from '../src/server/core/stats';
import type { ServerPlatform } from '../src/server/platform';
import { InMemoryRedis } from '../src/server/redis/memory';
import { ALL_CARDS, evalRule, type ExperimentRecord } from '../src/shared';
import { DEFAULT_SETTINGS } from '../src/shared/api';

const distClientDir = resolve(process.cwd(), 'dist/client');
if (!existsSync(resolve(distClientDir, 'splash.html'))) {
  console.error('dist/client not built yet. Run `npm run build` first.');
  process.exit(1);
}

const redis = new InMemoryRedis();
const USERS = [
  { userId: 't2_local_krishna', username: 'local_krishna' },
  { userId: 't2_local_mira', username: 'mira_deducts' },
  { userId: 't2_local_alex', username: 'alex_probes' },
] as const;
let userIndex = 0; // 0..2 = signed in, 3 = guest

let rootApp: Hono;

const localPlatform: ServerPlatform = {
  get context() {
    const active = userIndex < USERS.length ? USERS[userIndex] : undefined;
    return {
      postId: 't3_local_daily',
      subredditName: 'trapdoor_local',
      userId: active?.userId,
      username: active?.username,
      snoovatar: undefined,
    };
  },
  redis,
  reddit: {
    async getCurrentUsername() {
      return userIndex < USERS.length ? USERS[userIndex]?.username : undefined;
    },
    async getSnoovatarUrl() {
      return undefined;
    },
    async submitCustomPost(opts) {
      const id = `t3_local_${Date.now()}`;
      await redis.set(`post:${id}`, JSON.stringify(opts));
      return { id };
    },
    async submitComment(opts) {
      const commentId = `t1_local_${Date.now()}_${opts.id}`;
      await redis.hSet(`local:comments:${opts.id}`, {
        [commentId]: opts.text,
      });
      console.info(
        `[local comment (${opts.runAs ?? 'APP'}) on ${opts.id}]\n${opts.text}`
      );
      return {
        id: commentId,
        distinguish: async () => undefined,
      };
    },
    async subscribeToCurrentSubreddit() {
      // Local no-op
    },
  },
  scheduler: {
    async runJob(job) {
      const jobId = `local_job_${Date.now()}`;
      const delayMs = Math.max(0, job.runAt.getTime() - Date.now());
      setTimeout(() => {
        void rootApp.request('/internal/cron/daily-post', { method: 'POST' });
      }, delayMs);
      return jobId;
    },
  },
};

await ensureBankLoaded(localPlatform);

const apiApp = createApp(localPlatform);
rootApp = new Hono();

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

const simulatorHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>TRAPDOOR · Localhost Simulator</title>
  __FAVICON_LINK__
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background: #040710;
      color: #f6efdf;
      font-family: system-ui, -apple-system, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 12px;
      gap: 10px;
    }
    .bar {
      width: 100%;
      max-width: 520px;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
      justify-content: space-between;
      background: #0c1324;
      border: 1px solid rgba(233, 206, 143, 0.2);
      border-radius: 12px;
      padding: 8px 10px;
      font-size: 12px;
    }
    .controls { display: flex; flex-wrap: wrap; gap: 6px; }
    button {
      border: 1px solid rgba(233, 206, 143, 0.3);
      background: #131c33;
      color: #f6efdf;
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 12px;
      cursor: pointer;
    }
    button.primary {
      background: #c39a45;
      color: #070b16;
      font-weight: 600;
      border-color: #e9ce8f;
    }
    .frame-wrap {
      border: 2px solid rgba(233, 206, 143, 0.25);
      border-radius: 18px;
      overflow: hidden;
      background: #070b16;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6);
      transition: width 0.2s ease, height 0.2s ease;
    }
    iframe {
      display: block;
      border: 0;
      width: 100%;
      height: 100%;
    }
    .note {
      font-size: 12px;
      color: #a9b1c6;
      max-width: 520px;
      text-align: center;
    }
  </style>
</head>
<body>
  <div class="bar">
    <div style="display:flex;align-items:center;gap:10px;min-width:0;">
      __LOGO_IMG__
      <strong id="mode-label">Inline Splash (390×320)</strong>
    </div>
    <div class="controls">
      <button id="btn-inline" class="primary">Inline</button>
      <button id="btn-expanded">Mobile (390×844)</button>
      <button id="btn-desktop">Desktop (520×844)</button>
      <button id="btn-auth">User: local_krishna</button>
      <button id="btn-seed">Seed 10 testers</button>
      <button id="btn-reset">Reset DB</button>
    </div>
  </div>
  <div id="frame-box" class="frame-wrap" style="width: 390px; height: 320px;">
    <iframe id="app-frame" src="/splash.html" title="TRAPDOOR Localhost"></iframe>
  </div>
  <div class="note" id="sim-log">
    Tap <strong>Start investigating</strong> inside the card (or <strong>Mobile (390×844)</strong>) to launch the full game &amp; 3D Lattice ·
    <a href="/splash.html" style="color:#e9ce8f">/splash.html</a> ·
    <a href="/index.html" style="color:#e9ce8f">/index.html</a>
  </div>
  <script>
    const frame = document.getElementById('app-frame');
    const box = document.getElementById('frame-box');
    const label = document.getElementById('mode-label');
    const btnInline = document.getElementById('btn-inline');
    const btnExpanded = document.getElementById('btn-expanded');
    const btnDesktop = document.getElementById('btn-desktop');
    const btnAuth = document.getElementById('btn-auth');
    const btnSeed = document.getElementById('btn-seed');
    const btnReset = document.getElementById('btn-reset');
    const simLog = document.getElementById('sim-log');

    function setActiveBtn(target) {
      [btnInline, btnExpanded, btnDesktop].forEach((b) => b.classList.remove('primary'));
      target.classList.add('primary');
    }

    function showInline() {
      box.style.width = '390px';
      box.style.height = '320px';
      label.textContent = 'Inline Splash (390×320)';
      setActiveBtn(btnInline);
      frame.src = '/splash.html?t=' + Date.now();
    }
    function showExpanded(widthPx = 390) {
      box.style.width = widthPx + 'px';
      box.style.height = '844px';
      label.textContent = widthPx > 400 ? 'Desktop Game (520×844)' : 'Mobile Game (390×844)';
      setActiveBtn(widthPx > 400 ? btnDesktop : btnExpanded);
      frame.src = '/index.html?t=' + Date.now();
    }
    btnInline.addEventListener('click', showInline);
    btnExpanded.addEventListener('click', () => showExpanded(390));
    btnDesktop.addEventListener('click', () => showExpanded(520));
    btnAuth.addEventListener('click', async () => {
      const res = await fetch('/_local/cycle-user', { method: 'POST' });
      const data = await res.json();
      btnAuth.textContent = data.username ? 'User: ' + data.username : 'User: guest';
      frame.contentWindow.location.reload();
    });
    btnSeed.addEventListener('click', async () => {
      const res = await fetch('/_local/seed-crowd', { method: 'POST' });
      const data = await res.json();
      simLog.textContent = 'Seeded ' + data.seeded + ' local test runs for ' + data.puzzleId + ' (open Results/Atlas to inspect).';
    });
    btnReset.addEventListener('click', async () => {
      await fetch('/_local/reset', { method: 'POST' });
      simLog.textContent = 'Cleared local Redis state. Reloaded active view.';
      frame.contentWindow.location.reload();
    });
    window.addEventListener('message', (ev) => {
      if (ev.data && ev.data.type === 'trapdoor-local-expand') {
        showExpanded();
      }
    });
  </script>
</body>
</html>`;

const logoFile = readdirSync(distClientDir).find((f) =>
  /^trapdoor-logo.*\.(webp|png)$/.test(f)
);
const logoImgTag = logoFile
  ? `<img src="/${logoFile}" alt="TRAPDOOR" style="height:30px;width:auto;display:block;flex-shrink:0;object-fit:contain;background:transparent;border:none;border-radius:0;filter:drop-shadow(0 2px 6px rgba(0,0,0,0.65));" />`
  : '';

const faviconFile = readdirSync(distClientDir).find((f) =>
  /^trapdoor-favicon.*\.png$/.test(f)
);
const faviconLinkTag = faviconFile
  ? `<link rel="icon" type="image/png" sizes="128x128" href="/${faviconFile}" />`
  : '';

rootApp.get('/', (c) =>
  c.html(
    simulatorHtml
      .replace('__LOGO_IMG__', logoImgTag)
      .replace('__FAVICON_LINK__', faviconLinkTag)
  )
);

rootApp.post('/_local/cycle-user', (c) => {
  userIndex = (userIndex + 1) % (USERS.length + 1);
  const active = userIndex < USERS.length ? USERS[userIndex] : undefined;
  return c.json({ username: active?.username ?? null });
});

rootApp.post('/_local/reset', async (c) => {
  redis.clear();
  await ensureBankLoaded(localPlatform);
  return c.json({ reset: true });
});

rootApp.post('/_local/seed-crowd', async (c) => {
  const initRes = await apiApp.request('/api/init');
  const initJson = (await initRes.json()) as {
    ok: boolean;
    data: { puzzleId: string };
  };
  const puzzle =
    getBundledBank().find((p) => p.id === initJson.data.puzzleId) ??
    getBundledBank()[0]!;
  const nonStarters = ALL_CARDS.filter((cd) => !puzzle.starterIds.includes(cd.id));
  const alreadySeeded = await redis.zScore(`lb:${puzzle.id}`, 't2_crowd_1');
  if (alreadySeeded !== undefined) {
    return c.json({ seeded: 10, puzzleId: puzzle.id });
  }

  for (let i = 0; i < 10; i++) {
    const uid = `t2_crowd_${i + 1}`;
    const uname = `investigator_${i + 1}`;
    await redis.set(`un:${uid}`, uname);
    const chosen = nonStarters.slice(i, i + 4);
    const exps: ExperimentRecord[] = chosen.map((card, idx) => {
      const accept = evalRule(puzzle.rule, card);
      return {
        index: idx,
        cardId: card.id,
        prediction: i % 2 === 0 ? 'accept' : 'reject',
        verdict: accept ? 'accept' : 'reject',
        surprise: (i % 2 === 0) !== accept,
        counterexample: idx === 1 && !accept,
      };
    });
    await recordFinishStats({
      platform: localPlatform,
      puzzle,
      userId: uid,
      username: uname,
      solved: i < 8,
      score: i < 8 ? 120 - i * 3 : 20,
      lockedGuess: puzzle.hypothesisOptions[0]
        ? `${puzzle.hypothesisOptions[0].kind}:${
            puzzle.hypothesisOptions[0].kind === 'qty'
              ? puzzle.hypothesisOptions[0].test
              : puzzle.hypothesisOptions[0].value
          }`
        : 'else',
      experiments: exps,
      finishedAtMs: Date.now() - i * 60_000,
      settings: { ...DEFAULT_SETTINGS, beacon: i < 5 },
    });
  }
  return c.json({ seeded: 10, puzzleId: puzzle.id });
});

rootApp.route('/', apiApp);

rootApp.get('*', (c) => {
  const reqPath = c.req.path === '/' ? '/splash.html' : c.req.path;
  const safePath = normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = resolve(distClientDir, safePath.replace(/^[/\\]+/, ''));
  if (!filePath.startsWith(distClientDir) || !existsSync(filePath)) {
    return c.notFound();
  }
  const content = readFileSync(filePath);
  const mime = MIME_TYPES[extname(filePath)] ?? 'application/octet-stream';
  return new Response(content, {
    status: 200,
    headers: { 'Content-Type': mime },
  });
});

const port = Number.parseInt(process.env.PORT ?? '3000', 10) || 3000;
serve({ fetch: rootApp.fetch, port }, () => {
  console.log(`TRAPDOOR localhost simulator listening at http://localhost:${port}`);
});
