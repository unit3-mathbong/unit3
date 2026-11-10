import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('baseball creation propagates explicit values and leaves standalone URLs standalone', async () => {
  const source = readFileSync(new URL('../round2/src/App.jsx', import.meta.url), 'utf8');
  const start = source.indexOf('fetch(`${API_URL}/api/games`,');
  const expression = source.slice(start, source.indexOf('.then', start));
  for (const search of ['', '?session_id=abc%2Fdef', '?session_id=', '?session_id=bad']) {
    let called;
    await vm.runInNewContext(expression, {
      API_URL: '/round2', URLSearchParams, window: { location: { search } },
      sessionStorage: { getItem() { throw new Error('Must not read storage'); } },
      fetch: async (url, options) => { called = { url, options }; },
    });
    assert.equal(called.url, '/round2/api/games');
    assert.equal(called.options.method, 'POST');
    const value = new URLSearchParams(search).get('session_id');
    if (value === null) assert.equal(called.options.body, undefined);
    else assert.deepEqual(JSON.parse(called.options.body), { session_id: value });
  }
});

test('shell encodes the active session in iframe navigation', () => {
  const source = readFileSync(new URL('./shell.js', import.meta.url), 'utf8');
  const assignment = source.match(/game.src = `\/round\$\{round\}[^;]+;/)[0];
  const game = {};
  vm.runInNewContext(assignment, { game, round: 3, sessionId: 'a/b ?&' });
  assert.equal(game.src, '/round3/?session_id=a%2Fb%20%3F%26');
});

test('null summary explicitly disables registration and explains ineligibility', () => {
  const source = readFileSync(new URL('./shell.js', import.meta.url), 'utf8');
  const start = source.indexOf("    document.querySelector('#registration-status').textContent = eligible");
  const end = source.indexOf('    if (enteringResults)', start);
  const elements = {};
  vm.runInNewContext(source.slice(start, end), {
    eligible: false,
    document: { querySelector: key => elements[key] ||= {} },
  });
  assert.equal(elements['#register-submit'].disabled, true);
  assert.equal(elements['#final-nickname'].disabled, true);
  assert.match(elements['#registration-status'].textContent, /랭킹에 등록할 수 없어요/);
  assert.match(source, /eligible = session.summary != null/);
});

test('basketball has explicit readiness guards for controls, submission and restart identity', () => {
  const source = readFileSync(new URL('../round3/src/App.jsx', import.meta.url), 'utf8');
  assert.match(source, /const courtReady = prepared\?\.localId === game.id/);
  assert.match(source, /const valid = started && courtReady && !inputError/);
  assert.match(source, /if \(!courtReady \|\| game.phase !== 'complete'/);
  assert.match(source, /submission_id: prepared.seed, randomized: true/);
  assert.match(source, /disabled=\{!courtReady\}/);
  assert.match(source, /onClick=\{restart\}/);
});
