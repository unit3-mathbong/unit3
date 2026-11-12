import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

// guide.js는 불러오는 순간 DOM을 만든다. 먼저 브라우저 전역을 깔아 둔다.
const { window } = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/' });
// jsdom에는 <dialog> 메서드가 없다. 열고, 닫고, 'close'를 알리는 만큼만 채운다.
window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
window.HTMLDialogElement.prototype.close = function () {
  if (!this.open) return;
  this.removeAttribute('open');
  this.dispatchEvent(new window.Event('close'));
};
window.matchMedia = () => ({ matches: true }); // 움직임 줄이기: 타이핑·회전 없이 바로 넘어간다
const timer = globalThis.setInterval;
const globals = {
  window, document: window.document, navigator: window.navigator, Image: window.Image,
  localStorage: window.localStorage, sessionStorage: window.sessionStorage,
  innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
  addEventListener: window.addEventListener.bind(window),
  fetch: async () => ({}),
  setInterval: (...args) => timer(...args).unref(), // track.js의 전송 타이머가 테스트를 붙잡지 않게
};
for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });

const { explain } = await import('./guide.js');
const layer = window.document.querySelector('#cat-guide-layer');
const skip = () => window.document.querySelector('#cat-guide-skip');
const next = () => window.document.querySelector('#cat-guide button[autofocus]');
const pages = () => Number(window.document.querySelector('#cat-guide small').textContent.split('/')[1]);

test('건너뛰기를 누르면 남은 설명 없이 안내가 닫히고 다음 단계로 넘어간다', async () => {
  const done = explain('round1');
  assert.ok(skip(), '건너뛰기 버튼이 있어야 한다');
  assert.equal(skip().hidden, false);
  skip().click();
  await done;
  assert.equal(layer.open, false);
});

test('마지막 장에서는 시작 버튼과 겹치므로 건너뛰기를 숨긴다', () => {
  explain('round1');
  for (let page = 1; page < pages(); page++) {
    assert.equal(skip().hidden, false, `${page}장에서는 보여야 한다`);
    next().click();
  }
  assert.equal(skip().hidden, true);
});

test('한 장짜리 안내에는 건너뛰기가 없다', () => {
  explain('rankings');
  assert.equal(skip().hidden, true);
});
