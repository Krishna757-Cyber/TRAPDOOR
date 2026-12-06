import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  WEEKLY_CALENDAR,
  atomToHypothesisLabel,
  cardName,
  generatePuzzleBank,
  ruleToText,
  validatePuzzle,
  type Puzzle,
  type Tier,
  type TrapKind,
} from '../src/shared';

function maxParForSlot(tier: Tier, trapKind: TrapKind): number {
  switch (tier) {
    case 1:
      return 2;
    case 2:
      return 3;
    case 3:
      return 4;
    case 4:
      return 4;
    case 5:
      return trapKind === 'double' ? 5 : 4;
  }
}

function buildCalendarSpecs(count: number): {
  id: string;
  tier: Tier;
  trapKind: TrapKind;
  weekday: string;
  maxPar: number;
}[] {
  // Derive puzzle bank schedule directly from canonical WEEKLY_CALENDAR (Mon..Sun)
  const orderedIndices = [1, 2, 3, 4, 5, 6, 0] as const;
  const schedule = orderedIndices.map((idx) => WEEKLY_CALENDAR[idx]!);

  const specs: {
    id: string;
    tier: Tier;
    trapKind: TrapKind;
    weekday: string;
    maxPar: number;
  }[] = [];

  for (let i = 0; i < count; i++) {
    const slot = schedule[i % 7]!;
    specs.push({
      id: `pz-${String(i + 1).padStart(3, '0')}`,
      tier: slot.tier,
      trapKind: slot.trapKind,
      weekday: slot.shortDay,
      maxPar: maxParForSlot(slot.tier, slot.trapKind),
    });
  }
  return specs;
}

function printReport(puzzles: readonly Puzzle[], specs: ReturnType<typeof buildCalendarSpecs>): void {
  console.log(`\nTRAPDOOR Puzzle Bank Report (${puzzles.length} puzzles)\n${'='.repeat(64)}`);
  for (let i = 0; i < puzzles.length; i++) {
    const p = puzzles[i]!;
    const spec = specs[i]!;
    const check = validatePuzzle(p);
    if (!check.valid) {
      throw new Error(`Puzzle ${p.id} failed validation: ${check.errors.join('; ')}`);
    }
    console.log(
      [
        `#${String(i + 1).padStart(3, '0')} [${p.id}] · ${spec.weekday} · T${p.tier} · ${p.trapKind}`,
        `  Rule:       ${ruleToText(p.rule)}`,
        `  Decoy(s):   ${p.decoys.map((d) => ruleToText(d)).join(' | ')}`,
        `  Starters:   ${p.starterIds.map((id) => `${id} (${cardName(id)})`).join(', ')}`,
        `  Hyp chips:  ${p.hypothesisOptions.map((a) => atomToHypothesisLabel(a)).join(', ')}`,
        `  Par steps:  ${p.parSteps}`,
        `  Editorial:  ${p.editorial}`,
      ].join('\n')
    );
  }
  console.log(`\nAll ${puzzles.length} puzzles passed validation.`);
}

const specs = buildCalendarSpecs(30);
const bank = generatePuzzleBank(specs, 20261130);
printReport(bank, specs);

const outPath = resolve(process.cwd(), 'bank/bank.json');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, `${JSON.stringify(bank, null, 2)}\n`, 'utf8');
console.log(`Wrote ${outPath}`);
