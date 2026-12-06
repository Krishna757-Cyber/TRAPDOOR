export class FrameTimeGuard {
  private readonly samples: { ts: number; dt: number }[] = [];
  private tripped = false;
  private readonly thresholdMs: number;
  private readonly windowMs: number;

  constructor(thresholdMs = 40, windowMs = 2000) {
    this.thresholdMs = thresholdMs;
    this.windowMs = windowMs;
  }

  isTripped(): boolean {
    return this.tripped;
  }

  record(frameTimeMs: number, nowMs: number): boolean {
    if (this.tripped) return true;
    this.samples.push({ ts: nowMs, dt: frameTimeMs });

    const cutoff = nowMs - this.windowMs;
    while (this.samples.length > 0 && this.samples[0]!.ts < cutoff) {
      this.samples.shift();
    }

    if (this.samples.length >= 10) {
      const span = nowMs - this.samples[0]!.ts;
      if (span >= this.windowMs * 0.8) {
        const avg =
          this.samples.reduce((sum, s) => sum + s.dt, 0) / this.samples.length;
        if (avg > this.thresholdMs) {
          this.tripped = true;
          return true;
        }
      }
    }
    return false;
  }
}

export function computeTargetDpr(): number {
  if (typeof window === 'undefined') return 1;
  const nav = navigator as unknown as {
    deviceMemory?: number;
    hardwareConcurrency?: number;
  };
  const lowEnd =
    (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4) ||
    (typeof nav.hardwareConcurrency === 'number' &&
      nav.hardwareConcurrency <= 4);
  const raw = window.devicePixelRatio || 1;
  return Math.min(raw, lowEnd ? 1.5 : 2);
}

export function isWebGLAvailable(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      canvas.getContext('webgl2') ||
        canvas.getContext('webgl') ||
        canvas.getContext('experimental-webgl')
    );
  } catch {
    return false;
  }
}
