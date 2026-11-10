import test from 'node:test';
import assert from 'node:assert/strict';
import {mapConstructionEvidence} from '../src/lib/mapConstructionEvidence.js';

const row = (id, weight, minutes, options={}) => ({origin:{id, tractId:'t', weight}, supermarket:{minutes, status:minutes === null ? 'unverified-connector' : 'ok', reaches:minutes !== null && minutes <= 15, ...options}});
const metric = rows => ({id:'t', originCount:rows.length, totalWeight:rows.reduce((sum, row) => sum + row.origin.weight, 0), rows});

test('aggregation evidence weights origin times rather than averaging destinations or representatives', () => {
  const view = mapConstructionEvidence(metric([row('a',100,5), row('b',10,25)]), 'supermarket');
  assert.equal(view.state,'ready'); assert.equal(view.numerator,750); assert.equal(view.mean,750/110);
  assert.equal(view.coverage,100/110); assert.equal(view.rows[1].weightedMinutes,250);
});

test('an unknown positive weight withholds the mean and remains in the coverage denominator', () => {
  const view = mapConstructionEvidence(metric([row('a',100,5), row('b',50,null,{unknown:true})]), 'supermarket');
  assert.equal(view.mean,null); assert.equal(view.missingWeight,50); assert.equal(view.unknownWeight,50);
  assert.equal(view.totalWeight,150); assert.equal(view.coverage,100/150);
});

test('unloaded, stale, duplicate or missing-weight local details never produce fabricated arithmetic', () => {
  const base = metric([row('a',100,5),row('b',10,25)]);
  for (const rows of [[], [row('a',100,5)], [row('a',100,5),row('a',10,25)],
    [{...row('a',100,5),origin:{id:'a',tractId:'old',weight:100}},row('b',10,25)],
    [{...row('a',100,5),origin:{id:'a',tractId:'t'}},row('b',10,25)]]) {
    const view=mapConstructionEvidence({...base,rows},'supermarket');
    assert.equal(view.state,'not-ready'); assert.deepEqual(view.rows,[]);
  }
});

test('empty tracts and zero population weight do not become zero-minute access estimates', () => {
  assert.equal(mapConstructionEvidence(null,'supermarket').state,'no-selection');
  assert.equal(mapConstructionEvidence({id:'t',originCount:0,totalWeight:0,rows:[]},'supermarket').state,'no-population');
  const view=mapConstructionEvidence(metric([row('a',0,5)]),'supermarket');
  assert.equal(view.mean,null); assert.equal(view.coverage,null);
});
