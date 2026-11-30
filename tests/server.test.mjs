import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createStudioServer} from '../serve.mjs';

test('static editor serves HTML and exposes no analysis service',async t=>{
  const server=createStudioServer();server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port;
  const response=await fetch(base+'/');assert.equal(response.status,200);
  const html=await response.text();
  assert(html.includes('matrix-shell'));
  assert(html.includes("connect-src 'none'"));
  assert(!html.includes('Analyze meaning'));
  assert(!html.includes("fetch('/api/"));
  assert.equal((await fetch(base+'/api/status')).status,404);
  assert.equal((await fetch(base+'/api/meaning',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,404);
});
