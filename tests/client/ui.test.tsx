// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_CARDS, idOf } from '../../src/shared';
import { createSoundEngine, type AudioCtxLike } from '../../src/client/audio/sound';
import { CardTile } from '../../src/client/components/CardTile';
import { ProfileSheet } from '../../src/client/components/ProfileSheet';
import { BriefingScreen } from '../../src/client/screens/BriefingScreen';
import { InvestigateScreen } from '../../src/client/screens/InvestigateScreen';
import { TutorialFlow } from '../../src/client/screens/TutorialFlow';

const mockRequestExpandedMode = vi.fn();

vi.mock('@devvit/web/client', () => ({
  context: {
    username: 'tester',
    userId: 't2_tester',
    subredditName: 'trapdoor_test',
  },
  requestExpandedMode: mockRequestExpandedMode,
}));

function makeMockAudioContext(): AudioCtxLike {
  const makeGain = () =>
    ({
      gain: {
        value: 0,
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    }) as unknown as GainNode;
  const makeOsc = () =>
    ({
      type: 'sine',
      frequency: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    }) as unknown as OscillatorNode;
  const makeFilter = () =>
    ({
      type: 'bandpass',
      frequency: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    }) as unknown as BiquadFilterNode;
  const makeBufferSource = () =>
    ({
      buffer: null,
      connect: vi.fn(),
      start: vi.fn(),
    }) as unknown as AudioBufferSourceNode;

  return {
    state: 'running',
    currentTime: 0,
    sampleRate: 44100,
    destination: {} as AudioNode,
    resume: vi.fn(async () => undefined),
    createGain: vi.fn(makeGain),
    createOscillator: vi.fn(makeOsc),
    createBiquadFilter: vi.fn(makeFilter),
    createBufferSource: vi.fn(makeBufferSource),
    createBuffer: () =>
      ({
        getChannelData: () => new Float32Array(2048),
      }) as unknown as AudioBuffer,
  };
}

describe('Phase 3 & 4 UI components and audio', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders all 48 cards distinctly with unique aria labels and non-colour pattern defs', () => {
    const { container } = render(
      <div>
        {ALL_CARDS.map((card) => (
          <CardTile key={card.id} id={card.id} />
        ))}
      </div>
    );
    const svgs = container.querySelectorAll('svg');
    expect(svgs).toHaveLength(48);
    const labels = new Set(
      Array.from(container.querySelectorAll('.card-tile')).map((el) =>
        el.getAttribute('aria-label')
      )
    );
    expect(labels.size).toBe(48);
    expect(container.querySelectorAll('pattern').length).toBe(48 * 3);
  });

  it('wires splash CTA to requestExpandedMode("game") and hydrates facts', async () => {
    const html = readFileSync(
      resolve(process.cwd(), 'src/client/splash.html'),
      'utf8'
    );
    const bodyMatch = /<body>([\s\S]*)<\/body>/i.exec(html);
    document.body.innerHTML = bodyMatch?.[1] ?? '';

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          ok: true,
          data: {
            puzzleId: 'pz-001',
            dayNumber: 12,
            weekday: 'Tuesday',
            tier: 2,
            endsAtUtc: new Date(Date.now() + 3600_000).toISOString(),
            investigatorsToday: 14,
            subredditName: 'trapdoor_test',
            me: { signedIn: true, username: 'tester', streak: 3, bestStreak: 5 },
            state: 'inProgress',
            progress: {
              lockedGuess: 'colour:red',
              experiments: [{ index: 0 }, { index: 1 }],
              tokensLeft: 6,
              attemptsLeft: 3,
            },
            settings: {
              sound: true,
              reducedMotion: false,
              highContrast: false,
              beacon: false,
              hideMe: false,
              tutorialDone: true,
            },
          },
        }),
      }))
    );

    vi.resetModules();
    await import('../../src/client/splash');

    await waitFor(() => {
      expect(document.getElementById('start-btn')?.textContent).toContain(
        'Continue · 2 of 8 used'
      );
    });
    expect(document.getElementById('investigators-pill')?.textContent).toBe(
      '14 investigating today'
    );

    document.getElementById('start-btn')?.click();
    expect(mockRequestExpandedMode).toHaveBeenCalledTimes(1);
    expect(mockRequestExpandedMode.mock.calls[0]?.[1]).toBe('game');
  });

  it('drives BriefingScreen hypothesis lock and InvestigateScreen experiment prediction', async () => {
    const onLockGuess = vi.fn();
    render(
      <BriefingScreen
        starters={[idOf('circle', 'red', 1), idOf('triangle', 'red', 2), idOf('square', 'red', 3)]}
        options={[{ id: 'colour:red', label: 'Red cards' }]}
        locking={false}
        onLockGuess={onLockGuess}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Red cards' }));
    await waitFor(() => {
      expect(onLockGuess).toHaveBeenCalledWith('colour:red');
    });

    const onRunExperiment = vi.fn(async () => ({
      verdict: 'reject' as const,
      surprise: true,
      counterexample: true,
    }));
    const onAnnounce = vi.fn();

    render(
      <InvestigateScreen
        starterIds={[idOf('circle', 'red', 1), idOf('triangle', 'red', 2), idOf('square', 'red', 3)]}
        experiments={[]}
        tokensLeft={8}
        onRunExperiment={onRunExperiment}
        onProceedToTheory={vi.fn()}
        onAnnounce={onAnnounce}
      />
    );

    const blueCircle = screen.getByRole('gridcell', {
      name: 'one blue circle',
    });
    fireEvent.click(blueCircle);
    fireEvent.click(screen.getByRole('button', { name: /It will pass/i }));

    await waitFor(() => {
      expect(onRunExperiment).toHaveBeenCalledWith(
        idOf('circle', 'blue', 1),
        'accept'
      );
      expect(onAnnounce).toHaveBeenCalled();
    });
  });

  it('synthesizes Web Audio sound effects via injected AudioContext without throwing', () => {
    const mockCtx = makeMockAudioContext();
    const sound = createSoundEngine(() => mockCtx);
    // Muted until unlock
    sound.playClick();
    expect(mockCtx.createOscillator).not.toHaveBeenCalled();

    sound.unlock();
    sound.playClick();
    sound.playStamp();
    sound.playAccept();
    sound.playReject();
    sound.playTokenClink();
    sound.playRevealSwell();
    sound.playJam();
    expect(mockCtx.createOscillator).toHaveBeenCalled();

    sound.setEnabled(false);
    const prevCalls = (mockCtx.createOscillator as ReturnType<typeof vi.fn>).mock.calls.length;
    sound.playClick();
    expect((mockCtx.createOscillator as ReturnType<typeof vi.fn>).mock.calls.length).toBe(prevCalls);
  });

  it('allows shape switching, map drawer, skip on step 1, and counterexample detection in TutorialFlow', async () => {
    const onDone = vi.fn();
    render(<TutorialFlow signedIn onDone={onDone} />);

    // Skip is visible on Step 1 for signed-in users
    expect(screen.getByRole('button', { name: 'Skip intro' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Quantity ≤ 2' }));
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Triangle' })).toBeTruthy();
    });

    // Switching shape tabs reveals Triangle cards
    fireEvent.click(screen.getByRole('tab', { name: 'Triangle' }));
    expect(screen.getByRole('gridcell', { name: 'one blue triangle' })).toBeTruthy();

    // Map button opens Observed Lattice sheet (with 2D/3D toggle)
    fireEvent.click(screen.getByRole('button', { name: 'Open 2D coverage map' }));
    expect(screen.getByRole('dialog', { name: 'Observed Lattice' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    // Testing a breaking card advances to step 3 and shows Build button
    fireEvent.click(screen.getByRole('gridcell', { name: 'one blue triangle' }));
    fireEvent.click(screen.getByRole('button', { name: /It will pass/i }));
    expect(screen.getByRole('button', { name: 'Build my theory' })).toBeTruthy();
  });

  it('renders Field Dossier badges and weekly trap schedule inside ProfileSheet', () => {
    render(
      <ProfileSheet
        open
        onClose={vi.fn()}
        loading={false}
        error={null}
        onRetry={vi.fn()}
        onOpenPractice={vi.fn()}
        profile={{
          streak: 3,
          bestStreak: 5,
          solves: 4,
          badges: ['counter_hunter'],
          dayNumber: 2,
          weekday: 'Tuesday',
          tier: 2,
        }}
      />
    );
    expect(screen.getByText('Field Dossier')).toBeTruthy();
    expect(screen.getByText(/Counter Hunter/)).toBeTruthy();
    expect(screen.getByText(/Tuesday · TODAY/)).toBeTruthy();
  });
});
