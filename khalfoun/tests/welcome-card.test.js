// The review of 5.12, a new computer: the welcome card says what he needs and how he is called.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('CLASS-12: the welcome card says that Claude must be signed in, where, and how he is called', () => {
  const html = readFileSync(new URL('../src/renderer/index.html', import.meta.url), 'utf8');
  const card = html.slice(html.indexOf('id="onboarding"'), html.indexOf('</section>', html.indexOf('id="onboarding"')));
  assert.match(card, /سجّل دخولك في Claude من الإعدادات/);
  assert.match(card, /يا خلفون»/);
  assert.match(html.slice(html.indexOf('id="settings"')), /مخ Claude/); // the name it points to is there
});
