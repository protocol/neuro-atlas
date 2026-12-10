import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { ExpectationsSection } from '../src/components/sections/expectations-section.tsx';

const ubmPaper = 'https://raw.githubusercontent.com/facebookresearch/universal-brain/8bb91c7dfe6336eb3839436aee4568d4b9bad0ed/paper/universal_brain_model.pdf';

test('Neural distillation shows two dated research updates separately from the threshold', () => {
  globalThis.React = React;
  const { window } = new JSDOM(renderToStaticMarkup(React.createElement(ExpectationsSection)));
  try {
    const card = window.document.querySelector('[data-inflection="Neural distillation"]');
    assert.match(card.querySelector('[data-inflection-signal]').textContent, /matches frontier reasoning.*or venture funding surges/);
    const entries = [...card.querySelectorAll('[data-inflection-research] li')];
    assert.deepEqual(entries.map(entry => entry.querySelector('time')?.dateTime), ['2026-12-09', '2026-12-10']);
    const [ubm, decoder] = entries;
    for (const phrase of [/Meta FAIR and collaborators/, /Universal Brain Model/, /shared encoder.*EEG, MEG, iEEG, fMRI, and fNIRS/, /113,100 hours.*526 existing public studies/, /Large ranked first overall.*five modalities.*74-task NeuralBench.*fine-tuning/, /public weights.*smaller models trained on a subset/]) {
      assert.match(ubm.textContent, phrase);
    }
    for (const phrase of [/Brain Perception Decoder.*built on UBM/, /gist.*picture.*audio.*dialogue.*30.second.*recorded/, /technical report.*awaits peer review.*clinical or live validation/]) {
      assert.match(decoder.textContent, phrase);
    }
    assert.deepEqual([...ubm.querySelectorAll('a')].map(link => link.getAttribute('href')), [
      'https://aidemos.atmeta.com/universal-brain/blog/', `${ubmPaper}#page=43`, `${ubmPaper}#page=5`, 'https://huggingface.co/facebook/universal-brain-base',
    ]);
    assert.deepEqual([...decoder.querySelectorAll('a')].map(link => link.getAttribute('href')), [
      'https://github.com/facebookresearch/brain-perception-decoder', 'https://x.com/JeanRemiKing/status/2130973845553090665',
    ]);
    const measurements = card.querySelector('[data-related-measurements]');
    assert.equal(measurements.querySelector('a').getAttribute('href'), '#neural-recording-hours-selected-datasets');
    assert.match(measurements.textContent, /reused.*existing recordings/);
    assert.equal(window.document.querySelectorAll('[data-inflection-research]').length, 1);
  } finally { window.close(); }
});
