// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ALL_CARDS, idOf } from '../../src/shared';
import type { LatticeNodeState } from '../../src/client/components/LatticeMini2D';
import { LatticeView } from '../../src/client/lattice3d/LatticeView';
import { computeFloodOrder } from '../../src/client/lattice3d/flood';
import { FrameTimeGuard } from '../../src/client/lattice3d/guard';
import { ALL_NODE_POSITIONS } from '../../src/client/lattice3d/layout';

describe('Phase 5 3D lattice logic, guard, and accessibility fallback', () => {
  afterEach(() => {
    cleanup();
    window.history.replaceState({}, '', '/');
    vi.restoreAllMocks();
  });

  it('assigns 48 unique 3D positions in the 4x4x3 grid', () => {
    const coords = new Set(ALL_NODE_POSITIONS.map((p) => p.join(',')));
    expect(coords.size).toBe(48);
  });

  it('computes deterministic BFS flood order covering every accepted node once', () => {
    const accepted = [
      idOf('circle', 'red', 1),
      idOf('circle', 'red', 2),
      idOf('triangle', 'red', 2),
      idOf('star', 'green', 3),
    ];
    const order1 = computeFloodOrder({
      acceptedIds: accepted,
      startId: accepted[0]!,
    });
    const order2 = computeFloodOrder({
      acceptedIds: accepted,
      startId: accepted[0]!,
    });
    expect(order1).toEqual(order2);
    expect(new Set(order1).size).toBe(accepted.length);
    expect(order1[0]).toBe(accepted[0]);
  });

  it('ignores startup frames within 600ms warmup and trips FrameTimeGuard after sustained slow frames', () => {
    const guard = new FrameTimeGuard(40, 2000, 600, 8);
    expect(guard.isTripped()).toBe(false);
    // Slow startup frames within first 600ms / 8 frames must not trip guard
    let ts = 0;
    for (let i = 0; i < 8; i++) {
      ts += 70;
      guard.record(120, ts);
    }
    expect(guard.isTripped()).toBe(false);

    // Sustained >40ms frames spanning 2s post-warmup trip guard cleanly
    for (let i = 0; i < 45; i++) {
      ts += 55;
      guard.record(55, ts);
    }
    expect(guard.isTripped()).toBe(true);
  });

  it('renders 2D fallback and hidden screen-reader table when reducedMotion is enabled', () => {
    const states = new Map<number, LatticeNodeState>();
    for (const c of ALL_CARDS) {
      states.set(c.id, c.colour === 'red' ? 'revealed-accepted' : 'revealed-rejected');
    }
    render(
      <LatticeView
        mode="reveal"
        states={states}
        revealed
        reducedMotion
      />
    );
    expect(screen.getByText('Qty 1')).toBeTruthy();
    expect(screen.getByText('one red circle')).toBeTruthy();
  });

  it('respects ?lattice=2d query override and logs explicit fallback reason', () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    window.history.replaceState({}, '', '/?lattice=2d');
    const states = new Map<number, LatticeNodeState>();
    for (const c of ALL_CARDS) states.set(c.id, 'unknown');

    render(<LatticeView mode="atlas" states={states} revealed reducedMotion={false} />);
    expect(screen.getByText(/Lattice 2D \(query-2d\)/)).toBeTruthy();
    expect(infoSpy).toHaveBeenCalledWith(
      '[TRAPDOOR Lattice] 2D fallback active:',
      'query-2d'
    );
  });
});
