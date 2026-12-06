import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function checkContrast(): void {
  const pairs: { name: string; fg: string; bg: string; min: number }[] = [
    { name: 'paper-50 on ink-950', fg: '#F6EFDF', bg: '#070B16', min: 4.5 },
    { name: 'paper-50 on ink-800', fg: '#F6EFDF', bg: '#131C33', min: 4.5 },
    { name: 'paper-200 on ink-800', fg: '#E7DCC2', bg: '#131C33', min: 4.5 },
    { name: 'muted on ink-800', fg: '#A9B1C6', bg: '#131C33', min: 4.5 },
    { name: 'muted on ink-700', fg: '#A9B1C6', bg: '#1C2744', min: 4.5 },
    { name: 'brass-300 on ink-950', fg: '#E9CE8F', bg: '#070B16', min: 4.5 },
    { name: 'brass-300 on ink-800', fg: '#E9CE8F', bg: '#131C33', min: 4.5 },
    { name: 'ink-950 on brass-500 (btn)', fg: '#070B16', bg: '#C39A45', min: 4.5 },
    { name: 'ink-950 on brass-400 (btn)', fg: '#070B16', bg: '#D9B565', min: 4.5 },
    { name: 'iron-500 on ink-800 (UI)', fg: '#6E7CA3', bg: '#131C33', min: 3.0 },
    { name: 'lamp-400 on ink-950 (UI)', fg: '#FFC857', bg: '#070B16', min: 3.0 },
    { name: 'accept-fg on ink-950', fg: '#34D399', bg: '#070B16', min: 4.5 },
    { name: 'reject-fg on ink-800', fg: '#E58A8A', bg: '#131C33', min: 4.5 },
    { name: 'reject-border on ink-950 (UI)', fg: '#B85252', bg: '#070B16', min: 3.0 },
  ];

  console.log('\nContrast Audit:');
  let failed = false;
  for (const p of pairs) {
    const ratio = contrastRatio(p.fg, p.bg);
    const pass = ratio >= p.min;
    if (!pass) failed = true;
    console.log(
      `  ${pass ? 'PASS' : 'FAIL'} ${p.name}: ${ratio.toFixed(2)}:1 (min ${p.min}:1)`
    );
  }
  if (failed) {
    throw new Error('Contrast check failed.');
  }
}

function checkBundles(): void {
  const distDir = resolve(process.cwd(), 'dist/client');
  if (!existsSync(distDir)) {
    throw new Error('dist/client missing. Run npm run build first.');
  }

  const files = readdirSync(distDir).filter(
    (f) => statSync(resolve(distDir, f)).isFile() && !f.endsWith('.map')
  );

  let splashBytes = 0;
  let coreJsCssBytes = 0;
  let lazy3dBytes = 0;
  let fontBytes = 0;

  console.log('\nBundle Payload Audit (gzip unless font/asset):');
  for (const file of files) {
    const raw = readFileSync(resolve(distDir, file));
    const gz = gzipSync(raw).length;
    console.log(`  ${file}: ${raw.length} B raw / ${gz} B gzip`);

    if (file.endsWith('.woff2')) {
      fontBytes += raw.length;
    } else if (
      file === 'splash.html' ||
      file === 'default.js' ||
      file === 'client.js'
    ) {
      splashBytes += gz;
    } else if (/lattice/i.test(file) && file.endsWith('.js')) {
      lazy3dBytes += gz;
    } else if (
      file.endsWith('.js') ||
      file.endsWith('.css') ||
      file === 'index.html'
    ) {
      coreJsCssBytes += gz;
    }
  }

  console.log('\nBudget Summary:');
  console.log(`  Inline splash:  ${(splashBytes / 1024).toFixed(1)} KB / 12.0 KB`);
  console.log(`  Expanded core:  ${(coreJsCssBytes / 1024).toFixed(1)} KB / 250.0 KB`);
  console.log(`  Lazy 3D chunk:  ${(lazy3dBytes / 1024).toFixed(1)} KB / 200.0 KB`);
  console.log(`  Self-hosted fonts: ${(fontBytes / 1024).toFixed(1)} KB / 200.0 KB`);

  if (splashBytes > 12 * 1024) throw new Error('Inline splash exceeds 12 KB gzip.');
  if (coreJsCssBytes > 250 * 1024) throw new Error('Expanded core exceeds 250 KB gzip.');
  if (lazy3dBytes > 200 * 1024) throw new Error('Lazy 3D chunk exceeds 200 KB gzip.');
  if (fontBytes > 200 * 1024) throw new Error('Fonts exceed 200 KB total.');
}

checkContrast();
checkBundles();
console.log('\nAll contrast and bundle budgets passed.');
