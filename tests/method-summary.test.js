import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {sampleQuantile, summarizeMethods} from '../src/lib/methodSummary.js';

test('shift quantiles interpolate and exclude non-finite values without mutating input', () => {
  const values = [100, 10, 20, null, NaN, Infinity];
  assert.equal(sampleQuantile(values, .5), 20);
  assert(Math.abs(sampleQuantile(values, .95) - 92) < 1e-9);
  assert.equal(values[0], 100);
  assert.equal(sampleQuantile([], .5), null);
  assert.equal(sampleQuantile([2], .95), 2);
  assert.equal(sampleQuantile([2], -1), null);
});

test('method summary keeps shifted-only statistics distinct from all-origin counts and missing values', () => {
  const atlas = {origins:[
    {tractId:'1',proxyShiftM:0,weight:1,routingStatus:'ok',nearest:{supermarket:{status:'disconnected'}}},
    {tractId:'1',proxyShiftM:20,weight:100,routingStatus:'ok'},
    {tractId:'2',proxyShiftM:120,weight:5,connectorStatus:'unresolved-access'},
    {tractId:'2',weight:10},
  ],stores:[{connectorStatus:'mapped-entrance'},{connectorStatus:'inferred-building-edge'},{connectorStatus:'unresolved-access'}],
  tracts:{features:[{properties:{id:'1'}},{properties:{id:'2'}},{properties:{id:'3'}}]}};
  const result = summarizeMethods(atlas);
  assert.equal(result.relocatedOriginCount, 2);
  assert.equal(result.relocatedOriginFraction, .5);
  assert.equal(result.relocatedShiftMedianM, 70);
  assert.equal(result.relocatedShiftP95M, 115);
  assert.equal(result.unrecordedShiftOriginCount, 1);
  assert.equal(result.shiftedOver100MCount, 1);
  assert.equal(result.unresolvedOriginCount, 1);
  assert.equal(result.noOriginTractCount, 1);
  assert.equal(result.representedWeight, 116);
  assert.equal(result.disconnectedOriginsByGroup.supermarket, 1);
  assert.equal(result.storeStatusCounts['mapped-entrance'], 1);
  assert.equal(result.validation.referenceMeanAbsoluteDifferenceMinutes, null);
  assert.equal(result.validation.isFieldValidation, false);
});

test('the citywide precomputed method summary remains independent of local origin chunks', () => {
  const frozen={originCount:10995,relocatedOriginCount:7611,representedWeight:8804190,
    validation:{nearestPathsChecked:21715,referenceSucceeded:12,referenceMeanAbsoluteDifferenceMinutes:.345,isFieldValidation:false}};
  const atlas={meta:{methodSummary:frozen},origins:[{tractId:'local',weight:1}],stores:[]};
  const result=summarizeMethods(atlas,{attempted:14,succeeded:13,meanAbsoluteDifferenceMinutes:.4});
  assert.equal(result.originCount,10995);assert.equal(result.representedWeight,8804190);
  assert.equal(result.validation.referenceSucceeded,13);assert.equal(result.validation.nearestPathsChecked,21715);
  assert.equal(summarizeMethods(atlas).validation.referenceMeanAbsoluteDifferenceMinutes,.345);
  assert.equal(frozen.validation.referenceSucceeded,12);
});

test('frozen NYC uncertainty counts and relocated-only quantiles agree with the recorded approaches', () => {
  const atlas = JSON.parse(fs.readFileSync(new URL('../public/data/nyc/atlas.json', import.meta.url)));
  const benchmark = JSON.parse(fs.readFileSync(new URL('../public/data/nyc/benchmark.json', import.meta.url)));
  const result = summarizeMethods(atlas, benchmark);
  assert.equal(result.originCount, 10995);
  assert.equal(result.relocatedOriginCount, 7611);
  assert.equal(result.noOriginTractCount, 35);
  assert.equal(result.relocatedShiftMedianM, 50.15);
  assert(Math.abs(result.relocatedShiftP95M - 113.405) < 1e-9);
  assert.equal(result.relocatedShiftMaxM, 475.15);
  assert.equal(result.shiftedOver100MCount, 813);
  assert.equal(result.representedWeight, 8804190);
  assert.equal(result.clusterRadiusPopulationWeightedMeanM.toFixed(1), '45.8');
  assert.deepEqual(result.storeStatusCounts, {'inferred-building-edge':3466,'geometry-cleared-approach':1156,'mapped-entrance':72,'unresolved-access':10});
  assert.deepEqual(result.disconnectedOriginsByGroup, {supermarket:138,convenience:137});
  assert.equal(result.unresolvedOriginCount, 0);
  assert.equal(result.validation.referenceSucceeded, 12);
  assert.equal(result.validation.retainedApproachConflicts, 0);
});
