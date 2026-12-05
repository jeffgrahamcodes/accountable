/* The colors stay in tokens.css, and the text tokens keep the contrast the spec
   promises (spec.md, Worth knowing: Contrast). */

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Read from disk: Vitest hands CSS imports over empty, even with ?raw.
const SRC = path.resolve(import.meta.dirname, '..');
const read = (file: string) => readFileSync(path.join(SRC, file), 'utf8');
const tokensCss = read('styles/tokens.css');

type Tokens = Map<string, string>;

// Keeps the line breaks, so a line number still points at the right line.
const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ''));

function block(selector: string): Tokens {
  const css = withoutComments(tokensCss);
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`tokens.css has no ${selector} block`);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return new Map([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]));
}

function resolve(tokens: Tokens, name: string): string {
  const value = tokens.get(name);
  if (value === undefined) throw new Error(`no token --${name}`);
  const reference = value.match(/^var\(--([\w-]+)\)$/);
  return reference ? resolve(tokens, reference[1]) : value;
}

function luminance(hex: string): number {
  const digits = hex.slice(1);
  const full = digits.length === 3 ? [...digits].map((d) => d + d).join('') : digits;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const channel = parseInt(full.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(tokens: Tokens, text: string, background: string): number {
  const [a, b] = [luminance(resolve(tokens, text)), luminance(resolve(tokens, background))];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const TEXT = ['ink', 'ink-muted', 'primary-text', 'secondary-text', 'tertiary-text', 'info-text', 'alert-text'];
// Text on the fills. White on Cerulean (New) and Raspberry is below 4.5:1, so it's only used bold.
const ON_FILLS: [string, string][] = [
  ['midnight', 'primary'],
  ['midnight', 'secondary'],
  ['midnight', 'tertiary'],
  ['stage-qualified-ink', 'stage-qualified'],
  ['stage-proposal-ink', 'stage-proposal'],
  ['stage-negotiation-ink', 'stage-negotiation'],
  ['stage-won-ink', 'stage-won'],
  ['stage-lost-ink', 'stage-lost'],
];

function expectReadable(tokens: Tokens, pairs: [string, string][]) {
  for (const [text, background] of pairs) {
    expect(contrast(tokens, text, background), `--${text} on --${background}`).toBeGreaterThanOrEqual(4.5);
  }
}

const light = block(':root');

describe('light mode', () => {
  it('keeps text at least 4.5:1 on panels and the page', () => {
    expectReadable(
      light,
      TEXT.flatMap((text) => [
        [text, 'panel'],
        [text, 'bg'],
      ]),
    );
  });

  it('keeps text on the stage, status and button fills at least 4.5:1', () => {
    expectReadable(light, ON_FILLS);
  });
});

const darkOnly = block(":root[data-theme='dark']");
const dark: Tokens = new Map([...light, ...darkOnly]);

describe('dark mode', () => {
  it('only changes tokens that light mode has', () => {
    expect([...darkOnly.keys()].filter((name) => !light.has(name))).toEqual([]);
  });

  it('changes the surfaces and ink to the brand dark ones', () => {
    expect([resolve(dark, 'bg'), resolve(dark, 'panel'), resolve(dark, 'ink')]).toEqual([
      '#04232e',
      '#000000',
      '#cdd8db',
    ]);
  });

  it('keeps text at least 4.5:1 on panels, the page and the board lanes', () => {
    expectReadable(
      dark,
      TEXT.flatMap((text) => [
        [text, 'panel'],
        [text, 'bg'],
        [text, 'tint'],
      ]),
    );
  });

  it('keeps text on the stage, status and button fills at least 4.5:1', () => {
    expectReadable(dark, ON_FILLS);
  });

  it("keeps Negotiation's fill visible on black panels", () => {
    expect(contrast(dark, 'stage-negotiation', 'panel')).toBeGreaterThanOrEqual(3);
  });
});

const SOURCES = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .map((file) => file.split(path.sep).join('/'))
  .filter((file) => /\.(css|tsx?)$/.test(file) && !/\.test\.tsx?$/.test(file) && file !== 'styles/tokens.css')
  .sort();
// %23 is # in a data URI, such as an inline SVG.
const RAW_COLOR = /(?:#|%23)[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i;
const NAMED_COLOR_IN_CODE = /['"](?:white|black)['"]/;
const NAMED_COLOR_IN_CSS = /:\s*[^;{}]*(?<![\w-])(?:white|black)(?![\w-])[^;{}]*;/;

function namesAColor(file: string, line: string): boolean {
  if (RAW_COLOR.test(line)) return true;
  return file.endsWith('.css') ? NAMED_COLOR_IN_CSS.test(line) : NAMED_COLOR_IN_CODE.test(line);
}

describe('colors in one place', () => {
  it('leaves every color to tokens.css', () => {
    expect(SOURCES).toEqual(expect.arrayContaining(['styles/global.css', 'dashboard/RevenueLine.tsx']));
    const offenders = SOURCES.flatMap((file) =>
      withoutComments(read(file))
        .split('\n')
        .flatMap((line, i) => (namesAColor(file, line) ? [`${file}:${i + 1}: ${line.trim()}`] : [])),
    );
    expect(offenders).toEqual([]);
  });

  it('finds a color named outside tokens.css', () => {
    expect(namesAColor('x.css', '  color: #fff;')).toBe(true);
    expect(namesAColor('x.css', '  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1);')).toBe(true);
    expect(namesAColor('x.css', '  color: white;')).toBe(true);
    expect(namesAColor('x.tsx', `<rect fill="white" />`)).toBe(true);
    expect(namesAColor('x.css', `  background-image: url("data:image/svg+xml,%3Csvg stroke='%23456C79'%3E");`)).toBe(
      true,
    );
    expect(namesAColor('x.css', '  white-space: nowrap;')).toBe(false);
    expect(namesAColor('x.css', '  color: var(--white);')).toBe(false);
  });
});
