import assert from 'node:assert/strict';
import test from 'node:test';
import React, { act } from 'react';
import { MilestoneTimeline } from '../src/components/milestone-timeline.tsx';
import { click, mount, settle } from './modal-helpers.mjs';

globalThis.React = React;
const START = Date.UTC(2024, 0, 1);
const END = Date.UTC(2026, 11, 31);
const INSET = 28;
const OVERVIEW_WIDTH = 680;
const OVERVIEW_PAD = 8;
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1, `${message}: expected ${expected}, saw ${actual}`);

async function withTimeline(t, run) {
  t.mock.method(Date, 'now', () => Date.UTC(2026, 11, 26));
  let width = 296, observer, deferSmoothScroll = false, pendingScroll;
  const cleanup = await mount(React.createElement(MilestoneTimeline), '', win => {
    const isScroller = el => el.matches('.milestone-year-scroll');
    Object.defineProperty(win.HTMLElement.prototype, 'clientWidth', { configurable: true, get() { return isScroller(this) ? width : 0; } });
    Object.defineProperty(win.HTMLElement.prototype, 'scrollLeft', {
      configurable: true,
      get() { return Math.min(this._scrollLeft ?? 0, this.scrollWidth - this.clientWidth); },
      set(value) { this._scrollLeft = Math.max(0, Math.min(value, this.scrollWidth - this.clientWidth)); },
    });
    Object.defineProperty(win.HTMLElement.prototype, 'scrollWidth', {
      configurable: true,
      get() { return isScroller(this) ? Number.parseFloat(this.firstElementChild.style.width) : 0; },
    });
    win.HTMLElement.prototype.scrollTo = function ({ left, behavior }) {
      if (deferSmoothScroll && behavior === 'smooth') {
        pendingScroll = () => { this.scrollLeft = left; this.dispatchEvent(new win.Event('scroll')); };
      } else {
        pendingScroll = undefined;
        this.scrollLeft = left;
      }
    };
    win.HTMLElement.prototype.getBoundingClientRect = function () {
      return { left: 0, width: this.parentElement?.matches('[data-milestone-overview]') ? OVERVIEW_WIDTH : 0 };
    };
    globalThis.ResizeObserver = class { constructor(cb) { observer = cb; } observe() {} disconnect() {} };
  });
  try {
    await settle();
    const scroller = document.querySelector('.milestone-year-scroll');
    const overview = document.querySelector('[data-milestone-overview] svg');
    const frame = document.querySelector('[data-milestone-frame]');
    await run({ scroller, overview,
      deferSmooth: () => { deferSmoothScroll = true; },
      finishSmooth: async () => { await act(async () => pendingScroll?.()); await settle(); },
      plotWidth: () => Number.parseFloat(frame.style.width) - 2 * INSET,
      resize: async w => {
        width = w;
        // A real browser may clamp scrollLeft and report scroll before delivering ResizeObserver.
        await act(async () => scroller.dispatchEvent(new window.Event('scroll')));
        await act(async () => observer());
        await settle();
      },
      pan: async left => {
        await act(async () => { scroller.scrollLeft = left; scroller.dispatchEvent(new window.Event('scroll')); });
        await settle();
      },
      pointer: async (type, x, id = 1, button = 0) => {
        const e = new window.MouseEvent(type, { bubbles: true, clientX: x, button });
        Object.defineProperty(e, 'pointerId', { value: id });
        await act(async () => overview.dispatchEvent(e));
      },
    });
  } finally { await cleanup(); delete globalThis.ResizeObserver; }
}

const center = (scroller, plotWidth) => (scroller.scrollLeft + scroller.clientWidth / 2 - INSET) / plotWidth();

test('widening and shrinking keep a manually panned date centered, even at the right edge', async t => {
  await withTimeline(t, async ({ scroller, plotWidth, resize, pan }) => {
    const rightCenter = center(scroller, plotWidth);
    assert.match(scroller.ariaLabel, /^2026 timeline/);
    await resize(440);
    assert.match(scroller.ariaLabel, /^2026 timeline/);
    near(center(scroller, plotWidth) * plotWidth(), rightCenter * plotWidth(), 'resize preserves centered date');
    await pan(0.54 * plotWidth() - scroller.clientWidth / 2 + INSET);
    await resize(320);
    near(center(scroller, plotWidth) * plotWidth(), 0.54 * plotWidth(), 'resize preserves a partial-year pan');
    await click([...document.querySelectorAll('button')].find(el => el.textContent === 'Detail'));
    near(center(scroller, plotWidth) * plotWidth(), 0.54 * plotWidth(), 'Detail preserves the same date');
  });
});

