/* Citation-safe text operations. No network, generated prose, or reference lookup. */
(function (root) {
  'use strict';
  const uid = () => globalThis.crypto?.randomUUID?.() || 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  const equal = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

  function citationSpans(text) {
    const spans = [];
    for (let i = 0; i < text.length; i++) {
      if (text[i] === ']') { spans.push({start: i, end: i + 1, text: ']', closed: false}); continue; }
      if (text[i] !== '[') continue;
      const start = i;
      let depth = 1;
      for (i++; i < text.length && text[i] !== '\r' && text[i] !== '\n'; i++) {
        if (text[i] === '[') depth++;
        if (text[i] === ']') {
          depth--;
          if (!depth) { i++; break; }
        }
      }
      spans.push({start, end: i, text: text.slice(start, i), closed: depth === 0});
      i--;
    }
    return spans;
  }

  function citations(text) { return citationSpans(text).map(s => s.text); }
  function proseOnly(text) {
    let result = '', end = 0;
    for (const span of citationSpans(text)) { result += text.slice(end, span.start) + ' '; end = span.end; }
    return result + text.slice(end);
  }
  function masked(text) {
    let result = '', end = 0;
    for (const span of citationSpans(text)) { result += text.slice(end, span.start) + ' '.repeat(span.end - span.start); end = span.end; }
    return result + text.slice(end);
  }
  function wordCount(text) { return (proseOnly(text).match(/[\p{L}\p{N}]+(?:[’'._-][\p{L}\p{N}]+)*/gu) || []).length; }

  function lineRanges(line, structured = false) {
    if (structured) return [{start: line.search(/\S/), end: line.trimEnd().length}];
    const protectedSpans = citationSpans(line);
    const at = new Map(protectedSpans.map(s => [s.start, s]));
    const ranges = [];
    let start = line.search(/\S/);
    if (start < 0) return ranges;
    const abbreviation = /\b(?:Dr|Mr|Mrs|Ms|Prof|vs|Fig|Figs|Eq|Eqs|Ref|Refs|No|Nos|St|Inc|approx|cf|al|vol|pp|e\.g|i\.e)\.$/i;
    for (let i = start; i < line.length; i++) {
      if (at.has(i)) { i = at.get(i).end - 1; continue; }
      if (!'.!?'.includes(line[i])) continue;
      if (line[i] === '.') {
        if (/\d/.test(line[i - 1] || '') && /\d/.test(line[i + 1] || '')) continue;
        if (abbreviation.test(line.slice(0, i + 1))) continue;
        if (/\b[A-Z]\.$/.test(line.slice(0, i + 1)) && /\s+[A-Z]/.test(line.slice(i + 1, i + 8))) continue;
        if (line[i + 1] === '.') continue;
      }
      let end = i + 1;
      while (/["'’”)]/.test(line[end] || '') && end < line.length) end++;
      // References immediately following a full stop belong to that sentence.
      while (true) {
        let cursor = end;
        while (line[cursor] === ' ' || line[cursor] === '\t') cursor++;
        const span = at.get(cursor);
        if (!span) break;
        end = span.end;
        if (line[end] === '.') end++;
      }
      if (end < line.length && !/\s/.test(line[end])) continue;
      ranges.push({start, end});
      start = end;
      while (/\s/.test(line[start] || '') && start < line.length) start++;
      i = start - 1;
    }
    if (start < line.trimEnd().length) ranges.push({start, end: line.trimEnd().length});
    return ranges;
  }

  function parseDocument(text, name = 'Untitled.txt') {
    const newline = text.match(/\r\n|\n|\r/)?.[0] || '\n';
    const doc = {id: uid(), name: safeName(name), originalText: text, prefix: '', segments: [], newline, target: /abstract/i.test(name) ? 250 : 0, notes: '', checkpoints: [], lastExportText: text, created: Date.now()};
    const lines = text.match(/[^\r\n]*(?:\r\n|\n|\r|$)/g) || [];
    for (const whole of lines) {
      if (!whole) continue;
      const line = whole.replace(/(?:\r\n|\n|\r)$/, '');
      const ending = whole.slice(line.length);
      // A reference-only line belongs to the preceding source sentence.
      if (doc.segments.length && citations(line).length && !proseOnly(line).replace(/[\s.,;]/g, '')) {
        const previous = doc.segments.at(-1), trimmed = line.trimEnd();
        previous.original += previous.after + trimmed;
        previous.draft = previous.original;
        previous.locked = citations(previous.original);
        previous.after = line.slice(trimmed.length) + ending;
        previous.originalAfter = previous.after;
        continue;
      }
      const structured = /\t| {3,}/.test(line.trim()) || /^\s*\d+[.)]\s+\S/.test(line);
      const ranges = line.trim() ? lineRanges(line, structured) : [];
      if (!ranges.length) {
        if (doc.segments.length) doc.segments.at(-1).after += whole;
        else doc.prefix += whole;
        continue;
      }
      const leading = line.slice(0, ranges[0].start);
      if (doc.segments.length) doc.segments.at(-1).after += leading;
      else doc.prefix += leading;
      ranges.forEach((range, index) => {
        const original = line.slice(range.start, range.end);
        const after = line.slice(range.end, ranges[index + 1]?.start ?? line.length) + (index === ranges.length - 1 ? ending : '');
        const heading = !structured && original.length < 95 && !/[.!?;]$/.test(original) && !citations(original).length && (original.split(/\s+/).length < 13);
        doc.segments.push({id: uid(), original, draft: original, after, originalAfter: after, locked: citations(original), added: [], note: '', kind: structured ? 'structured' : heading ? 'heading' : 'sentence'});
      });
    }
    if (!doc.segments.length) doc.segments.push({id: uid(), original: '', draft: '', after: '', originalAfter: '', locked: [], added: [], note: '', kind: 'sentence'});
    return doc;
  }

  function exportText(doc) { return doc.continuous ? doc.continuous.draft : doc.prefix + doc.segments.map(s => (s.draft === s.original ? s.draft : s.draft.replace(/\r\n|\n|\r/g, doc.newline)) + s.after).join(''); }
  function enableContinuous(doc) {
    if (doc.continuous) return doc.continuous;
    const audit = auditDocument(doc);
    if (!audit.ok) throw new Error(audit.errors[0]);
    const inheritedNotes = [doc.notes || '', ...doc.segments.filter(s => s.note).map(s => s.original.slice(0,120) + '\n' + s.note)].filter(Boolean).join('\n\n');
    doc.continuous = {draft: exportText(doc), locked: doc.segments.flatMap(s => s.locked), added: doc.segments.flatMap(s => s.added), meanings: [], note: inheritedNotes};
    return doc.continuous;
  }
  function updateContinuous(doc, text) {
    const current = enableContinuous(doc);
    if (!equal(citations(text), current.locked)) return false;
    current.draft = text;
    return true;
  }
  function insertContinuousCitation(doc, token, position) {
    if (!/^\[[^\[\]\r\n]+\]$/.test(token)) throw new Error('Enter one exact bracketed citation.');
    const current = enableContinuous(doc);
    position = Math.max(0, Math.min(current.draft.length, position));
    const containing = citationSpans(current.draft).find(s => position > s.start && position < s.end);
    if (containing) position = containing.end;
    current.draft = current.draft.slice(0, position) + token + current.draft.slice(position);
    current.locked = citations(current.draft); current.added.push(token);
    return position + token.length;
  }
  function paragraphAt(text, start = 0, end = start) {
    start = Math.max(0, Math.min(text.length, start)); end = Math.max(start, Math.min(text.length, end));
    if (end > start && text.slice(start, end).trim()) return {start, end, text: text.slice(start, end), selected: true};
    const breaks = [...text.matchAll(/(?:\r?\n)[ \t]*(?:\r?\n)/g)];
    const before = breaks.filter(m => m.index + m[0].length <= start).at(-1);
    const after = breaks.find(m => m.index >= start);
    const a = before ? before.index + before[0].length : 0, b = after ? after.index : text.length;
    return {start: a, end: b, text: text.slice(a, b), selected: false};
  }
  function validateEdit(segment, text) { return equal(citations(text), segment.locked); }
  function auditDocument(doc) {
    const errors = [];
    if (doc.continuous) {
      const current = doc.continuous;
      if (typeof current.draft !== 'string' || !Array.isArray(current.locked) || !Array.isArray(current.added) || ![...current.locked, ...current.added].every(x => typeof x === 'string')) return {ok: false, errors: ['Continuous draft data is incomplete.'], original: citations(doc.originalText).length, added: 0, current: 0};
      if (!equal(citations(current.draft), current.locked)) errors.push('A protected citation was changed, removed, or reordered.');
      const original = citations(doc.originalText); let position = 0;
      for (const token of current.locked) if (token === original[position]) position++;
      if (position !== original.length) errors.push('An original citation is missing or reordered.');
      if (!equal([...original, ...current.added].sort(), [...current.locked].sort())) errors.push('An unapproved citation was introduced.');
      return {ok: errors.length === 0, errors, original: original.length, added: current.added.length, current: citations(current.draft).length};
    }
    for (const [i, s] of doc.segments.entries()) {
      if (!validateEdit(s, s.draft)) errors.push('Unit ' + (i + 1) + ': a protected citation was changed.');
      let position = 0;
      for (const ref of s.locked) if (ref === citations(s.original)[position]) position++;
      if (position !== citations(s.original).length) errors.push('Unit ' + (i + 1) + ': an original citation is missing or reordered.');
      const expected = [...citations(s.original), ...(s.added || [])].sort();
      if (!equal(expected, [...s.locked].sort())) errors.push('Unit ' + (i + 1) + ': an unapproved citation was introduced.');
    }
    if (!equal(citations(doc.originalText), doc.segments.flatMap(s => citations(s.original)))) errors.push('The original citation inventory no longer matches the source.');
    return {ok: errors.length === 0, errors, original: citations(doc.originalText).length, added: doc.segments.reduce((n, s) => n + s.added.length, 0), current: citations(exportText(doc)).length};
  }

  function parts(text) {
    const spans = citationSpans(text);
    const result = [];
    let start = 0;
    for (let i = 0; i < text.length; i++) {
      const span = spans.find(s => s.start === i);
      if (span) { i = span.end - 1; continue; }
      if (!/[,;:]/.test(text[i])) continue;
      if (text[i] === ',' && /\d/.test(text[i - 1] || '') && /\d/.test(text[i + 1] || '')) continue;
      if (text[i] === ':' && /\w/.test(text[i + 1] || '')) continue;
      let end = i + 1;
      while (text[end] === ' ') end++;
      // Keep immediately following citations with the clause they support.
      while (true) {
        const follow = spans.find(s => s.start === end);
        if (!follow) break;
        end = follow.end;
        while (text[end] === ' ') end++;
      }
      if (end - start > 9 && text.length - end > 9) { result.push(text.slice(start, end)); start = end; }
    }
    result.push(text.slice(start));
    return result;
  }

  function scientificChanges(original, draft) {
    const a = proseOnly(original), b = proseOnly(draft);
    const extract = (text, regex) => (text.match(regex) || []);
    const diff = (before, after) => {
      const remain = after.slice(), removed = [];
      for (const token of before) { const at = remain.indexOf(token); if (at < 0) removed.push(token); else remain.splice(at, 1); }
      return {removed, added: remain};
    };
    const changes = [];
    const number = /[<>≤≥]?[+-]?\d+(?:[.,]\d+)*(?:[eE][+-]?\d+)?(?:\s?(?:%|Å²?|μm|µm|mm|mg|mL|kg|years?|months?))?/g;
    const technical = /\b(?:NM_\d+(?:\.\d+)?|[cp]\.\(?[A-Za-z0-9_().>+-]+|[A-Z][A-Z0-9-]{1,})\b/g;
    const certainty = /\b(?:no|not|without|never|may|might|could|likely|unlikely|significant|nonsignificant|non-significant|higher|lower|more|less)\b/gi;
    for (const [label, regex] of [['Numbers / units', number], ['Terms / abbreviations', technical], ['Negation / certainty', certainty]]) {
      const difference = diff(extract(a, regex), extract(b, regex));
      if (difference.removed.length || difference.added.length) changes.push({label, ...difference});
    }
    return changes;
  }

  function localIssues(text, structured = false) {
    const plain = masked(text), issues = [];
    const occupied = citationSpans(text);
    const add = (kind, title, detail, start, end, replacement) => {
      if (occupied.some(s => start < s.end && end > s.start)) return;
      if (text.slice(start, end) === replacement) return;
      const candidate = text.slice(0, start) + replacement + text.slice(end);
      if (!equal(citations(text), citations(candidate))) return;
      issues.push({kind, title, detail, start, end, replacement, before: text.slice(start, end)});
    };
    const scan = (regex, callback) => { for (const m of plain.matchAll(regex)) callback(m); };
    if (!structured) {
      scan(/\S([ \t]{2,})(?=\S)/g, m => add('spacing', 'Repeated spaces', 'Use one space between words. Check intentional alignment first.', m.index + 1, m.index + m[0].length, ' '));
      scan(/[ \t]+(?=[,.;:!?])/g, m => add('spacing', 'Space before punctuation', 'Punctuation usually follows the preceding word directly.', m.index, m.index + m[0].length, ''));
      scan(/[,;](?=[A-Za-z])/g, m => add('spacing', 'Missing space', 'Add a space after punctuation.', m.index + 1, m.index + 1, ' '));
      scan(/[.!?](?=[A-Z][a-z])/g, m => {
        if (/\b(?:p|c|e|i)\.$/i.test(plain.slice(0, m.index + 1))) return;
        add('spacing', 'Possible missing sentence space', 'Review technical notation before adding a space.', m.index + 1, m.index + 1, ' ');
      });
    }
    scan(/\b([\p{L}]+)[ \t]+\1\b/giu, m => add('grammar', 'Repeated word', 'Check whether this word was repeated accidentally.', m.index, m.index + m[0].length, m[1]));
    scan(/\b(patients|participants|individuals|carriers|eyes|results|findings)\s+(was|is|has)\b/gi, m => {
      const replacement = {was: 'were', is: 'are', has: 'have'}[m[2].toLowerCase()];
      add('grammar', 'Possible subject–verb agreement', 'This plural subject usually takes a plural verb.', m.index, m.index + m[0].length, m[1] + ' ' + replacement);
    });
    scan(/\b(patient|participant|individual|carrier|eye|result|finding)\s+(were|are|have)\b/gi, m => {
      const replacement = {were: 'was', are: 'is', have: 'has'}[m[2].toLowerCase()];
      add('grammar', 'Possible subject–verb agreement', 'Review whether this subject is singular.', m.index, m.index + m[0].length, m[1] + ' ' + replacement);
    });
    scan(/\b(an)\s+(study|patient|result|significant|clinical)\b/gi, m => add('grammar', 'Possible article error', 'These words usually take “a”.', m.index, m.index + m[1].length, m[1] === 'An' ? 'A' : 'a'));
    scan(/\b(a)\s+(analysis|effect|increase|insertion|individual|observation|unpaired)\b/gi, m => add('grammar', 'Possible article error', 'These words usually take “an”.', m.index, m.index + m[1].length, m[1] === 'A' ? 'An' : 'an'));
    scan(/\b(with) age ranging\b/gi, m => add('grammar', 'Possible wording error', 'For several people, use “ages ranging”.', m.index, m.index + m[0].length, m[1] + ' ages ranging'));
    scan(/\b(less)\s+(patients|participants|cases|eyes)\b/gi, m => add('grammar', 'Countable noun', '“Fewer” usually fits countable groups.', m.index, m.index + m[1].length, m[1] === 'Less' ? 'Fewer' : 'fewer'));
    scan(/\b(was|were) showed\b/gi, m => add('grammar', 'Past participle', 'The passive form is usually “shown”.', m.index, m.index + m[0].length, m[1] + ' shown'));
    scan(/\bbetween (\d+(?:\.\d+)?) to (\d+(?:\.\d+)?)\b/gi, m => add('grammar', 'Range wording', 'Use “between … and …”.', m.index, m.index + m[0].length, m[0].replace(/ to /, ' and ')));
    return issues.sort((a, b) => a.start - b.start);
  }

  function replaceProse(text, find, replacement, caseSensitive = false) {
    if (!find) return {text, count: 0};
    const expression = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), caseSensitive ? 'g' : 'gi');
    let end = 0, result = '', count = 0;
    const replace = value => value.replace(expression, () => { count++; return replacement; });
    for (const span of citationSpans(text)) { result += replace(text.slice(end, span.start)) + span.text; end = span.end; }
    result += replace(text.slice(end));
    return {text: result, count};
  }

  function diffTokens(before, after) {
    const tokenize = text => text.match(/\[[^\]\r\n]*\]|\s+|[^\s\[]+|\[/g) || [];
    const a = tokenize(before), b = tokenize(after);
    if (a.length * b.length > 200000) return [{type: 'removed', text: before}, {type: 'added', text: after}];
    const rows = Array.from({length: a.length + 1}, () => new Uint16Array(b.length + 1));
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) rows[i][j] = a[i] === b[j] ? rows[i + 1][j + 1] + 1 : Math.max(rows[i + 1][j], rows[i][j + 1]);
    const result = []; let i = 0, j = 0;
    const push = (type, text) => { if (result.at(-1)?.type === type) result.at(-1).text += text; else result.push({type, text}); };
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) { push('same', a[i++]); j++; }
      else if (j < b.length && (i >= a.length || rows[i][j + 1] >= rows[i + 1][j])) push('added', b[j++]);
      else push('removed', a[i++]);
    }
    return result;
  }

  function safeName(name) { return String(name).replace(/[\x00-\x1f<>:"/\\|?*]/g, '_').replace(/^\.+/, '').slice(0, 160).replace(/(?:\.txt)?$/i, '.txt') || 'Untitled.txt'; }

  function makeZip(files) {
    const encoder = new TextEncoder(), chunks = [], directory = [];
    let offset = 0;
    const crc = bytes => { let value = -1; for (const byte of bytes) { value ^= byte; for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (0xedb88320 & -(value & 1)); } return (value ^ -1) >>> 0; };
    const header = size => { const bytes = new Uint8Array(size); return {bytes, view: new DataView(bytes.buffer)}; };
    const names = new Set();
    for (const file of files) {
      let name = safeName(file.name), n = 2;
      while (names.has(name.toLowerCase())) name = safeName(file.name).replace(/\.txt$/i, ' (' + n++ + ').txt');
      names.add(name.toLowerCase());
      const filename = encoder.encode(name), data = encoder.encode(file.text), checksum = crc(data), local = header(30);
      local.view.setUint32(0, 0x04034b50, true); local.view.setUint16(4, 20, true); local.view.setUint16(6, 0x0800, true);
      local.view.setUint16(12, 33, true); local.view.setUint32(14, checksum, true); local.view.setUint32(18, data.length, true); local.view.setUint32(22, data.length, true); local.view.setUint16(26, filename.length, true);
      chunks.push(local.bytes, filename, data);
      const central = header(46);
      central.view.setUint32(0, 0x02014b50, true); central.view.setUint16(4, 20, true); central.view.setUint16(6, 20, true); central.view.setUint16(8, 0x0800, true);
      central.view.setUint16(14, 33, true); central.view.setUint32(16, checksum, true); central.view.setUint32(20, data.length, true); central.view.setUint32(24, data.length, true); central.view.setUint16(28, filename.length, true); central.view.setUint32(42, offset, true);
      directory.push(central.bytes, filename); offset += 30 + filename.length + data.length;
    }
    const directorySize = directory.reduce((n, bytes) => n + bytes.length, 0), end = header(22);
    end.view.setUint32(0, 0x06054b50, true); end.view.setUint16(8, files.length, true); end.view.setUint16(10, files.length, true); end.view.setUint32(12, directorySize, true); end.view.setUint32(16, offset, true);
    const all = [...chunks, ...directory, end.bytes];
    const result = new Uint8Array(all.reduce((n, bytes) => n + bytes.length, 0)); let cursor = 0;
    for (const bytes of all) { result.set(bytes, cursor); cursor += bytes.length; }
    return result;
  }

  function parseNbib(text) {
    const records = [], skipped = [];
    const chunks = text.replace(/^\uFEFF/, '').replace(/\r\n|\r/g, '\n').split(/\n(?=PMID\s*-)/);
    for (const raw of chunks) {
      if (!raw.trim()) continue;
      const fields = {}; let key = null;
      for (const line of raw.split('\n')) {
        const match = line.match(/^([A-Z0-9]{2,4})\s*-\s?(.*)$/);
        if (match) { key = match[1]; (fields[key] ||= []).push(match[2].trim()); }
        else if (/^\s+\S/.test(line) && key) fields[key][fields[key].length - 1] += ' ' + line.trim();
      }
      const pmid = fields.PMID?.[0]?.trim();
      if (!/^\d{5,9}$/.test(pmid || '')) { skipped.push(raw.slice(0, 90)); continue; }
      records.push({pmid, title: fields.TI?.[0] || 'Untitled record', authors: fields.FAU || fields.AU || [], journal: fields.TA?.[0] || fields.JT?.[0] || '', year: fields.DP?.[0]?.match(/\d{4}/)?.[0] || '', doi: [...(fields.AID || []), ...(fields.LID || [])].find(x => /\[doi\]/i.test(x))?.replace(/\s*\[doi\]/i, '') || '', abstract: (fields.AB || []).join(' '), raw: raw.trim() + '\n\n'});
    }
    return {records, skipped};
  }
  function pmidsIn(text) {
    return citations(text).flatMap(token => /^\[\s*(?:PMID\s*:\s*)?\d{5,9}(?:\s*[,;]\s*\d{5,9})*\s*\]$/i.test(token) ? token.match(/\d{5,9}/g) : []);
  }

  function validateMeaning(value, source) {
    const plain = proseOnly(source);
    if (!value || typeof value.essence !== 'string' || typeof value.purpose !== 'string' || !Array.isArray(value.keyPoints) || !value.keyPoints.length || value.keyPoints.length > 10 || !Array.isArray(value.qualifications) || !Array.isArray(value.doNotLose)) throw new Error('The meaning response is incomplete.');
    const content = [value.essence, value.purpose, ...value.doNotLose];
    for (const item of [...value.keyPoints, ...value.qualifications]) {
      if (!item || typeof item.point !== 'string' || typeof item.sourceQuote !== 'string' || !item.sourceQuote.trim() || !plain.includes(item.sourceQuote)) throw new Error('A meaning point has no exact supporting source quote.');
      content.push(item.point, item.sourceQuote);
    }
    if (content.some(s => typeof s !== 'string' || s.length > 7000 || /[\[\]]/.test(s))) throw new Error('The meaning response contains unsupported citation text.');
    const number = /\d+(?:[.,]\d+)*/g, sourceNumbers = new Set(plain.match(number) || []);
    if (content.some(s => (s.match(number) || []).some(n => !sourceNumbers.has(n)))) throw new Error('The meaning response introduced a number absent from the passage.');
    return {essence: value.essence, purpose: value.purpose, keyPoints: value.keyPoints.map(x => ({point: x.point, sourceQuote: x.sourceQuote})), qualifications: value.qualifications.map(x => ({point: x.point, sourceQuote: x.sourceQuote})), doNotLose: value.doNotLose};
  }
  function validateWorkspace(value) {
    if (!value || value.format !== 'manuscript-txt-studio' || ![1,2].includes(value.version) || !Array.isArray(value.docs) || value.docs.length > 200) throw new Error('This is not a supported Manuscript TXT Studio backup.');
    for (const doc of value.docs) {
      if (!doc || typeof doc.id !== 'string' || typeof doc.name !== 'string' || typeof doc.originalText !== 'string' || typeof doc.prefix !== 'string' || !['\n', '\r\n', '\r'].includes(doc.newline) || !Array.isArray(doc.segments) || !doc.segments.length) throw new Error('A document in this backup is incomplete.');
      for (const s of doc.segments) {
        if (!s || !['id', 'original', 'draft', 'after'].every(k => typeof s[k] === 'string') || !Array.isArray(s.locked) || !Array.isArray(s.added) || ![...s.locked, ...s.added].every(x => typeof x === 'string')) throw new Error('A sentence in this backup is incomplete.');
      }
      if (!auditDocument(doc).ok) throw new Error('Citation integrity failed in ' + doc.name + '. The backup has not been loaded.');
      doc.checkpoints = Array.isArray(doc.checkpoints) ? doc.checkpoints.slice(-5) : [];
      doc.name = safeName(doc.name);
      doc.target = Math.max(0, Math.min(1000000, Number(doc.target) || 0));
      if (doc.continuous) {
        doc.continuous.note = typeof doc.continuous.note === 'string' ? doc.continuous.note : '';
        doc.continuous.meanings = (Array.isArray(doc.continuous.meanings) ? doc.continuous.meanings : []).filter(x => x && typeof x.source === 'string' && x.result).filter(x => { try { validateMeaning(x.result, x.source); return true; } catch { return false; } }).slice(-25);
      }
    }
    if (new Set(value.docs.map(d => d.id)).size !== value.docs.length) throw new Error('Duplicate document identifiers in backup.');
    for (const doc of value.docs) {
      if (new Set(doc.segments.map(s => s.id)).size !== doc.segments.length) throw new Error('Duplicate sentence identifiers in backup.');
      doc.notes = typeof doc.notes === 'string' ? doc.notes : '';
      for (const s of doc.segments) s.note = typeof s.note === 'string' ? s.note : '';
      doc.checkpoints = doc.checkpoints.filter(cp => cp && typeof cp.label === 'string' && cp.snapshot && Array.isArray(cp.snapshot.segments));
    }
    value.library = Array.isArray(value.library) ? value.library.filter(r => r && /^\d{5,9}$/.test(r.pmid) && typeof r.raw === 'string' && typeof r.title === 'string').map(r => ({...r, authors: Array.isArray(r.authors) ? r.authors.filter(a => typeof a === 'string') : [], journal: String(r.journal || ''), year: String(r.year || ''), doi: String(r.doi || ''), abstract: String(r.abstract || '')})) : [];
    return value;
  }

  root.MSTCore = Object.freeze({uid, citationSpans, citations, proseOnly, wordCount, parseDocument, exportText, enableContinuous, updateContinuous, insertContinuousCitation, paragraphAt, validateMeaning, validateEdit, auditDocument, parts, scientificChanges, localIssues, replaceProse, diffTokens, safeName, makeZip, parseNbib, pmidsIn, validateWorkspace});
})(globalThis);
