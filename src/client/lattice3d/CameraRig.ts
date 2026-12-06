import { Vector3, type PerspectiveCamera } from 'three';

export type AxisSnap = 'shape' | 'colour' | 'qty' | 'threeQuarter';

const HOME_RADIUS = 12.9;
const HOME_THETA = 0.69;
const HOME_PHI = 1.13;

export class CameraRig {
  private theta = HOME_THETA;
  private phi = HOME_PHI;
  private radius = HOME_RADIUS;

  private targetTheta = HOME_THETA;
  private targetPhi = HOME_PHI;
  private targetRadius = HOME_RADIUS;

  private lastInteractionAt = -10_000;
  private snapAnim: {
    startAt: number;
    duration: number;
    fromTheta: number;
    fromPhi: number;
    fromRadius: number;
    toTheta: number;
    toPhi: number;
    toRadius: number;
  } | null = null;

  private readonly lookTarget = new Vector3(0, 0, 0);

  markInteraction(nowMs: number): void {
    this.lastInteractionAt = nowMs;
    this.snapAnim = null;
  }

  rotateBy(dTheta: number, dPhi: number, nowMs: number): void {
    this.markInteraction(nowMs);
    this.targetTheta += dTheta;
    this.targetPhi = Math.max(0.35, Math.min(2.6, this.targetPhi + dPhi));
  }

  zoomBy(deltaRadius: number, nowMs: number): void {
    this.markInteraction(nowMs);
    this.targetRadius = Math.max(7, Math.min(16, this.targetRadius + deltaRadius));
  }

  snapTo(axis: AxisSnap, nowMs: number): void {
    let toTheta = HOME_THETA;
    let toPhi = HOME_PHI;
    let toRadius = HOME_RADIUS;
    let duration = 450;

    if (axis === 'shape') {
      toTheta = Math.PI / 2;
      toPhi = Math.PI / 2;
      toRadius = 11.5;
    } else if (axis === 'colour') {
      toTheta = 0.001;
      toPhi = 0.36;
      toRadius = 11.5;
    } else if (axis === 'qty') {
      toTheta = 0;
      toPhi = Math.PI / 2;
      toRadius = 11.5;
    } else {
      duration = 700;
    }

    this.lastInteractionAt = nowMs;
    this.snapAnim = {
      startAt: nowMs,
      duration,
      fromTheta: this.theta,
      fromPhi: this.phi,
      fromRadius: this.radius,
      toTheta,
      toPhi,
      toRadius,
    };
  }

  update(camera: PerspectiveCamera, nowMs: number, dtSec: number): boolean {
    let moving = false;

    if (this.snapAnim) {
      const p = Math.min(1, (nowMs - this.snapAnim.startAt) / this.snapAnim.duration);
      const eased = 1 - Math.pow(1 - p, 3);
      this.theta =
        this.snapAnim.fromTheta +
        (this.snapAnim.toTheta - this.snapAnim.fromTheta) * eased;
      this.phi =
        this.snapAnim.fromPhi +
        (this.snapAnim.toPhi - this.snapAnim.fromPhi) * eased;
      this.radius =
        this.snapAnim.fromRadius +
        (this.snapAnim.toRadius - this.snapAnim.fromRadius) * eased;
      this.targetTheta = this.theta;
      this.targetPhi = this.phi;
      this.targetRadius = this.radius;
      if (p >= 1) {
        this.snapAnim = null;
      }
      moving = true;
    } else {
      if (nowMs - this.lastInteractionAt > 3000) {
        this.targetTheta += 0.05 * dtSec;
      }
      const dT = this.targetTheta - this.theta;
      const dP = this.targetPhi - this.phi;
      const dR = this.targetRadius - this.radius;
      if (Math.abs(dT) > 0.0005 || Math.abs(dP) > 0.0005 || Math.abs(dR) > 0.0005) {
        this.theta += dT * 0.12;
        this.phi += dP * 0.12;
        this.radius += dR * 0.12;
        moving = true;
      }
    }

    const sinPhi = Math.sin(this.phi);
    camera.position.set(
      this.radius * sinPhi * Math.sin(this.theta),
      this.radius * Math.cos(this.phi),
      this.radius * sinPhi * Math.cos(this.theta)
    );
    camera.lookAt(this.lookTarget);
    return moving || nowMs - this.lastInteractionAt > 3000;
  }
}
