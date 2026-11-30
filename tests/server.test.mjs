import test from 'node:test';
import assert from 'node:assert/strict';
// Run against the locally started application, without making a model request.
test('local meaning service reports its availability',async()=>{const response=await fetch('http://127.0.0.1:8766/api/status');assert(response.ok);const value=await response.json();assert.equal(value.meaning,true);assert.equal(value.provider,'Codex');});
test('meaning requests from other origins are rejected before inference',async()=>{const response=await fetch('http://127.0.0.1:8766/api/meaning',{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://example.com'},body:JSON.stringify({source:'A test passage.'})});assert.equal(response.status,403);});
test('empty meaning requests do not start inference',async()=>{const response=await fetch('http://127.0.0.1:8766/api/meaning',{method:'POST',headers:{'Content-Type':'application/json','Origin':'http://127.0.0.1:8766'},body:JSON.stringify({source:''})});assert.equal(response.status,400);});
