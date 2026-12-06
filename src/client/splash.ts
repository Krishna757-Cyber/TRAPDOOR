import { requestExpandedMode } from '@devvit/web/client';
import type { ApiResult, InitData } from '../shared/api';

const startBtn = document.getElementById('start-btn');
const dayLabel = document.getElementById('day-label');
const streakPill = document.getElementById('streak-pill');
const streakVal = document.getElementById('streak-val');
const countdownPill = document.getElementById('countdown-pill');
const investigatorsPill = document.getElementById('investigators-pill');
const tierPips = document.getElementById('tier-pips');
const guestNote = document.getElementById('guest-note');
const starterTray = document.getElementById('starter-tray');

const SPLASH_COLOURS = ['#E0533F', '#3F7FE6', '#F2C14E', '#43A878'] as const;

function renderMiniStarters(ids: readonly number[]): void {
  if (!starterTray) return;
  const slots = Array.from(starterTray.querySelectorAll('.mini-card'));
  const ns = 'http://www.w3.org/2000/svg';
  ids.slice(0, 3).forEach((cardId, idx) => {
    const slot = slots[idx];
    if (!slot) return;
    slot.innerHTML = '';
    const shapeIdx = Math.floor(cardId / 12) % 4;
    const colourIdx = Math.floor((cardId % 12) / 3) % 4;
    const qty = (cardId % 3) + 1;
    const fill = SPLASH_COLOURS[colourIdx] ?? '#E0533F';

    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 38 52');
    svg.setAttribute('width', '34');
    svg.setAttribute('height', '48');
    svg.setAttribute('aria-hidden', 'true');

    const ys = qty === 1 ? [26] : qty === 2 ? [17, 35] : [13, 26, 39];
    const r = qty === 3 ? 5.2 : 6.4;
    for (const cy of ys) {
      let el: SVGElement;
      if (shapeIdx === 0) {
        el = document.createElementNS(ns, 'circle');
        el.setAttribute('cx', '19');
        el.setAttribute('cy', String(cy));
        el.setAttribute('r', String(r));
      } else if (shapeIdx === 1) {
        el = document.createElementNS(ns, 'path');
        el.setAttribute(
          'd',
          `M19 ${cy - r} L${19 + r} ${cy + r} H${19 - r} Z`
        );
      } else if (shapeIdx === 2) {
        el = document.createElementNS(ns, 'rect');
        el.setAttribute('x', String(19 - r));
        el.setAttribute('y', String(cy - r));
        el.setAttribute('width', String(r * 2));
        el.setAttribute('height', String(r * 2));
        el.setAttribute('rx', '1.5');
      } else {
        el = document.createElementNS(ns, 'path');
        const s = r * 1.1;
        el.setAttribute(
          'd',
          `M19 ${cy - s} L${19 + s * 0.35} ${cy - s * 0.25} L${19 + s} ${cy - s * 0.15} L${19 + s * 0.45} ${cy + s * 0.35} L${19 + s * 0.65} ${cy + s} L19 ${cy + s * 0.6} L${19 - s * 0.65} ${cy + s} L${19 - s * 0.45} ${cy + s * 0.35} L${19 - s} ${cy - s * 0.15} L${19 - s * 0.35} ${cy - s * 0.25} Z`
        );
      }
      el.setAttribute('fill', fill);
      el.setAttribute('stroke', '#0C1324');
      el.setAttribute('stroke-width', '1.2');
      svg.appendChild(el);
    }
    slot.appendChild(svg);
  });
}

renderMiniStarters([0, 13, 24]);

if (startBtn instanceof HTMLButtonElement) {
  startBtn.addEventListener('click', (event: MouseEvent) => {
    try {
      requestExpandedMode(event, 'game');
    } catch {
      if (window.parent !== window) {
        window.parent.postMessage(
          { type: 'trapdoor-local-expand', entry: 'game' },
          '*'
        );
      } else {
        window.location.assign('/index.html');
      }
    }
  });
}

let targetMidnightMs = 0;

function updateCountdown(): void {
  if (!countdownPill || !targetMidnightMs) return;
  const sec = Math.max(0, Math.floor((targetMidnightMs - Date.now()) / 1000));
  const h = String(Math.floor(sec / 3600)).padStart(2, '0');
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  countdownPill.textContent = `Resets ${h}:${m}:${s}`;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function isInitPayload(v: unknown): v is ApiResult<InitData> {
  if (!isRecord(v) || typeof v.ok !== 'boolean') return false;
  if (!v.ok) return isRecord(v.error);
  return isRecord(v.data) && typeof v.data.dayNumber === 'number';
}

async function hydrateSplash(): Promise<void> {
  try {
    const res = await fetch('/api/init');
    const json: unknown = await res.json();
    if (!res.ok || !isInitPayload(json) || !json.ok) {
      return;
    }

    const d = json.data;
    if (dayLabel) {
      dayLabel.textContent = `NO. ${String(d.dayNumber).padStart(3, '0')} · ${d.weekday.toUpperCase()}`;
    }

    targetMidnightMs = Date.parse(d.endsAtUtc);
    updateCountdown();
    window.setInterval(updateCountdown, 1000);

    if (investigatorsPill) {
      investigatorsPill.textContent =
        d.investigatorsToday !== null && d.investigatorsToday >= 3
          ? `${d.investigatorsToday} investigating today`
          : 'Be among the first';
    }

    if (tierPips) {
      const children = Array.from(tierPips.children);
      children.forEach((el, idx) => {
        if (idx < d.tier) el.classList.add('on');
        else el.classList.remove('on');
      });
    }

    if (d.starters && d.starters.length === 3) {
      renderMiniStarters(d.starters);
    }

    if (d.me.signedIn && streakPill && streakVal) {
      streakPill.hidden = false;
      streakVal.textContent = String(d.me.streak);
    }

    if (startBtn) {
      if (!d.me.signedIn) {
        startBtn.textContent = 'Try a practice machine';
      } else if (d.state === 'finished') {
        startBtn.textContent = 'Today’s report';
      } else if (d.state === 'inProgress' && d.progress) {
        startBtn.textContent = `Continue · ${d.progress.experiments.length} of 8 used`;
      } else {
        startBtn.textContent = 'Start investigating';
      }
    }

    if (guestNote) {
      guestNote.textContent = d.me.signedIn
        ? ''
        : 'Log in to Reddit to play today’s machine.';
    }
  } catch {
    // Keep splash functional even on slow initial fetch
  }
}

void hydrateSplash();
