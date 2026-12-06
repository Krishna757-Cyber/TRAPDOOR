import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ExperimentRequestSchema,
  HypothesisRequestSchema,
  PracticeStartRequestSchema,
  SettingsRequestSchema,
  TheoryRequestSchema,
} from '../../src/shared/api';

describe('Phase 2 shared API contracts', () => {
  it('validates hypothesis, experiment, theory, settings, and practice schemas', () => {
    expect(
      HypothesisRequestSchema.parse({ requestId: 'r1', optionId: 'colour:red' })
    ).toEqual({ requestId: 'r1', optionId: 'colour:red' });

    expect(
      ExperimentRequestSchema.parse({
        requestId: 'r2',
        index: 0,
        cardId: 47,
        prediction: 'accept',
      }).cardId
    ).toBe(47);

    expect(() =>
      ExperimentRequestSchema.parse({
        requestId: 'r2',
        index: 8,
        cardId: 0,
        prediction: 'accept',
      })
    ).toThrow();

    expect(
      TheoryRequestSchema.parse({
        requestId: 'r3',
        rule: {
          op: 'and',
          left: { op: 'atom', atom: { kind: 'colour', value: 'red' } },
          right: { op: 'atom', atom: { kind: 'qty', test: 'odd' } },
        },
      }).rule.op
    ).toBe('and');

    expect(
      SettingsRequestSchema.parse({
        requestId: 'r4',
        sound: false,
        beacon: true,
      }).beacon
    ).toBe(true);

    expect(
      PracticeStartRequestSchema.parse({
        requestId: 'r5',
        puzzleId: 'pz-001',
      }).puzzleId
    ).toBe('pz-001');
  });

  it('keeps src/shared/api.ts free of platform imports', () => {
    const content = readFileSync(
      resolve(process.cwd(), 'src/shared/api.ts'),
      'utf8'
    );
    expect(content).not.toMatch(/@devvit\//);
    expect(content).not.toMatch(/\bwindow\b|\bdocument\b/);
  });
});
