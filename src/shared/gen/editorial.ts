import { cardName, type CardId } from '../cards';
import { acceptsCard, maskOf } from '../mask';
import type { Rule, TrapKind } from '../rule';
import { ruleToText } from '../text';

function findNamedWitness(
  includeMask: bigint,
  excludeMask: bigint
): CardId | null {
  for (let id = 0; id < 48; id++) {
    if (acceptsCard(includeMask, id) && !acceptsCard(excludeMask, id)) {
      return id;
    }
  }
  return null;
}

export function buildEditorial(opts: {
  readonly trapKind: TrapKind;
  readonly targetRule: Rule;
  readonly decoyRule: Rule;
  readonly secondaryDecoyRule?: Rule;
}): string {
  const targetMask = maskOf(opts.targetRule);
  const decoyMask = maskOf(opts.decoyRule);
  const decoyText = ruleToText(opts.decoyRule);
  const targetText = ruleToText(opts.targetRule);

  if (opts.trapKind === 'coincidence') {
    const decoyOnly = findNamedWitness(decoyMask, targetMask);
    const targetOnly = findNamedWitness(targetMask, decoyMask);
    if (decoyOnly !== null && targetOnly !== null) {
      return `The three starter cards matched "${decoyText}" by coincidence, even though the machine actually checks "${targetText}". Testing ${cardName(decoyOnly)} (rejected) or ${cardName(targetOnly)} (accepted) breaks the coincidence immediately.`;
    }
    return `The starter cards fit "${decoyText}" by coincidence. The real rule is "${targetText}".`;
  }

  if (opts.trapKind === 'overfit') {
    const decoyReject = findNamedWitness(decoyMask, targetMask);
    if (decoyReject !== null) {
      return `The starter cards made the broader guess "${decoyText}" look right. Testing ${cardName(decoyReject)} reveals the machine rejects it, narrowing the rule to "${targetText}".`;
    }
    return `Your initial guess "${decoyText}" was broader than the true rule "${targetText}".`;
  }

  if (opts.trapKind === 'double' && opts.secondaryDecoyRule) {
    const outsideBoth = findNamedWitness(
      targetMask,
      decoyMask | maskOf(opts.secondaryDecoyRule)
    );
    const outsidePrimary = findNamedWitness(targetMask, decoyMask);
    const witness = outsideBoth ?? outsidePrimary;
    if (witness !== null) {
      return `Both "${decoyText}" and "${ruleToText(opts.secondaryDecoyRule)}" explained every starter card. Only testing outside those assumptions—such as ${cardName(witness)}, which the machine accepts—reveals "${targetText}".`;
    }
    return `Two simpler guesses fit the starters, hiding "${targetText}" until you tested outside them.`;
  }

  // Underfit (and fallback)
  const outsideDecoy = findNamedWitness(targetMask, decoyMask);
  if (outsideDecoy !== null) {
    return `Your first guess fit all three starter cards. But the machine also accepts ${cardName(outsideDecoy)}, which only a test outside your guess could reveal. The full rule is "${targetText}".`;
  }
  return `Every card matching "${decoyText}" was accepted, hiding the broader rule "${targetText}" until you tested outside your guess.`;
}
