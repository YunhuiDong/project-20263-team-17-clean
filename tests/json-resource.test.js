import test from 'node:test';
import assert from 'node:assert/strict';
import {createJSONResourceCache} from '../src/lib/jsonResource.js';

const response = data => ({ok:true,json:async()=>data});
const deferred = () => {let resolve;const promise=new Promise(done=>{resolve=done;});return{promise,resolve};};

test('shared downloads continue until their last consumer leaves and are then cached', async () => {
  const download=deferred();let calls=0,signal;
  const cache=createJSONResourceCache((url,options)=>{calls++;signal=options.signal;return download.promise;});
  const first=cache.acquire('/store'),second=cache.acquire('/store');
  await Promise.resolve();
  assert.equal(calls,1);
  first.release();assert.equal(signal.aborted,false);
  download.resolve(response({id:'store'}));
  assert.deepEqual(await second.promise,{id:'store'});
  second.release();
  const cached=cache.acquire('/store');
  assert.deepEqual(await cached.promise,{id:'store'});assert.equal(calls,1);cached.release();
});

test('an abandoned request cannot overwrite the same URL after a retry', async () => {
  const old=deferred(),fresh=deferred();let calls=0;
  const cache=createJSONResourceCache(()=>++calls===1?old.promise:fresh.promise);
  const first=cache.acquire('/tract');
  const rejected=assert.rejects(first.promise,{name:'AbortError'});
  await Promise.resolve();first.release();
  const next=cache.acquire('/tract');await Promise.resolve();
  fresh.resolve(response({id:'new'}));assert.deepEqual(await next.promise,{id:'new'});
  old.resolve(response({id:'old'}));await rejected;
  assert.deepEqual(cache.peek('/tract'),{id:'new'});next.release();
});

test('failed HTTP responses are not cached and the next attempt can succeed', async () => {
  let calls=0;
  const cache=createJSONResourceCache(async()=>++calls===1?{ok:false,status:503}:response({ready:true}));
  const first=cache.acquire('/scenario');await assert.rejects(first.promise,/503/);first.release();
  assert.equal(cache.peek('/scenario'),undefined);
  const retry=cache.acquire('/scenario');assert.deepEqual(await retry.promise,{ready:true});retry.release();
});

test('the cache bounds unused local details while retaining recently used entries', async () => {
  const cache=createJSONResourceCache(async url=>response({url}),2);
  for(const url of ['/one','/two','/three']){const item=cache.acquire(url);await item.promise;item.release();}
  assert.equal(cache.peek('/one'),undefined);
  assert.deepEqual(cache.peek('/two'),{url:'/two'});
  assert.deepEqual(cache.peek('/three'),{url:'/three'});
});
