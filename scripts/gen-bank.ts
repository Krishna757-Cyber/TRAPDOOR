import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  atomToHypothesisLabel,
  cardName,
  generatePuzzleBank,
  ruleToText,
  validatePuzzle,
  type Puzzle,
  type Tier,
  type TrapKind,
} from '../src/shared';

function buildCalendarSpecs(count: number): {
  id: string;
  tier: Tier;
  trapKind: TrapKind;
  weekday: string;
}[] {
  // Weekdays starting Monday (#001)
  const schedule: { weekday: string; tier: Tier; trapKind: TrapKind }[] = [
    { weekday: 'Mon', tier: 1, trapKind: 'coincidence' },
    { weekday: 'Tue', tier: 2, trapKind: 'overfit' },
    { weekday: 'Wed', tier: 3, trapKind: 'underfit' },
    { weekday: 'Thu', tier: 4, trapKind: 'overfit' },
    { weekday: 'Fri', tier: 3, trapKind: 'underfit' },
    { weekday: 'Sat', tier: 5, trapKind: 'underfit' },
    { weekday: 'Sun', tier: 5, trapKind: 'double' },
  ];

  const specs: {
    id: string;
    tier: Tier;
    trapKind: TrapKind;
    weekday: string;
  }[] = [];

  for (let i = 0; i < count; i++) {
    const slot = schedule[i % 7]!;
    specs.push({
      id: `pz-${String(i + 1).padStart(3, '0')}`,
      tier: slot.tier,
      trapKind: slot.trapKind,
      weekday: slot.weekday,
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
