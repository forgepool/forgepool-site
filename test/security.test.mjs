import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../public/', import.meta.url);
const config = new URL('staticwebapp.config.json', root);
const { globalHeaders: headers } = JSON.parse(readFileSync(config, 'utf8'));

test('Static Web Apps allows local scene resources without inline or external code', () => {
  const policy = new Map(headers['Content-Security-Policy'].split(';').map(directive => {
    const [name, ...sources] = directive.trim().split(/\s+/);
    return [name, sources];
  }));
  for (const name of ['default-src', 'frame-ancestors', 'base-uri', 'object-src', 'form-action']) {
    assert.deepEqual(policy.get(name), ["'none'"], name);
  }
  for (const name of ['script', 'style', 'img', 'font', 'connect', 'manifest']) {
    assert.deepEqual(policy.get(name + '-src'), ["'self'"], name);
  }
  assert.doesNotMatch(headers['Content-Security-Policy'], /unsafe-|\*|data:|blob:/);
});

test('static responses retain transport, referrer, framing and device protections', () => {
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['X-Frame-Options'], 'DENY');
  assert.equal(headers['Referrer-Policy'], 'same-origin');
  assert.equal(headers['Strict-Transport-Security'], 'max-age=10886400; includeSubDomains; preload');
  const disabled = headers['Permissions-Policy'].split(/,\s*/);
  for (const name of ['camera', 'microphone', 'geolocation', 'payment', 'usb']) {
    assert.ok(disabled.includes(name + '=()'), name);
  }
});

test('public files exclude authoring notes, placeholders and source maps', () => {
  for (const file of readdirSync(root, { recursive: true })) {
    assert.doesNotMatch(file, /(?:^|[/\\])(?:\.gitkeep|\.env(?:\..*)?|README\.md)$|\.map$/i);
  }
});
