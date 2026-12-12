import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/journal-core.js';
import '../src/core.js';
import {validateQuery,surveyPrompt,confirmSources,finalizeSurvey} from '../journal-survey.mjs';
const J=globalThis.MSTJournal,C=globalThis.MSTCore;
import {fixture} from './journal-fixture.mjs';
test('journal requests allow names only and never document payloads',()=>{
  assert.deepEqual(validateQuery({journalName:' PLOS ONE '}),{journalName:'PLOS ONE',articleType:''});
  for(const key of ['text','draft','docs','source','nbib','prompt','url'])assert.throws(()=>validateQuery({journalName:'A journal',[key]:'private text'}));
  for(const value of [{},[],null,{journalName:'A'.repeat(161)},{journalName:'A\nB'},{journalName:'A',articleType:2}])assert.throws(()=>validateQuery(value));
  const prompt=surveyPrompt({journalName:'A Journal',articleType:'Review'});assert(prompt.includes('live web search'));assert(prompt.includes('not_found'));assert(!prompt.includes('file name:'));
});
test('journal profile limits need sources and preserve unknown vs unlimited',()=>{
  const p=fixture();assert.equal(J.wordGoal(p.requirements[0]),300);assert.equal(J.wordGoal(p.requirements[2]),null);
  p.requirements[0].sourceUrl='https://unlisted.org/';assert.throws(()=>J.validateProfile(p),/source/);
  const unlimited=fixture();Object.assign(unlimited.requirements[0],{status:'unlimited',maximum:null});assert.equal(J.wordGoal(J.validateProfile(unlimited).requirements[0]),null);
  unlimited.requirements[0].maximum=0;assert.throws(()=>J.validateProfile(unlimited),/limit/);
  const missing=fixture();missing.requirements[2].maximum=100;assert.throws(()=>J.validateProfile(missing));
});
test('article-specific rules stay separate and character limits do not become word goals',()=>{
  const p=fixture();assert.deepEqual(J.forArticle(p,'Research').map(r=>r.maximum),[300,null]);assert.deepEqual(J.forArticle(p,'Review').map(r=>r.maximum),[200,null]);
  p.requirements[0].unit='characters';assert.equal(J.wordGoal(p.requirements[0]),null);
  p.status='ambiguous';assert.throws(()=>J.validateProfile(p),/identity/);
});
test('unknown limits can cite the official page checked without becoming known limits',()=>{
  const p=fixture();p.requirements[2].sourceUrl=p.instructionsUrl+'#references';
  const r=J.validateProfile(p).requirements[2];assert.equal(r.status,'not_found');assert.equal(r.maximum,null);assert.equal(J.wordGoal(r),null);
  p.requirements[0].sourceUrl=p.instructionsUrl+'#abstract';assert.doesNotThrow(()=>J.validateProfile(p));
});
test('an unavailable author guide produces an explicit unavailable report',()=>{
  const raw=fixture();raw.instructionsUrl=null;raw.coverage='partial';
  const p=finalizeSurvey(raw,{journalName:'Synthetic Journal',articleType:''});assert.equal(p.status,'not_found');assert.equal(p.coverage,'unavailable');assert.deepEqual(p.requirements,[]);assert(p.warnings.some(x=>x.includes('No writing limits')));
});
test('an unconfirmed optional source cannot discard supported rules or invent a limit',()=>{
  const p=fixture(),url='https://journals.publisher.org/unconfirmed';p.sources.push({title:'Other guide',url});p.requirements[1].sourceUrl=url;
  const result=confirmSources(p,[p.instructionsUrl]);assert.equal(result.coverage,'partial');assert.equal(result.requirements[0].maximum,300);assert.equal(result.requirements[1].status,'not_found');assert.equal(result.requirements[1].maximum,null);assert.equal(result.requirements[1].sourceUrl,null);
});
test('research cannot return source URLs absent from actual web results',()=>{
  const p=fixture();assert.throws(()=>confirmSources(p,[]),/No public/);assert.throws(()=>confirmSources(p,['https://elsewhere.org/']),/absent/);
  assert.equal(confirmSources(p,[p.instructionsUrl+'#abstract']),p);
});
test('unsafe source links and invalid numeric limits are rejected',()=>{
  for(const url of ['javascript:alert(1)','file:///private','http://localhost/','http://127.0.0.1/','http://[::1]/','https://a:b@publisher.org/','https://publisher.local/'])assert.equal(J.publicUrl(url),false);
  assert.equal(J.publicUrl('https://journals.plos.org/plosone/s/submission-guidelines'),true);
  for(const maximum of [-1,1.5,1000001,'300']){const p=fixture();p.requirements[0].maximum=maximum;assert.throws(()=>J.validateProfile(p));}
});
test('word goals and journal profiles survive backup without changing manuscript or citation inventory',()=>{
  const d=C.parseDocument('A source claim. [12345678]\r\nAnother claim. [23456789]','Abstract.txt');C.enableContinuous(d);d.target=275;
  const before=C.exportText(d),p=fixture(),backup=C.validateWorkspace(JSON.parse(JSON.stringify({format:'manuscript-txt-studio',version:2,docs:[d],library:[],journalProfiles:[p]})));
  assert.equal(backup.docs[0].target,275);assert.equal(C.exportText(backup.docs[0]),before);assert.deepEqual(C.citations(before),['[12345678]','[23456789]']);assert.equal(J.validateProfile(backup.journalProfiles[0]).requirements[0].maximum,300);
});
