import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createStudioServer} from '../serve.mjs';

test('editor serves white-on-black UI with no manuscript analysis service',async t=>{
  const server=createStudioServer();server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port;
  const response=await fetch(base+'/');assert.equal(response.status,200);
  const html=await response.text();
  assert(html.includes('matrix-shell'));
  assert(html.includes("connect-src 'self'"));
  assert(html.includes('id="journal-name"'));
  assert(html.includes('id="word-target"'));
  assert(!html.includes('Analyze meaning'));
  assert(!html.includes("fetch('/api/meaning"));
  assert(!html.includes('localStorage.setItem'));
  assert(!html.includes('sessionStorage.setItem'));
  assert(!html.includes("addEventListener('pagehide'"));
  assert(html.includes('MEMORY ONLY'));
  assert(html.includes('Save workspace backup'));
  assert.equal((await fetch(base+'/api/status')).status,404);
  assert.equal((await fetch(base+'/api/meaning',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,404);
});

test('journal jobs accept only public names and return source-backed profiles',async t=>{
  const {fixture}=await import('./journal-fixture.mjs');
  let received,finish;
  const server=createStudioServer({surveyor:query=>{received=query;return new Promise(resolve=>finish=resolve);}});server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port;
  const post=value=>fetch(base+'/api/journal/survey',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
  assert.equal((await post({journalName:'Synthetic Journal',draft:'private draft'})).status,400);assert.equal(received,undefined);
  const blocked=await fetch(base+'/api/journal/survey',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://foreign.org'},body:'{}'});assert.equal(blocked.status,403);
  assert.equal((await fetch(base+'/api/journal/status')).status,200);
  const response=await post({journalName:'Synthetic Journal',articleType:'Research'});assert.equal(response.status,202);const job=await response.json();assert.deepEqual(received,{journalName:'Synthetic Journal',articleType:'Research'});
  assert.equal((await post({journalName:'Another Journal'})).status,409);
  assert.equal((await (await fetch(base+'/api/journal/survey/'+job.id)).json()).status,'running');
  const resumed=await (await fetch(base+'/api/journal/status')).json();assert.equal(resumed.recentJob.id,job.id);assert.deepEqual(resumed.recentJob.query,received);
  finish(fixture());await new Promise(resolve=>setImmediate(resolve));
  const result=await (await fetch(base+'/api/journal/survey/'+job.id)).json();assert.equal(result.status,'complete');assert.equal(result.profile.requirements[0].maximum,300);
});
