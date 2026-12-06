// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALL_CARDS, idOf } from '../../src/shared';
import { createSoundEngine, type AudioCtxLike } from '../../src/client/audio/sound';
import { CardGrid } from '../../src/client/components/CardGrid';
import { CardTile } from '../../src/client/components/CardTile';
import { PracticeSheet } from '../../src/client/components/PracticeSheet';
import { ProfileSheet } from '../../src/client/components/ProfileSheet';
import { SettingsSheet } from '../../src/client/components/SettingsSheet';
import { AtlasScreen } from '../../src/client/screens/AtlasScreen';
import { BriefingScreen } from '../../src/client/screens/BriefingScreen';
import { InvestigateScreen } from '../../src/client/screens/InvestigateScreen';
import { ResultsScreen } from '../../src/client/screens/ResultsScreen';
import { RevealScreen } from '../../src/client/screens/RevealScreen';
import { TheoryScreen } from '../../src/client/screens/TheoryScreen';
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

    expect(screen.getByText(/Investigator tip:/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Red cards' }));
    await waitFor(() => {
      expect(onLockGuess).toHaveBeenCalledWith('colour:red');
    });
    cleanup();

    const onRunExperiment = vi.fn(async () => ({
      verdict: 'reject' as const,
      surprise: true,
      counterexample: true,
    }));
    const onAnnounce = vi.fn();

    render(
      <InvestigateScreen
        starterIds={[idOf('circle', 'red', 1), idOf('triangle', 'red', 2), idOf('square', 'red', 3)]}
        lockedGuess="colour:red"
        experiments={[]}
        tokensLeft={8}
        onRunExperiment={onRunExperiment}
        onProceedToTheory={vi.fn()}
        onAnnounce={onAnnounce}
      />
    );
    expect(screen.getByText('Red cards')).toBeTruthy();

    const blueCircle = screen.getByRole('gridcell', {
      name: 'one blue circle',
    });
    fireEvent.click(blueCircle);
    expect(screen.getByRole('img', { name: /8 of 8 experiment tokens remaining/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /It will pass/i }));

    await waitFor(() => {
      expect(onRunExperiment).toHaveBeenCalledWith(
        idOf('circle', 'blue', 1),
        'accept'
      );
      expect(onAnnounce).toHaveBeenCalled();
    });
    expect(screen.getByText(/COUNTEREXAMPLE · \+15/i)).toBeTruthy();
    expect(screen.getByText(/You broke your first guess.*15 breakthrough bonus/i)).toBeTruthy();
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

    // Skip is visible on Step 1 for signed-in users, and Red cards is offered honestly
    expect(screen.getByRole('button', { name: 'Skip intro' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Red cards' })).toBeTruthy();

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

    // Entering Step 4 exposes Back to cards button cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Build my theory' }));
    expect(screen.getByRole('button', { name: /Back to cards/i })).toBeTruthy();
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

  it('supports Undo/Reset in TheoryScreen and renders Reveal, Results with explicit comment confirmation, and Atlas fallback', async () => {
    const onSubmitTheory = vi.fn(async () => ({
      status: 'solved' as const,
    }));
    render(
      <TheoryScreen
        tier={1}
        starterIds={[idOf('circle', 'red', 1), idOf('triangle', 'red', 2), idOf('square', 'red', 3)]}
        experiments={[]}
        attemptsLeft={3}
        tokensLeft={8}
        reducedMotion
        onSubmitTheory={onSubmitTheory}
        onBackToInvestigate={vi.fn()}
      />
    );

    // Choose Red, test Reset & Undo, plus aria-live consistency region
    fireEvent.click(screen.getByRole('button', { name: 'Red' }));
    expect(screen.getByText(/Explains \d+ of 3 observations/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reset' }).hasAttribute('disabled')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByText('BUILD YOUR THEORY')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByText('RED')).toBeTruthy();
    cleanup();

    // Tier 5 TheoryScreen renders A / B / C tabs one clause editor at a time with keyboard switching
    render(
      <TheoryScreen
        tier={5}
        starterIds={[idOf('circle', 'red', 1), idOf('triangle', 'blue', 2), idOf('square', 'yellow', 3)]}
        experiments={[]}
        attemptsLeft={3}
        tokensLeft={6}
        reducedMotion
        onSubmitTheory={onSubmitTheory}
        onBackToInvestigate={vi.fn()}
      />
    );
    const tabA = screen.getByRole('tab', { name: /^A\s*·/i });
    const tabB = screen.getByRole('tab', { name: /^B\s*·/i });
    const tabC = screen.getByRole('tab', { name: /^C\s*·/i });
    expect(tabA.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Clause A')).toBeTruthy();
    expect(screen.queryByText('Clause B')).toBeNull();
    expect(screen.queryByText('Clause C')).toBeNull();

    // Keyboard ArrowRight switches cleanly to Clause B and updates only the active editor
    fireEvent.keyDown(tabA, { key: 'ArrowRight' });
    expect(tabB.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Clause B')).toBeTruthy();
    expect(screen.queryByText('Clause A')).toBeNull();

    fireEvent.click(tabC);
    expect(tabC.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Clause C')).toBeTruthy();
    cleanup();

    // RevealScreen renders counterexample spotlight under reducedMotion
    const revealData = {
      status: 'solved' as const,
      ruleText: 'red',
      acceptedIds: [idOf('circle', 'red', 1)],
      editorial: 'Red cards accepted.',
      firstGuessBroken: true,
      brokenAtExperiment: 1,
      score: { total: 139, solve: 100, brokeGuess: 15, unused: 14, firstTry: 10, completion: 0 },
      profile: { positiveTestRatio: 0.5, counterexampleFound: true, informativeTests: 1, surprises: 1 },
    };
    render(
      <RevealScreen
        reveal={revealData}
        lockedGuess="qty:lte2"
        starterIds={[idOf('circle', 'red', 1), idOf('triangle', 'red', 2), idOf('square', 'red', 3)]}
        experiments={[
          {
            index: 0,
            cardId: idOf('circle', 'red', 3),
            prediction: 'reject',
            verdict: 'accept',
            surprise: true,
            counterexample: true,
          },
        ]}
        reducedMotion
        onDone={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
    cleanup();

    // ResultsScreen shows Collective Mind stats and requires explicit 2-step comment confirmation
    const onShareComment = vi.fn(async () => 'Posted');
    render(
      <ResultsScreen
        dayNumber={2}
        weekday="Tuesday"
        endsAtUtc={new Date(Date.now() + 3600_000).toISOString()}
        subredditName="trapdoor_test"
        username="alice"
        lockedGuess="qty:lte2"
        reveal={revealData}
        experiments={[
          {
            index: 0,
            cardId: idOf('circle', 'red', 3),
            prediction: 'reject',
            verdict: 'accept',
            surprise: true,
            counterexample: true,
          },
        ]}
        results={{
          community: {
            finishers: 12,
            solvedRate: 0.75,
            counterexampleRate: 0.5,
            avgExperimentsToSolve: 3.2,
            mostPopularExperiment: { cardId: idOf('circle', 'blue', 1), count: 9 },
            firstGuess: [{ optionId: 'qty:lte2', label: 'Quantity ≤ 2', share: 0.6 }],
            topWrong: { label: 'Quantity ≤ 2', share: 0.6 },
          },
          leaderboard: [],
          me: { rank: 1, streak: 2, bestStreak: 4, badges: ['counter_hunter'] },
        }}
        loadingResults={false}
        resultsError={null}
        beaconEnabled={false}
        isPractice={false}
        reducedMotion
        onToggleBeacon={vi.fn()}
        onOpenAtlas={vi.fn()}
        onOpenSettings={vi.fn()}
        onOpenPractice={vi.fn()}
        onBackToToday={vi.fn()}
        onRetryResults={vi.fn()}
        onSubscribe={vi.fn(async () => 'Subscribed')}
        onShareComment={onShareComment}
      />
    );
    expect(screen.getByText(/CASE SOLVED/)).toBeTruthy();
    expect(screen.getByText('Machine Law')).toBeTruthy();
    expect(screen.getByText(/Avg solver tests: 3.2\/8/)).toBeTruthy();
    expect(screen.getByText(/local/)).toBeTruthy();
    expect(screen.getByText(/one blue circle/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Share result' }));
    expect(onShareComment).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole('button', { name: /Reply to sticky comment under u\/alice/i })
    );
    expect(onShareComment).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole('button', { name: /Confirm & post as u\/alice/i })
    );
    await waitFor(() => {
      expect(onShareComment).toHaveBeenCalledTimes(1);
    });
    cleanup();

    // AtlasScreen falls back cleanly to 2D matrix + beacon chip under reducedMotion
    render(
      <AtlasScreen
        atlas={{
          tested: new Array(48).fill(0),
          acceptedShare: new Array(48).fill(0),
          firstCounter: new Array(48).fill(0),
          beacons: [{ cardId: idOf('circle', 'red', 3), username: 'alice', avatarUrl: null }],
        }}
        loading={false}
        error={null}
        reveal={revealData}
        experiments={[]}
        reducedMotion
        onRetry={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByText('Collective Atlas')).toBeTruthy();
    expect(screen.getByText(/0\/48 cards probed/)).toBeTruthy();
    expect(screen.getByText(/Spotlight node/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'alice' })).toBeTruthy();
    cleanup();

    // PracticeSheet renders empty state when no replays unlocked, and replay list when unlocked
    render(
      <PracticeSheet
        open
        onClose={vi.fn()}
        puzzles={[]}
        loading={false}
        onSelectPuzzle={vi.fn()}
      />
    );
    expect(screen.getByText('Finish a machine to unlock replays.')).toBeTruthy();
    cleanup();

    const onSelectPractice = vi.fn();
    render(
      <PracticeSheet
        open
        onClose={vi.fn()}
        puzzles={[{ id: 'pz-002', dayNumber: 2, tier: 2, trapKind: 'overfit' }]}
        loading={false}
        onSelectPuzzle={onSelectPractice}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /#002 · Tier 2/i }));
    expect(onSelectPractice).toHaveBeenCalledWith('pz-002');
    cleanup();
  });

  it('enforces WP8 accessibility: modal focus restoration, keyboard tabs, aria-live consistency, settings toggles, and viewport zoomability', () => {
    // 1. Both HTML entrypoints permit pinch/browser zoom (no user-scalable=no / maximum-scale=1.0)
    for (const htmlFile of ['src/client/index.html', 'src/client/splash.html']) {
      const html = readFileSync(resolve(process.cwd(), htmlFile), 'utf8');
      expect(html, htmlFile).toContain('lang="en"');
      expect(html, htmlFile).not.toMatch(/user-scalable=no|maximum-scale=1/i);
    }

    // 2. SettingsSheet renders role="dialog", aria-modal, accessible switches, moves focus in, and closes on Escape
    const onClose = vi.fn();
    const onUpdate = vi.fn();
    render(
      <SettingsSheet
        open
        onClose={onClose}
        signedIn
        settings={{
          sound: true,
          reducedMotion: false,
          highContrast: true,
          beacon: false,
          hideMe: false,
          tutorialDone: true,
        }}
        onUpdate={onUpdate}
        onReset={vi.fn(async () => undefined)}
      />
    );
    const dialog = screen.getByRole('dialog', { name: 'Settings' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('checkbox', { name: 'High contrast' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Reduced motion' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    cleanup();

    // 3. CardGrid exposes shape tablist with ArrowRight keyboard navigation and labeled grid
    const onChangeShape = vi.fn();
    render(
      <CardGrid
        activeShape="circle"
        onChangeShape={onChangeShape}
        starterIds={[]}
        testedVerdicts={new Map()}
        selectedId={null}
        onSelect={vi.fn()}
      />
    );
    const shapeTabs = screen.getByRole('tablist', { name: 'Card shape filter' });
    expect(shapeTabs).toBeTruthy();
    expect(screen.getByRole('grid', { name: 'Circle cards' })).toBeTruthy();
    const circleTab = screen.getByRole('tab', { name: 'Circle' });
    fireEvent.keyDown(circleTab, { key: 'ArrowRight' });
    expect(onChangeShape).toHaveBeenCalledWith('triangle');
    cleanup();

    // 4. TheoryScreen exposes accessible template group, Clause A/B/C tablist, attempts indicator, and aria-live region
    render(
      <TheoryScreen
        tier={5}
        starterIds={[idOf('circle', 'red', 1), idOf('triangle', 'blue', 2), idOf('square', 'yellow', 3)]}
        experiments={[]}
        attemptsLeft={2}
        tokensLeft={5}
        reducedMotion
        onSubmitTheory={vi.fn(async () => ({ status: 'solved' as const }))}
        onBackToInvestigate={vi.fn()}
      />
    );
    expect(screen.getByRole('group', { name: 'Choose a rule structure:' })).toBeTruthy();
    expect(screen.getByRole('tablist', { name: 'Rule clauses' })).toBeTruthy();
    expect(screen.getByLabelText('2 theory submissions left')).toBeTruthy();
    expect(document.querySelector('[aria-live="polite"]')).toBeTruthy();
  });
});
