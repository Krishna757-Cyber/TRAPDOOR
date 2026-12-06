import { useCallback, useEffect, useState } from 'react';
import { soundEngine } from '../audio/sound';

export function useReducedMotion(userOverride: boolean): boolean {
  const [osPrefers, setOsPrefers] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setOsPrefers(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return userOverride || osPrefers;
}

export function useCountdown(targetIso: string): string {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const targetMs = Date.parse(targetIso);
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hrs = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const secs = String(diffSec % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

export function useAnnounce() {
  const [announcement, setAnnouncement] = useState('');
  const announce = useCallback((msg: string) => {
    setAnnouncement('');
    window.requestAnimationFrame(() => setAnnouncement(msg));
  }, []);
  return { announcement, announce };
}

export function useSound(enabled: boolean) {
  useEffect(() => {
    soundEngine.setEnabled(enabled);
  }, [enabled]);

  return soundEngine;
}
