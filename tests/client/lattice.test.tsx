// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ALL_CARDS, idOf } from '../../src/shared';
import type { LatticeNodeState } from '../../src/client/components/LatticeMini2D';
import { LatticeView } from '../../src/client/lattice3d/LatticeView';
import { computeFloodOrder } from '../../src/client/lattice3d/flood';
import { FrameTimeGuard } from '../../src/client/lattice3d/guard';
import { ALL_NODE_POSITIONS } from '../../src/client/lattice3d/layout';

describe('Phase 5 3D lattice logic, guard, and accessibility fallback', () => {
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

  it('trips FrameTimeGuard when average frame time exceeds 40 ms for 2 seconds', () => {
    const guard = new FrameTimeGuard(40, 2000);
    expect(guard.isTripped()).toBe(false);
    let ts = 0;
    for (let i = 0; i < 40; i++) {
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
});
