export class FrameTimeGuard {
  private readonly samples: { ts: number; dt: number }[] = [];
  private tripped = false;
  private startTs: number | null = null;
  private framesSeen = 0;
  private readonly thresholdMs: number;
  private readonly windowMs: number;
  private readonly warmupMs: number;
  private readonly warmupFrames: number;

  constructor(
    thresholdMs = 40,
    windowMs = 2000,
    warmupMs = 600,
    warmupFrames = 8
  ) {
    this.thresholdMs = thresholdMs;
    this.windowMs = windowMs;
    this.warmupMs = warmupMs;
    this.warmupFrames = warmupFrames;
  }

  isTripped(): boolean {
    return this.tripped;
  }

  record(frameTimeMs: number, nowMs: number): boolean {
    if (this.tripped) return true;
    this.framesSeen++;
    if (this.startTs === null) {
      this.startTs = nowMs;
    }
    if (
      this.framesSeen <= this.warmupFrames ||
      nowMs - this.startTs < this.warmupMs
    ) {
      return false;
    }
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
  return Math.min(raw, lowEnd ? 1.25 : 1.5);
}

export type LatticeQueryOverride = '2d' | '3d' | null;

export function getLatticeQueryOverride(): LatticeQueryOverride {
  if (typeof window === 'undefined') return null;
  const flag = new URLSearchParams(window.location.search).get('lattice');
  if (flag === '2d' || flag === '3d') return flag;
  return null;
}

export function logLatticeFallback(reason: string): void {
  console.info('[TRAPDOOR Lattice] 2D fallback active:', reason);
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
