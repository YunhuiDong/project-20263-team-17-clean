import test from 'node:test';
import assert from 'node:assert/strict';
import {comparisonKeyboardIndex,comparisonView} from '../src/lib/comparisonView.js';

const metric=(id,direct,network)=>({id,name:`Tract ${id}`,supermarket:{minutes:network,directMinutes:direct}});

test('comparison focus includes boundaries, accounts for both axes, and preserves every full-range pair',()=>{
  const metrics=[metric('zero',0,0),metric('boundary',30,30),metric('network-out',10,30.01),metric('direct-out',31,20),metric('missing',null,5),metric('negative',-1,5),metric('infinite',1,Infinity)];
  const focus=comparisonView(metrics,'supermarket');
  assert.equal(focus.maximum,30);assert.deepEqual(focus.points.map(p=>p.id),['zero','boundary']);
  assert.equal(focus.paired.length,4);assert.equal(focus.outsideCount,2);assert.equal(focus.incompleteCount,3);
  const all=comparisonView(metrics,'supermarket',{range:'all'});
  assert.equal(all.maximum,40);assert.equal(all.outsideCount,0);assert.equal(all.points.length,4);
  assert.equal(all.points[2],metrics[2]);assert.equal(metrics[2].supermarket.minutes,30.01);
});

test('an outside selection is retained honestly with a visible fallback tab stop, then visible in full range',()=>{
  const metrics=[metric('near',4,8),metric('far',50,93.78)];
  const focus=comparisonView(metrics,'supermarket',{selectedId:'far'});
  assert.equal(focus.selected.id,'far');assert.equal(focus.selectedVisible,false);assert.equal(focus.tabStopId,'near');
  const all=comparisonView(metrics,'supermarket',{selectedId:'far',range:'all'});
  assert.equal(all.maximum,100);assert.equal(all.selectedVisible,true);assert.equal(all.tabStopId,'far');
  const incomplete=comparisonView([metric('unknown',4,null)],'supermarket',{selectedId:'unknown'});
  assert.equal(incomplete.selectedIncomplete,true);assert.equal(incomplete.selected,null);assert.equal(incomplete.tabStopId,null);
});

test('empty or group-incomplete comparisons retain finite nonzero domains and no phantom points',()=>{
  for(const metrics of [[],[metric('only-supermarket',2,3)]]){
    const view=comparisonView(metrics,'convenience',{range:'all'});
    assert.equal(view.maximum,10);assert.equal(view.points.length,0);assert.equal(view.outsideCount,0);
    assert.equal(view.incompleteCount,metrics.length);assert.equal(view.tabStopId,null);
  }
});

test('comparison keyboard navigation traverses only the displayed points and handles empty windows',()=>{
  assert.equal(comparisonKeyboardIndex('ArrowLeft',0,3),2);
  assert.equal(comparisonKeyboardIndex('ArrowRight',2,3),0);
  assert.equal(comparisonKeyboardIndex('Home',2,3),0);assert.equal(comparisonKeyboardIndex('End',0,3),2);
  assert.equal(comparisonKeyboardIndex('ArrowDown',0,1),0);
  assert.equal(comparisonKeyboardIndex('Escape',0,3),null);assert.equal(comparisonKeyboardIndex('End',0,0),null);
});
