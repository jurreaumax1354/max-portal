import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import tokens from './max-tokens.json' with { type: 'json' };

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const schema = {
  color: 'canvas rail surface raised border text muted primary on-primary info success warning error control-hover alert-bg',
  font: 'body heading', rem: 'small title-min title-max',
  px: 'step radius focus nav-min nav-max companion-min companion-max gutter-min gutter-max navigation rail',
};

test('portable 1.0.0 roles, units, CSS export and host breakpoints agree', () => {
  assert.equal(tokens.version, '1.0.0');
  assert.deepEqual(Object.keys(tokens).sort(), ['version', ...Object.keys(schema)].sort());
  const expected = {};
  for (const [group, keys] of Object.entries(schema)) {
    assert.deepEqual(Object.keys(tokens[group]).sort(), keys.split(' ').sort());
    for (const [name, value] of Object.entries(tokens[group])) {
      if (group === 'color') assert.match(value, /^#[a-f0-9]{6}$/);
      else if (group === 'font') assert.ok(Array.isArray(value) && value.length && value.every(f => typeof f === 'string' && f.trim()));
      else assert.ok(Number.isFinite(value) && value > 0);
      expected[`--max-${group}-${name}`] = group === 'font' ? value.map(f => f.includes(' ') ? `"${f}"` : f).join(', ')
        : group === 'color' ? value : `${value}${group}`;
    }
  }
  const css = read('max-tokens.css');
  const declarations = [...css.matchAll(/(--max-[\w-]+):\s*([^;]+);/g)].map(([, key, value]) => [key, value]);
  assert.equal(declarations.length, Object.keys(expected).length);
  assert.deepEqual(Object.fromEntries(declarations), expected);
  const host = read('portal-shell.css');
  for (const [, name] of host.matchAll(/var\((--max-[\w-]+)\)/g)) assert.ok(name in expected, name);
  for (const [width, file] of [[tokens.px.navigation, '../components/Sidebar.tsx'], [tokens.px.rail, '../layouts/MainLayout.tsx']]) {
    assert.ok(host.includes(`(width < ${width}px)`));
    assert.ok(read(file).includes(`(min-width: ${width}px)`));
  }
});

function luminance(hex) {
  return hex.slice(1).match(/../g).reduce((sum, pair, i) => {
    const c = parseInt(pair, 16) / 255;
    return sum + [0.2126, 0.7152, 0.0722][i] * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  }, 0);
}

test('staff text, status, focus and action pairs meet 4.5:1', () => {
  const contrast = (light, dark) => (luminance(tokens.color[light]) + 0.05) / (luminance(tokens.color[dark]) + 0.05);
  for (const fg of ['text', 'muted', 'info', 'success', 'warning', 'error', 'primary']) {
    for (const bg of ['canvas', 'surface', 'raised', 'rail', 'control-hover']) assert.ok(contrast(fg, bg) >= 4.5, `${fg}/${bg}`);
  }
  assert.ok(contrast('primary', 'on-primary') >= 4.5);
  assert.ok(contrast('error', 'alert-bg') >= 4.5);
});
