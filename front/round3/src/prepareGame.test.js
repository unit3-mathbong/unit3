import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareGame } from './prepareGame.js';

const issued = '11111111-1111-4111-8111-111111111111';
test('bound preparation waits for start and uses only the issued seed for courts', async () => {
  const calls = [];
  let finishStart;
  const request = async (path, options) => {
    calls.push({ path, options });
    if (path === '/games/start') return new Promise(resolve => { finishStart = resolve; });
    return ['court'];
  };
  const pending = prepareGame(request, '?session_id=a%2Fb', 'local', new AbortController().signal);
  assert.equal(calls.length, 1);
  assert.deepEqual(JSON.parse(calls[0].options.body), { session_id: 'a/b' });
  finishStart({ submission_id: issued });
  assert.deepEqual(await pending, { seed: issued, levels: ['court'] });
  assert.equal(calls[1].path, `/courts/${issued}`);
});

test('standalone retains its local UUID and never starts a bound game', async () => {
  const paths = [];
  const result = await prepareGame(async path => { paths.push(path); return []; }, '', 'local', new AbortController().signal);
  assert.deepEqual(paths, ['/courts/local']);
  assert.equal(result.seed, 'local');
});

for (const session of ['', 'malformed']) {
  test(`supplied session ${JSON.stringify(session)} fails closed, then retry obtains a new start`, async () => {
    const calls = [];
    await assert.rejects(prepareGame(async (path, options) => {
      calls.push(path);
      assert.deepEqual(JSON.parse(options.body), { session_id: session });
      throw new Error('rejected');
    }, `?session_id=${session}`, 'local', new AbortController().signal));
    assert.deepEqual(calls, ['/games/start']);
    const retry = await prepareGame(async path => {
      calls.push(path);
      return path === '/games/start' ? { submission_id: issued } : [];
    }, '?session_id=valid', 'new-local', new AbortController().signal);
    assert.equal(retry.seed, issued);
    assert.deepEqual(calls, ['/games/start', '/games/start', `/courts/${issued}`]);
  });
}

test('restart ignores stale start responses before any court request', async () => {
  const controller = new AbortController();
  let resolve;
  const calls = [];
  const pending = prepareGame(path => { calls.push(path); return new Promise(done => { resolve = done; }); }, '?session_id=valid', 'old', controller.signal);
  controller.abort();
  resolve({ submission_id: issued });
  assert.equal(await pending, null);
  assert.deepEqual(calls, ['/games/start']);
});

test('restart ignores stale court responses even when transport ignores abort', async () => {
  const controller = new AbortController();
  let resolve;
  const pending = prepareGame(() => new Promise(done => { resolve = done; }), '', 'old', controller.signal);
  controller.abort();
  resolve([]);
  assert.equal(await pending, null);
});

test('an invalid issued seed cannot load courts', async () => {
  const calls = [];
  await assert.rejects(prepareGame(async path => { calls.push(path); return { submission_id: 'bad' }; }, '?session_id=valid', 'local', new AbortController().signal));
  assert.deepEqual(calls, ['/games/start']);
});