test('overview brush and range readout use the actual visible plot edges', async t => {
  await withTimeline(t, async ({ scroller, plotWidth }) => {
    const scale = OVERVIEW_WIDTH - 2 * OVERVIEW_PAD;
    const a = Math.max(0, (scroller.scrollLeft - INSET) / plotWidth());
    const b = Math.min(1, (scroller.scrollLeft + scroller.clientWidth - INSET) / plotWidth());
    const brush = document.querySelector('[data-milestone-brush]');
    near(Number(brush.getAttribute('x')), OVERVIEW_PAD + a * scale, 'brush start agrees with visible plot');
    near(Number(brush.getAttribute('width')), (b - a) * scale, 'brush end agrees with visible plot');
    const month = fraction => new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(START + fraction * (END - START));
    assert.equal(document.querySelector('[data-milestone-range]').textContent, `${month(a)} – ${month(b)}`);
  });
});

test('grabbing the brush in place does not move the viewport, including at the left domain edge', async t => {
  await withTimeline(t, async ({ scroller, pan, pointer }) => {
    const brush = document.querySelector('[data-milestone-brush]');
    const midpoint = () => Number(brush.getAttribute('x')) + Number(brush.getAttribute('width')) / 2;
    const right = scroller.scrollLeft;
    await pointer('pointerdown', midpoint());
    near(scroller.scrollLeft, right, 'right-edge grab is stationary');
    await pointer('pointerup', midpoint());
    await pan(0);
    await pointer('pointerdown', midpoint());
    near(scroller.scrollLeft, 0, 'left-edge grab is stationary');
    await pointer('pointerup', midpoint());
  });
});

test('a captured brush can reach both scroll limits even when grabbed at the farther edge', async t => {
  await withTimeline(t, async ({ scroller, pan, pointer }) => {
    const selection = document.querySelector('[data-milestone-brush]');
    const brushX = () => Number(selection.getAttribute('x'));
    const brushEnd = () => brushX() + Number(selection.getAttribute('width'));
    await pan(0);
    await pointer('pointerdown', brushEnd() - 0.5);
    await pointer('pointermove', OVERVIEW_WIDTH + 100);
    near(scroller.scrollLeft, scroller.scrollWidth - scroller.clientWidth, 'right scroll limit');
    await pointer('pointerup', OVERVIEW_WIDTH + 100);
    await pointer('pointerdown', brushX() + 0.5);
    await pointer('pointermove', -100);
    near(scroller.scrollLeft, 0, 'left scroll limit');
    await pointer('pointerup', -100);
  });
});

test('pressing the brush stops an in-flight year jump before the pointer moves', async t => {
  await withTimeline(t, async ({ scroller, deferSmooth, finishSmooth, pointer }) => {
    const left = scroller.scrollLeft;
    deferSmooth();
    await click(document.querySelector('[aria-label^="Focus 2024:"]'));
    near(scroller.scrollLeft, left, 'smooth jump has not finished');
    const selection = document.querySelector('[data-milestone-brush]');
    const x = Number(selection.getAttribute('x')) + Number(selection.getAttribute('width')) / 2;
    await pointer('pointerdown', x);
    await finishSmooth();
    near(scroller.scrollLeft, left, 'stationary press interrupts the pending jump');
    await pointer('pointerup', x);
  });
});

for (const end of ['pointercancel', 'lostpointercapture', 'pointerup']) {
  test(`${end} ends the overview gesture without leaving it armed`, async t => {
    await withTimeline(t, async ({ scroller, pointer }) => {
      await pointer('pointerdown', 200);
      await pointer('pointermove', 320);
      const left = scroller.scrollLeft;
      assert.ok(left > 0, 'new pointer can pan');
      await pointer(end, 320);
      await pointer('pointermove', 100);
      near(scroller.scrollLeft, left, 'moving after end cannot pan');
    });
  });
}

test('a non-owning pointer or secondary button cannot pan or end the active overview gesture', async t => {
  await withTimeline(t, async ({ scroller, pointer }) => {
    const initial = scroller.scrollLeft;
    await pointer('pointerdown', 90, 2, 2);
    await pointer('pointermove', 200, 2);
    near(scroller.scrollLeft, initial, 'right click does not start a pan');
    await pointer('pointerdown', 230);
    const active = scroller.scrollLeft;
    await pointer('pointermove', 150, 2);
    near(scroller.scrollLeft, active, 'unowned move is ignored');
    await pointer('pointerup', 150, 2);
    await pointer('pointermove', 330);
    assert.ok(scroller.scrollLeft > active, 'active pointer still pans');
  });
});
