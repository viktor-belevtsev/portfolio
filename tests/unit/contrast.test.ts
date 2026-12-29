import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const css = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');

function luminance(hex: string) {
  const rgb = hex.length === 3 ? hex.replace(/./g, '$&$&') : hex;
  const [r, g, b] = [0, 2, 4].map((offset) => {
    const value = parseInt(rgb.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

for (const theme of ['light', 'dark']) {
  test(`${theme} text, control boundaries and focus contrast`, () => {
    const colors = Object.fromEntries(
      Array.from(
        css.matchAll(/--([\w-]+): light-dark\(#(\w+), #(\w+)\)/g),
        ([, name, light, dark]) => [name, luminance(theme === 'light' ? light : dark)],
      ),
    );
    function check(a: string, b: string, minimum: number) {
      const ratio =
        (Math.max(colors[a], colors[b]) + 0.05) / (Math.min(colors[a], colors[b]) + 0.05);
      expect(ratio, `${a} against ${b}`).toBeGreaterThanOrEqual(minimum);
    }
    for (const surface of ['background', 'surface', 'surface-muted']) {
      for (const text of ['foreground', 'muted', 'accent', 'accent-hover'])
        check(text, surface, 4.5);
      check('focus', surface, 3);
      check('control-border', surface, 3);
    }
    check('on-accent', 'accent', 4.5);
    check('on-accent', 'accent-hover', 4.5);
  });
}
