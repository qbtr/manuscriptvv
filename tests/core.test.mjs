import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/core.js';
const C = globalThis.MSTCore;

const roundTrips = [
  '', 'One sentence.', 'First.[12345678] Second.[23456789]',
  'First. [12345678] [23456789] Next sentence.',
  '\r\n  Introduction\r\n\r\nA study.[Author, 2026 #1]\r\n',
  'Dr. Smith et al. reported 0.315 Å in Fig. 2. Results were similar.',
  'The TIMP3 NM_000362.5:c.454_455insGTA variant produces p.(Tyr152_Leu153delinsCysAsn). Another finding.',
  '第一段。\n繁體中文 [12345678]\n',
  '1. Smith A. Example. Journal. 2026.\n2. Another author.',
  'Group\tCount\tMean\nA\t18\t0.5\nB   4   0.7\n',
  'A thing (Fig. 1). Another thing.\n\nLast line  ',
  'First.[12345678][23456789] Next.\rLast.\r',
  'First.\r\n[12345678]\n[23456789]\r\nNext.\n',
];
for (const [i, text] of roundTrips.entries()) test('lossless TXT round trip ' + i, () => assert.equal(C.exportText(C.parseDocument(text)), text));
test('references follow their source sentence', () => {
  const doc = C.parseDocument('First.[12345678] Second.[23456789]');
  assert.equal(doc.segments.length, 2);
  assert.deepEqual(doc.segments.map(s => s.locked), [['[12345678]'], ['[23456789]']]);
});
test('standalone PMID lines remain with the preceding sentence', () => {
  const text = 'A finding.\r\n[12345678]\r\n[23456789]\r\nNext sentence.\r\n';
  const doc = C.parseDocument(text);
  assert.equal(doc.segments.length, 2);
  assert.deepEqual(doc.segments[0].locked, ['[12345678]', '[23456789]']);
  assert.equal(C.exportText(doc), text);
  assert.equal(C.auditDocument(doc).ok, true);
});
test('decimals, abbreviations and HGVS stay intact', () => {
  assert.equal(C.parseDocument('Dr. Lee et al. reported 0.315 Å for p.(Tyr152_Leu153delinsCysAsn). Another finding.').segments.length, 2);
});
test('exact citation edits are rejected, including additions and malformed brackets', () => {
  const segment = C.parseDocument('A finding.[12345678]').segments[0];
  for (const text of ['A finding.', 'A finding.[12345679]', 'A finding.[12345678][23456789]', 'A finding.[12345678][', 'A finding.[12345678]]']) assert.equal(C.validateEdit(segment, text), false);
  assert.equal(C.validateEdit(segment, 'A revised finding.[12345678]'), true);
});
test('citation order and repeated occurrences are protected', () => {
  const segment = C.parseDocument('A [12345678] and B [23456789] and C [12345678].').segments[0];
  assert.equal(C.validateEdit(segment, 'A [23456789] and B [12345678] and C [12345678].'), false);
});
test('EndNote fields and nested bracket strings are exact', () => assert.deepEqual(C.citations('X [Weber, 1994 #48;Langton, 2000 #47] Y [outer [inner]]'), ['[Weber, 1994 #48;Langton, 2000 #47]', '[outer [inner]]']));
test('source truncation fails a document audit', () => {
  const doc = C.parseDocument('First.[12345678] Second.[23456789]'); doc.segments.pop(); assert.equal(C.auditDocument(doc).ok, false);
});
test('added references require explicit manual inventory', () => {
  const doc = C.parseDocument('First.[12345678]'); const s = doc.segments[0];
  s.draft += '[23456789]'; s.locked.push('[23456789]'); assert.equal(C.auditDocument(doc).ok, false);
  s.added.push('[23456789]'); assert.equal(C.auditDocument(doc).ok, true);
});
test('find and replace excludes all bracketed text', () => {
  assert.deepEqual(C.replaceProse('Smith [Smith, 2026 #2] smith.', 'Smith', 'Jones'), {text: 'Jones [Smith, 2026 #2] Jones.', count: 2});
});
test('literal replacements cannot interpolate dollar tokens', () => assert.equal(C.replaceProse('word.', 'word', '$&').text, '$&.'));
test('spacing suggestions do not touch citations or HGVS', () => {
  const text = 'Text  here,then there .[Author,  2026 #2] p.Tyr152';
  const issues = C.localIssues(text);
  assert.equal(issues.filter(i => i.kind === 'spacing').length, 3);
  for (const issue of issues) assert.deepEqual(C.citations(text.slice(0, issue.start) + issue.replacement + text.slice(issue.end)), C.citations(text));
});
test('structured text alignment is not repaired as prose', () => assert.equal(C.localIssues('Group   18   0.5', true).filter(i => i.kind === 'spacing').length, 0));
test('local grammar catches conservative agreement and articles', () => {
  assert(C.localIssues('The patients was examined. An study was showed.').length >= 3);
});
test('scientific changes report numbers, terms, and certainty', () => {
  const changes = C.scientificChanges('TIMP3 may affect 18 eyes.[12345678]', 'TIMP2 affects 19 eyes.[12345678]');
  assert.deepEqual(changes.map(c => c.label), ['Numbers / units', 'Terms / abbreviations', 'Negation / certainty']);
});
test('citation digits are excluded from scientific change checks', () => assert.deepEqual(C.scientificChanges('18 eyes.[12345678]', '18 eyes.[23456789]'), []));
test('clause components retain citations and all original text', () => {
  const text = 'Patients were examined, [12345678] and measurements were recorded; all findings were reviewed.';
  assert.equal(C.parts(text).join(''), text); assert(C.parts(text)[0].includes('[12345678]'));
});
test('word counts exclude citations', () => assert.equal(C.wordCount('We found 18 eyes.[Author, 2026 #22]'), 4));
test('NBIB parses wrapped titles, multiple authors and raw records', () => {
  const raw = 'PMID- 10000001\nTI  - Synthetic test record with a\n      wrapped title.\nFAU - Example, A\nFAU - Example, B\nDP  - 2026 Nov\nTA  - Test Journal\nAID - 10.0000/test [doi]\n\nPMID- 10000002\nTI  - Second synthetic record\n';
  const parsed = C.parseNbib(raw);
  assert.equal(parsed.records.length, 2); assert.equal(parsed.records[0].title, 'Synthetic test record with a wrapped title.');
  assert.equal(parsed.records[0].authors.length, 2); assert.equal(parsed.records[0].year, '2026');
  assert.equal(parsed.records[0].doi, '10.0000/test'); assert(parsed.records[0].raw.includes('PMID- 10000001'));
});
test('NBIB never invents a missing PMID', () => {
  const parsed = C.parseNbib('TI  - Missing identifier\n'); assert.equal(parsed.records.length, 0); assert.equal(parsed.skipped.length, 1);
});
test('only PMID-shaped brackets are matched to a library', () => assert.deepEqual(C.pmidsIn('[12345678] [PMID: 23456789] [1,2] [Author, 2026 #1] [34567890;45678901]'), ['12345678', '23456789', '34567890', '45678901']));
test('workspace validation rejects broken citation data', () => {
  const value = {format: 'manuscript-txt-studio', version: 1, docs: [C.parseDocument('A.[12345678]')]};
  C.validateWorkspace(value); value.docs[0].segments[0].draft = 'A.';
  assert.throws(() => C.validateWorkspace(value), /Citation integrity/);
});
test('ZIP contains expected file signatures and safe filenames', () => {
  const zip = C.makeZip([{name: '../one.txt', text: 'Original [12345678]'}, {name: '../one.txt', text: 'Second'}]);
  const view = new DataView(zip.buffer); assert.equal(view.getUint32(0, true), 0x04034b50); assert.equal(view.getUint32(zip.length - 22, true), 0x06054b50);
  assert(!new TextDecoder().decode(zip).includes('../one.txt'));
});
test('continuous editor migrates existing edited text without losing citations',()=>{
  const d=C.parseDocument('First.[12345678] Second.[23456789]\r\n');d.segments[0].draft='Revised first.[12345678]';const before=C.exportText(d);C.enableContinuous(d);assert.equal(C.exportText(d),before);assert(C.auditDocument(d).ok);
});
test('continuous editing supports changes spanning sentence and paragraph boundaries',()=>{
  const d=C.parseDocument('First.[12345678]\n\nSecond.[23456789]');C.enableContinuous(d);assert(C.updateContinuous(d,'A combined argument.[12345678] Another finding.[23456789]'));assert(C.auditDocument(d).ok);assert.equal(d.originalText,'First.[12345678]\n\nSecond.[23456789]');
});
test('continuous editing rejects changed, missing, added and reordered citation tokens',()=>{
  const d=C.parseDocument('First.[12345678] Second.[23456789]');C.enableContinuous(d);const original=C.exportText(d);for(const value of ['First. Second.[23456789]','First.[99999999] Second.[23456789]','First.[23456789] Second.[12345678]','First.[12345678] Second.[23456789][34567890]']){assert.equal(C.updateContinuous(d,value),false);assert.equal(C.exportText(d),original);}
});
test('explicit continuous insertion uses exact reference text and records its provenance',()=>{
  const d=C.parseDocument('A finding.[12345678]');C.enableContinuous(d);C.insertContinuousCitation(d,'[23456789]',C.exportText(d).length);assert(C.auditDocument(d).ok);assert.equal(C.auditDocument(d).added,1);assert(C.exportText(d).endsWith('[12345678][23456789]'));
});
test('continuous backup corruption is detected independently of old segmented text',()=>{
  const d=C.parseDocument('A finding.[12345678]');C.enableContinuous(d);d.continuous.draft='A finding.';assert(!C.auditDocument(d).ok);assert.throws(()=>C.validateWorkspace({format:'manuscript-txt-studio',version:2,docs:[d]}),/Citation integrity/);
});
test('v2 workspace preserves complete drafts and accepts v1 migration',()=>{
  for(const version of [1,2]){const d=C.parseDocument('A.[12345678]');if(version===2){C.enableContinuous(d);C.updateContinuous(d,'Revised A.[12345678]');}const workspace=C.validateWorkspace(JSON.parse(JSON.stringify({format:'manuscript-txt-studio',version,docs:[d]})));C.enableContinuous(workspace.docs[0]);assert(C.auditDocument(workspace.docs[0]).ok);assert.equal(C.exportText(workspace.docs[0]),version===2?'Revised A.[12345678]':'A.[12345678]');}
});
test('selected passage takes precedence over paragraph detection',()=>{const text='First paragraph.\n\nSecond paragraph.';assert.equal(C.paragraphAt(text,18,24).text,'Second');assert.equal(C.paragraphAt(text,25).text,'Second paragraph.');});
const semanticSource='We examined 18 samples. The difference may reflect measurement variability; causation was not established.[12345678]';
const semanticResult={essence:'The observed difference has an uncertain cause.',purpose:'Report the finding with its limits.',keyPoints:[{point:'We examined 18 samples.',sourceQuote:'We examined 18 samples.'}],qualifications:[{point:'Causation was not established.',sourceQuote:'causation was not established.'}],doNotLose:['Keep the sample count at 18 and retain uncertainty.']};
test('meaning brief requires exact source support for every point',()=>{assert.deepEqual(C.validateMeaning(semanticResult,semanticSource),semanticResult);assert.throws(()=>C.validateMeaning({...semanticResult,keyPoints:[{point:'An unsupported claim',sourceQuote:'This was proved.'}]},semanticSource),/source quote/);});
test('meaning brief cannot introduce or hallucinate PMID brackets',()=>{assert.throws(()=>C.validateMeaning({...semanticResult,essence:'A result.[99999999]'},semanticSource),/citation text/);});
test('meaning brief cannot introduce a new numerical value',()=>{assert.throws(()=>C.validateMeaning({...semanticResult,essence:'The study examined 19 samples.'},semanticSource),/number absent/);});
