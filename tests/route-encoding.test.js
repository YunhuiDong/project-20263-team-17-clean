import test from 'node:test';
import assert from 'node:assert/strict';
import {routeTimeBin,routeTimeMinutes,routeTimeLegend,routeTimeColor,ROUTE_TIME_MISSING} from '../src/lib/routeEncoding.js';
import {mapLegend} from '../src/lib/mapEncoding.js';

test('whole-route bins have explicit nonoverlapping minute boundaries and retain times above 30',()=>{
  for(const [minutes,bin] of [[0,0],[4.999,0],[5,1],[10,2],[15,3],[20,4],[25,5],[29.999,5],[30,5],[70,5]]) assert.equal(routeTimeBin(minutes),bin);
  for(const value of [null,undefined,NaN,Infinity,-1,'5']) assert.equal(routeTimeBin(value),null);
  assert.deepEqual(routeTimeLegend().map(bin=>bin.label),['0–<5','5–<10','10–<15','15–<20','20–<25','25+']);
});

test('route colors use the current whole-path time including signal waits, independently of retailer group',()=>{
  const route={minutes:4,signalCount:4,group:'supermarket'};
  assert.equal(routeTimeMinutes(route,0),4);
  assert.equal(routeTimeMinutes(route,30),6);
  assert.deepEqual(routeTimeColor(route,0),[...routeTimeLegend()[0].color,255]);
  assert.deepEqual(routeTimeColor(route,30),[...routeTimeLegend()[1].color,255]);
  assert.deepEqual(routeTimeColor(route,30),routeTimeColor({...route,group:'convenience'},30));
  assert.equal(routeTimeMinutes({timeMinutes:12,signalCount:2},15),12.5);
  assert.equal(routeTimeMinutes(null),null);
  assert.equal(routeTimeMinutes({minutes:-1}),null);
  assert.equal(routeTimeMinutes(route,-1),null);
  assert.equal(routeTimeMinutes(route,NaN),null);
  assert.deepEqual(routeTimeColor(null),ROUTE_TIME_MISSING);
});

test('route palette shares the sequential blue tract scale',()=>{
  assert.deepEqual(routeTimeLegend(),mapLegend('time'));
  const luminance=rgb=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
  let previous=Infinity;
  for(const {color} of routeTimeLegend()) {
    const level=luminance(color);assert(level<previous);previous=level;
  }
});
