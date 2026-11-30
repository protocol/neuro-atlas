import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { copyChartImage, copyDeferredChartImage } from '../src/lib/chart-export.ts';

// Only the native raster and clipboard boundaries are fixtures. Exercise the
// production MIME construction and keep the write in the original click turn.
function boundaries({ pngOnlySupport = false, rejectWrite = false, brokenImage = false } = {}) {
  const dom = new JSDOM('<!doctype html><body></body>');
  const keys = ['document', 'Image', 'navigator', 'ClipboardItem'];
  const saved = Object.fromEntries(keys.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const writes = [], objects = new Map();
  const originalCreate = URL.createObjectURL, originalRevoke = URL.revokeObjectURL;
  let serial = 0;
  URL.createObjectURL = blob => { const url = `blob:test-${++serial}`; objects.set(url, blob); return url; };
  URL.revokeObjectURL = url => objects.delete(url);
  const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
  class Item {
    constructor(data) { this.data = data; this.types = Object.keys(data); }
    static supports(type) { return pngOnlySupport ? type === 'image/png' : ['image/png', 'text/plain', 'text/html'].includes(type); }
    async getType(type) { return this.data[type]; }
  }
  const values = {
    document: dom.window.document,
    Image: class { set src(_) { queueMicrotask(() => brokenImage ? this.onerror() : this.onload()); } },
    ClipboardItem: Item,
    navigator: { clipboard: { write(items) { writes.push(items); return rejectWrite ? Promise.reject(new Error('Permission denied')) : Promise.all(items.flatMap(i => Object.values(i.data))).then(() => {}); } } },
  };
  for (const [key, value] of Object.entries(values)) Object.defineProperty(globalThis, key, { configurable: true, value });
  dom.window.HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {} });
  dom.window.HTMLCanvasElement.prototype.toBlob = callback => callback(png);
  return { writes, png, objects, restore() {
    URL.createObjectURL = originalCreate; URL.revokeObjectURL = originalRevoke;
    for (const [key, descriptor] of Object.entries(saved)) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; }
    dom.window.close();
  } };
}
const image = { svg: '<svg xmlns="http://www.w3.org/2000/svg"/>', width: 100, height: 50, title: 'Chart', url: 'https://atlas.example/field-velocity/latency-compression', filename: 'chart.png' };

for (const deferred of [false, true]) {
  const label = deferred ? 'card Copy PNG' : 'expanded Copy chart';
  test(`${label} writes only image/png, never competing link or HTML formats`, async () => {
    const b = boundaries();
    try {
      let ready;
      const pendingImage = new Promise(resolve => { ready = resolve; });
      const result = deferred ? copyDeferredChartImage(pendingImage) : copyChartImage(image);
      assert.equal(b.writes.length, 1, 'Native write starts before asynchronous preparation finishes');
      if (deferred) ready(image);
      await result;
      assert.equal(b.writes[0].length, 1);
      const item = b.writes[0][0];
      assert.deepEqual(item.types, ['image/png']);
      assert.equal(await item.getType('image/png'), b.png);
      assert.equal(b.objects.size, 0);
    } finally { b.restore(); }
  });
  test(`${label} works when only the PNG clipboard format is supported`, async () => {
    const b = boundaries({ pngOnlySupport: true });
    try {
      await (deferred ? copyDeferredChartImage(Promise.resolve(image)) : copyChartImage(image));
      assert.deepEqual(b.writes[0][0].types, ['image/png']);
    } finally { b.restore(); }
  });
  test(`${label} rejects denied copy without a text fallback or unhandled image failure`, async () => {
    const b = boundaries({ rejectWrite: true, brokenImage: true });
    try {
      await assert.rejects(deferred ? copyDeferredChartImage(Promise.resolve(image)) : copyChartImage(image), /Permission denied/);
      await new Promise(resolve => setTimeout(resolve, 0));
      assert.deepEqual(b.writes[0][0].types, ['image/png']);
      assert.equal(b.objects.size, 0);
    } finally { b.restore(); }
  });
}
