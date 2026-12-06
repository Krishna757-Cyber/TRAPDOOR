export const EN_STRINGS = {
  'app.name': 'TRAPDOOR',
  'app.subtitle': 'The Daily Descent',
  'splash.start': 'Start investigating',
  'splash.continue': 'Continue · {used} of 8 used',
  'splash.report': 'Today’s report',
  'splash.practice': 'Try a practice machine',
  'splash.loggedOut': 'Log in to Reddit to play today’s machine.',
  'splash.promise': 'One machine. One hidden rule. Eight experiments.',
  'splash.investigating': '{n} investigating today',
  'splash.beFirst': 'Be among the first',
  'brief.title': 'The machine accepted these three.',
  'brief.sub': 'What do you think it likes?',
  'brief.fine': 'You can change your mind later. The point is to test it.',
  'guess.else': 'Something else',
  'guess.none': 'No idea yet',
  'test.pass': 'It will pass',
  'test.fail': 'It will fail',
  'test.accepted': 'Accepted',
  'test.rejected': 'Rejected',
  'test.surprise': 'Surprise! That’s worth knowing.',
  'test.broke': 'You broke your first guess.',
  'test.nudge': 'Everything so far fits your guess. What would break it?',
  'test.counter': 'Experiment {i} / 8',
  'test.build': 'Build my theory',
  'test.selectHint': 'Tap any card below, then predict whether it passes or fails.',
  'test.map': 'Map',
  'theory.empty': 'Build your theory',
  'theory.explains': 'Explains {n} of {m} observations',
  'theory.contradicts': 'Your theory contradicts {n} of your observations.',
  'theory.submit': 'Test my theory',
  'theory.wrong': '{n} of 48 cards disagree. {k} tries left.',
  'theory.addClause': 'Add a condition',
  'theory.removeClause': 'Remove second condition',
  'theory.templatePrompt': 'Choose a rule structure:',
  'reveal.solved': 'Trap broken.',
  'reveal.jammed': 'The machine jammed.',
  'reveal.jammedPlate': 'THE MACHINE JAMMED',
  'reveal.continue': 'Continue',
  'reveal.skip': 'Skip',
  'reveal.seeResults': 'See results',
  'lesson.guess': 'Your first guess: {label}.',
  'lesson.broken': 'Broken at experiment {i}: {card} was {verdict}.',
  'lesson.survived': 'Your first guess survived.',
  'result.share': 'Share result',
  'result.copied': 'Share text copied!',
  'result.atlas': 'Open the Atlas',
  'result.practice': 'Practice past machines',
  'result.report': 'The Collective Mind',
  'result.empty':
    'Be among the first investigators. The report appears when 10 people have finished.',
  'result.edu': 'Educational, not a psychological assessment.',
  'result.beacon': 'Leave my beacon on the Atlas',
  'result.beaconHelp':
    'Shows your Reddit avatar on the card where you first broke your theory.',
  'result.next': 'Next machine in {time}',
  'result.join': 'Join r/{sub} for tomorrow’s machine',
  'result.leaderboard': 'Investigator Leaderboard',
  'result.hideLink': 'Hide me',
  'atlas.title': 'Collective Atlas',
  'atlas.compare': 'Compare with the crowd',
  'atlas.close': 'Back to report',
  'atlas.nodeSummary':
    '{tested} tested · {pct}% accepted · {counter} first broke their guess here',
  'settings.title': 'Settings',
  'settings.sound': 'Sound',
  'settings.motion': 'Reduced motion',
  'settings.contrast': 'High contrast',
  'settings.hide': 'Hide me from leaderboards and the Atlas',
  'settings.store':
    'We store your Reddit ID, game progress, scores, streak and these settings. Nothing else.',
  'settings.reset': 'Reset my progress',
  'settings.resetConfirm':
    'This deletes your progress, streak and scores for TRAPDOOR. It cannot be undone.',
  'settings.resetAction': 'Delete my progress',
  'settings.cancel': 'Cancel',
  'error.retry': 'The machine is warming up. Tap to retry.',
  'error.generic': 'Something jammed. Tap to retry.',
  'tutorial.1': 'Tap what you think it likes.',
  'tutorial.2': 'Now test a card. Pick one that could prove you wrong.',
  'tutorial.3': 'Each stamp is a clue.',
  'tutorial.4': 'Ready? Build your theory.',
  'tutorial.5': 'That’s the loop. Tomorrow’s machine is harder.',
  'tutorial.skip': 'Skip intro',
  'practice.badge': 'Practice',
  'practice.pickTitle': 'Practice Archive',
  'practice.back': 'Back to today’s machine',
  'practice.empty': 'Finish a machine to unlock replays.',
} as const;

export type CopyKey = keyof typeof EN_STRINGS;

export function t(
  key: CopyKey,
  vars?: Record<string, string | number>
): string {
  let str: string = EN_STRINGS[key];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}
