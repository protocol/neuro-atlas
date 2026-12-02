import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {readFileSync} from 'node:fs';
import {mount} from './modal-helpers.mjs';
import {ChartActions} from '../src/components/chart-actions.tsx';
import {ChartExplorationContext} from '../src/components/chart-exploration-context.ts';
globalThis.React=React;
test('selected image guidance stacks below its header Copy deep link instead of shrinking the grid beside prose', async()=>{
 const cleanup=await mount(React.createElement(ChartExplorationContext.Provider,{value:{settings:{hidden:['Speech decoding']},update(){}}},
  React.createElement('div',{className:'metrics-index'},React.createElement('header',{className:'pc-modal-header'},React.createElement('div',{className:'mx-actions'},React.createElement(ChartActions,{anchor:'metric-panel-bci-bitrate',title:'BCI rates'}))))),'',w=>{
   const style=w.document.createElement('style');style.textContent=readFileSync('src/components/draft-chart-plot.css','utf8');w.document.head.append(style);
  });
 try{
  const actions=document.querySelector('.mx-actions'),row=actions.querySelector('[data-chart-actions]'),note=actions.querySelector('[data-exploration-export-disabled]');
  assert.ok(row&&note&&row.nextElementSibling===note);
  assert.equal(getComputedStyle(actions).flexDirection,'column');
  assert.equal(getComputedStyle(actions).alignItems,'flex-start');
  assert.equal(getComputedStyle(actions).maxWidth,'100%');
  assert.equal(actions.querySelectorAll('[data-copy-draft-link]').length,1);
 }finally{await cleanup();}
});
