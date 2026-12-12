(function () {
  'use strict';
  const C=globalThis.MSTCore, J=globalThis.MSTJournal, A=globalThis.MSTAppearance, $=id=>document.getElementById(id), KEY='manuscript-txt-studio-v1';
  const h=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon=name=>'<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>';
  const btn=(text,action,extra='')=>'<button type="button" class="button '+extra+'" data-action="'+action+'">'+text+'</button>';
  const clone=value=>JSON.parse(JSON.stringify(value));
  const rich=text=>{let out='',end=0;for(const s of C.citationSpans(text)){out+=h(text.slice(end,s.start))+'<span class="citation-chip">'+h(s.text)+'</span>';end=s.end;}return out+h(text.slice(end));};
  let state={docs:[],library:[],journalProfiles:[],journalChecks:{},appearance:A.normalize(),journalQuery:{journalName:'',articleType:''},activeJournal:null,activeId:null,fontSize:16,encoding:'auto',uiVersion:7,sourceVisible:false,cycleMode:false},timer,toastTimer,checkTimer,history=new Map(),lastHistory=0;
  let journalJob=null,journalAvailable=null,journalArticle='',journalMessage='';
  let positions=new Map(),pendingBackup=null,referencePosition=null,unreadable=null;
  let currentIssues=[],dismissed=new Set(),legacyBrowserCopy=null,sessionRevision=0,backupRevision=0,cycleBoardScroll=0;
  const doc=()=>state.docs.find(d=>d.id===state.activeId);
  const continuous=d=>C.enableContinuous(d);
  const screen=d=>C.exportText(d).replace(/\r\n|\r/g,'\n');
  const storage=(d,text)=>text.replace(/\r\n|\r|\n/g,d.newline);
  const dirty=d=>C.exportText(d)!==d.lastExportText;
  const stamp=()=>new Date().toISOString().replace(/[:.]/g,'-').slice(0,19);
  const workspace=()=>({format:'manuscript-txt-studio',version:2,...state,savedAt:new Date().toISOString()});

  function toast(message,error=false){clearTimeout(toastTimer);$('toast').hidden=false;$('toast').textContent=message;$('toast').className='toast'+(error?' error':'');toastTimer=setTimeout(()=>$('toast').hidden=true,error?9000:4500);}
  function updateMemoryStatus(){if($('save-status'))$('save-status').textContent='MEMORY ONLY · '+(sessionRevision!==backupRevision?'Save workspace to keep changes':'No browser autosave');}
  function markChanged(){sessionRevision++;updateMemoryStatus();}
  function download(name,data,type='text/plain;charset=utf-8'){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  function snapshot(d){return clone({name:d.name,target:d.target,prefix:d.prefix,newline:d.newline,segments:d.segments,continuous:continuous(d)});}
  function remember(force=false){const d=doc();if(!d)return;const t=Date.now();if(!force&&t-lastHistory<800)return;const item=history.get(d.id)||{undo:[],redo:[]};item.undo.push(snapshot(d));item.undo=item.undo.slice(-60);item.redo=[];history.set(d.id,item);lastHistory=t;}
  function restore(d,value){const candidate={...d,...clone(value)};if(!value.continuous)delete candidate.continuous;C.enableContinuous(candidate);if(!C.auditDocument(candidate).ok)throw new Error('Citation integrity check failed for this checkpoint.');Object.assign(d,candidate);}
  function undo(redo=false){const d=doc(),item=history.get(d?.id);if(!item)return;const from=redo?item.redo:item.undo,to=redo?item.undo:item.redo;if(!from.length)return;to.push(snapshot(d));restore(d,from.pop());lastHistory=0;markChanged();render();}
  function checkpoint(label){const d=doc();if(!d)return;(d.checkpoints||=[]).push({id:C.uid(),label:label||'Checkpoint',time:Date.now(),snapshot:snapshot(d)});d.checkpoints=d.checkpoints.slice(-5);markChanged();}
  function audit(docs=[doc()]){for(const d of docs.filter(Boolean)){const result=C.auditDocument(d);if(!result.ok){toast('Export stopped: '+result.errors[0],true);return false;}}return true;}
  function saveTxt(){const d=doc();if(!d||!audit())return;download(d.name,(d.bom?'\uFEFF':'')+C.exportText(d));d.lastExportText=C.exportText(d);markChanged();renderFiles();toast('Downloaded '+d.name+' with exact bracketed citations.');}
  function backup(){download('Manuscript-workspace-'+stamp()+'.json',JSON.stringify(workspace(),null,2),'application/json');backupRevision=sessionRevision;updateMemoryStatus();toast('Workspace backup downloaded. Browser autosave is off.');}
  async function copy(text){try{await navigator.clipboard.writeText(text);toast('Copied.');}catch{toast('Clipboard access is unavailable. Save TXT instead.',true);}}
  function exportAll(){if(!state.docs.length||!audit(state.docs))return;download('Manuscript-TXT-'+stamp()+'.zip',C.makeZip(state.docs.map(d=>({name:d.name,text:(d.bom?'\uFEFF':'')+C.exportText(d)}))),'application/zip');state.docs.forEach(d=>d.lastExportText=C.exportText(d));markChanged();closeModal();renderFiles();}
  function exportNbib(){if(!audit(state.docs))return;const used=new Set(state.docs.flatMap(d=>C.pmidsIn(C.exportText(d)))),records=state.library.filter(r=>used.has(r.pmid));if(!records.length)return toast('No cited PMIDs match an imported NBIB record.',true);download('Cited-references.nbib',records.map(r=>r.raw).join(''));toast('Exported '+records.length+' original NBIB records.');}

  function modal(title,body,footer='',wide=false){closeModal();$('modal').className=wide?'wide':'';$('modal-content').innerHTML='<div class="modal-header"><h2 id="modal-title">'+h(title)+'</h2><button class="button icon-only" data-action="close-modal" aria-label="Close dialog">'+icon('close')+'</button></div><div class="modal-body">'+body+'<div id="modal-error" role="alert"></div></div>'+(footer?'<div class="modal-footer">'+footer+'</div>':'');$('modal').showModal();}
  function closeModal(){if($('modal').open)$('modal').close();}
  function error(message){if($('modal').open&&$('modal-error'))$('modal-error').textContent=message;else toast(message,true);}
  function addDocument(d){if(state.docs.length===1&&state.docs[0].scratch&&C.exportText(state.docs[0])===''&&!continuous(state.docs[0]).note)state.docs=[];if(state.docs.length>=200)throw new Error('Export this workspace before opening more than 200 files.');let name=d.name,n=2;while(state.docs.some(x=>x.name.toLowerCase()===name.toLowerCase()))name=d.name.replace(/\.txt$/i,' ('+n++ +').txt');d.name=name;C.enableContinuous(d);state.docs.push(d);state.activeId=d.id;positions.set(d.id,{start:0,end:0});}
  function newFile(){modal('New TXT file','<label class="form-field">File name<input id="new-name" value="Untitled.txt"></label><label class="form-field">Starting text (optional)<textarea id="new-text" placeholder="Paste source text and its existing citations, or start with an empty document."></textarea></label>',btn('Cancel','close-modal')+btn('Create file','create-file','primary'));$('new-name').select();}
  async function decode(file){if(file.size>20*1024*1024)throw new Error(file.name+' exceeds 20 MB.');const bytes=new Uint8Array(await file.arrayBuffer());let encoding=state.encoding==='auto'?'utf-8':state.encoding;if(bytes[0]===255&&bytes[1]===254)encoding='utf-16le';if(bytes[0]===254&&bytes[1]===255)encoding='utf-16be';try{return {text:new TextDecoder(encoding,{fatal:true}).decode(bytes),bom:bytes[0]===239&&bytes[1]===187&&bytes[2]===191};}catch{throw new Error('Cannot decode '+file.name+'. Choose its encoding in Settings, then open it again.');}}
  async function openTxt(files){let count=0,fail=[];for(const file of files){if(!/\.txt$/i.test(file.name))continue;try{const value=await decode(file),d=C.parseDocument(value.text,file.name);d.bom=value.bom;addDocument(d);count++;}catch(e){fail.push(e.message);}}if(count){markChanged();render();toast('Opened '+count+' TXT file'+(count===1?'':'s')+'. You can type anywhere in the full draft.');}if(fail.length)toast(fail[0],true);}
  async function openNbib(files){let added=0,duplicates=0,skipped=0;const ids=new Set(state.library.map(r=>r.pmid));for(const file of files){if(!/\.nbib$/i.test(file.name))continue;try{const parsed=C.parseNbib((await decode(file)).text);skipped+=parsed.skipped.length;for(const r of parsed.records){if(ids.has(r.pmid)){duplicates++;continue;}ids.add(r.pmid);state.library.push(r);added++;}}catch(e){toast(e.message,true);}}state.library.sort((a,b)=>(b.year||'').localeCompare(a.year||'')||a.title.localeCompare(b.title));markChanged();renderFiles();if($('reference-results'))renderReferenceResults();toast(added+' references added'+(duplicates?' · '+duplicates+' duplicate PMIDs skipped':'')+(skipped?' · '+skipped+' missing-PMID records skipped':''));}
  async function openBackup(file){try{const value=C.validateWorkspace(JSON.parse(await file.text()));pendingBackup=value;modal('Restore workspace?','<p>This backup contains '+value.docs.length+' files and '+value.library.length+' NBIB records. Restore replaces the current in-memory workspace. Download a backup first if you need both.</p>',btn('Cancel','close-modal')+btn('Back up current workspace','backup')+btn('Restore','confirm-backup','primary'));}catch(e){toast(e.message,true);}}

  function renderFiles(){
    $('file-count').textContent=state.docs.length;
    $('save-button').disabled=!doc();
    $('library-count').textContent=state.library.length;
    $('file-list').innerHTML=state.docs.map(d=>'<div class="file-row '+(d.id===state.activeId?'active':'')+'"><button class="file-select" data-action="select-file" data-id="'+h(d.id)+'" title="'+h(d.name)+'">'+h(d.name)+(dirty(d)?'<span class="dirty-mark">*</span>':'')+'</button><button class="file-close" data-action="close-file" data-id="'+h(d.id)+'" aria-label="Close '+h(d.name)+'">×</button></div>').join('');
    $('cycle-toggle').setAttribute('aria-pressed',String(state.cycleMode));$('cycle-toggle').textContent=state.cycleMode?'Cycle mode ON':'Cycle mode';
    $('cycle-navigation').hidden=!state.cycleMode;
    $('cycle-previous').disabled=$('cycle-next').disabled=state.docs.length<2;
    $('cycle-counter').textContent=(state.docs.findIndex(x=>x.id===state.activeId)+1)+' / '+state.docs.length;
    $('cycle-help').innerHTML=state.docs.length<2?'Open more TXT for cards':'Left / Right to select<br>Enter to edit · Esc to browse';
    $('cycle-counter').setAttribute('aria-label','Document '+(state.docs.findIndex(x=>x.id===state.activeId)+1)+' of '+state.docs.length);
  }
  function captureEditorView(){
    const d=doc(),e=$('document-editor'),source=$('original-editor');if(!d||!e)return;
    if($('cycle-stage'))cycleBoardScroll=$('cycle-stage').scrollTop;
    positions.set(d.id,{...positions.get(d.id),start:e.selectionStart,end:e.selectionEnd,scrollTop:e.scrollTop,sourceScroll:source?.scrollTop||0,seen:true});
  }
  function restoreEditorView(){
    if($('cycle-stage'))$('cycle-stage').scrollTop=cycleBoardScroll;
    document.querySelectorAll('.cycle-card-preview-button').forEach(card=>{card.scrollTop=positions.get(card.dataset.id)?.scrollTop||0;});
    const d=doc(),e=$('document-editor'),p=positions.get(d?.id);if(!e||!p)return;
    e.setSelectionRange(Math.min(p.start||0,e.value.length),Math.min(p.end||0,e.value.length));e.scrollTop=p.scrollTop||0;if($('original-editor'))$('original-editor').scrollTop=p.sourceScroll||0;
  }
  function selectDocument(id,browse=state.cycleMode){
    if(!state.docs.some(x=>x.id===id))return;clearTimeout(checkTimer);captureEditorView();state.activeId=id;dismissed.clear();lastHistory=0;render();markChanged();
    if(browse){$('cycle-stage')?.focus({preventScroll:true});document.querySelector('.cycle-card.is-active')?.scrollIntoView({block:'nearest',inline:'nearest'});}
  }
  function flipDocument(direction){
    if(state.docs.length<2)return;
    const current=state.docs.findIndex(x=>x.id===state.activeId),next=(current+direction+state.docs.length)%state.docs.length;
    selectDocument(state.docs[next].id,true);
  }
  function cardColumns(){return Math.max(1,Math.min(4,state.docs.length,Math.floor(($('workspace-main').clientWidth-28)/180)));}
  function editCycleCard(id,expand=false){
    if(!state.docs.some(d=>d.id===id))return;if(expand)state.cycleMode=false;
    selectDocument(id,false);$('document-editor')?.focus({preventScroll:true});restoreEditorView();
  }
  function stackEditor(editor){
    if(!state.cycleMode)return editor;
    const columns=cardColumns(),rows=Math.ceil(state.docs.length/columns);
    const cards=state.docs.map((d,index)=>{
      const active=d.id===state.activeId,text=C.exportText(d);
      const header='<header class="cycle-card-header"><button class="cycle-card-select" data-action="select-file" data-id="'+h(d.id)+'" aria-pressed="'+active+'" aria-label="Select '+h(d.name)+'" title="'+h(d.name)+'">'+h(d.name)+'</button><span class="cycle-card-words">'+C.wordCount(text)+'w</span><button class="button cycle-card-expand" data-action="expand-cycle-card" data-id="'+h(d.id)+'" aria-label="Expand '+h(d.name)+'">Expand</button></header>';
      const content=active?editor.replace('class="editor-grid ','class="editor-grid cycle-front '):'<button class="cycle-card-preview-button" data-action="edit-cycle-card" data-id="'+h(d.id)+'" aria-label="Edit '+h(d.name)+'" title="Click to edit this card"><pre class="cycle-card-preview">'+h(text)+'</pre></button>';
      return '<article class="cycle-card '+(active?'is-active':'')+'" data-card-id="'+h(d.id)+'" style="--card-order:'+(state.docs.length-index)+'">'+header+content+'</article>';
    }).join('');
    return '<section id="cycle-stage" class="cycle-stage" data-columns="'+columns+'" style="--card-columns:'+columns+';--card-rows:'+rows+'" tabindex="0" role="region" aria-label="Loaded TXT cards" aria-describedby="cycle-help" aria-keyshortcuts="ArrowLeft ArrowRight Enter Alt+ArrowLeft Alt+ArrowRight">'+cards+'</section>';
  }
  function goalStatus(){const d=doc(),n=C.wordCount(C.exportText(d));return d.target?(n>d.target?(n-d.target)+' over':(d.target-n)+' left'):'';}
  function stats(){const d=doc();if(!d)return '';const n=C.wordCount(C.exportText(d));return '<span title="Words, excluding citations">'+n+'w</span><label class="goal-field">Goal <input id="word-target" aria-label="Word count goal" type="number" min="0" max="1000000" step="1" placeholder="None" value="'+(d.target||'')+'" title="Editable per-file word goal. Clear to remove."></label><span id="goal-status" class="goal-status">'+goalStatus()+'</span><span class="lock-status" title="Protected bracket groups">'+C.citations(C.exportText(d)).length+' refs</span>';}
  function ensureDocument(){
    if(doc())return;
    if(state.docs.length){state.activeId=state.docs[0].id;return;}
    const scratch=C.parseDocument('','Untitled.txt');scratch.scratch=true;addDocument(scratch);
  }
  function normalizePreferences(value){
    state.appearance=A.normalize(value.appearance);state.journalQuery={journalName:typeof value.journalQuery?.journalName==='string'?value.journalQuery.journalName.slice(0,160):'',articleType:typeof value.journalQuery?.articleType==='string'?value.journalQuery.articleType.slice(0,160):''};
    state.fontSize=value.uiVersion>=3?Math.min(24,Math.max(12,Number(value.fontSize)||16)):16;
    state.sourceVisible=value.uiVersion>=3&&!!value.sourceVisible;
    state.cycleMode=value.cycleMode===true;
    state.journalProfiles=(Array.isArray(value.journalProfiles)?value.journalProfiles:[]).slice(-12).flatMap(p=>{try{return [J.validateProfile(p)];}catch{return [];}});
    state.journalChecks=value.journalChecks&&typeof value.journalChecks==='object'&&!Array.isArray(value.journalChecks)?Object.fromEntries(Object.entries(value.journalChecks).filter(([k,v])=>k.length<250&&typeof v==='boolean').slice(-1500)):{};
    state.activeJournal=state.journalProfiles.some(p=>profileKey(p)===value.activeJournal)?value.activeJournal:state.journalProfiles.length?profileKey(state.journalProfiles.at(-1)):null;
    state.uiVersion=7;
  }
  function render(){
    ensureDocument();applyAppearance();renderFiles();const d=doc(),showSource=state.sourceVisible&&!state.cycleMode;
    $('workspace-main').innerHTML='<div class="document-toolbar"><h1 title="'+h(d.name)+'">'+h(d.name)+'</h1><div id="document-stats" class="document-statline">'+stats()+'</div><div class="editor-tools">'+btn('Undo','undo')+btn('Redo','redo')+btn('Find','find')+btn(showSource?'Source ON':'Source','toggle-source')+btn('Checks','checks')+'<button class="button type-tool" data-action="font-down" aria-label="Smaller text">A−</button><button class="button type-tool" data-action="font-up" aria-label="Larger text">A+</button></div></div>'+stackEditor('<section class="editor-grid '+(showSource?'split':'')+'"><section class="editor-pane source-pane" '+(showSource?'':'hidden')+'><div class="pane-label">ORIGINAL <span>READ ONLY</span></div><textarea id="original-editor" readonly aria-label="Original source text">'+h(d.originalText)+'</textarea></section><section class="editor-pane draft-pane"><div class="pane-label">DRAFT <span>PMID LOCKED</span></div><label class="sr-only" for="document-editor">Full manuscript draft</label><textarea id="document-editor" spellcheck="true" lang="en" placeholder="Type or paste your manuscript here…">'+h(screen(d))+'</textarea></section></section>')+'<div id="editor-alert" class="editor-alert" role="status"></div>';
    restoreEditorView();updateCursor();
  }
  function diffHtml(d){return C.diffTokens(d.originalText,C.exportText(d)).map(t=>'<span class="'+(t.type==='added'?'diff-added':t.type==='removed'?'diff-removed':'')+'">'+h(t.text)+'</span>').join('');}
  function notesDialog(){const d=doc();if(!d)return;modal('Notes','<label class="form-field">Your notes<textarea id="file-notes" placeholder="Key points, wording, or questions to revisit…">'+h(continuous(d).note)+'</textarea></label><p class="microcopy">Notes are saved in workspace backups, outside manuscript TXT.</p>',btn('Done','close-modal'));}
  function changesDialog(){if(doc())modal('Original → draft','<div class="diff-content">'+diffHtml(doc())+'</div>',btn('Done','close-modal'),true);}
  function checksDialog(){
    const d=doc();if(!d)return;const text=screen(d);
    currentIssues=C.localIssues(text).filter(i=>!dismissed.has(d.id+'|'+i.start+'|'+i.title+'|'+text));
    const changes=C.scientificChanges(d.originalText,C.exportText(d));
    modal('Local checks','<p>'+currentIssues.length+' spacing / grammar suggestions. Review before applying.</p>'+currentIssues.slice(0,50).map((x,i)=>'<div class="review-card"><h3>'+h(x.title)+'</h3><p>'+h(x.detail)+'</p><div class="suggestion-before">'+h(x.before||'(missing space)')+'</div><div class="suggestion-after">'+h(x.replacement||'(remove space)')+'</div><div class="row"><button class="button" data-action="apply-issue" data-index="'+i+'">Apply</button><button class="button" data-action="dismiss-issue" data-index="'+i+'">Dismiss</button></div></div>').join('')+(currentIssues.length?'':'<p>No local rule matches.</p>')+'<details class="scientific-details"><summary>Scientific token changes ('+changes.length+')</summary>'+changes.map(x=>'<div class="review-card"><h3>'+h(x.label)+'</h3><p>Removed / changed</p>'+x.removed.map(v=>'<span class="facts-token removed">'+h(v)+'</span>').join('')+'<p>Added / changed</p>'+x.added.map(v=>'<span class="facts-token added">'+h(v)+'</span>').join('')+'</div>').join('')+'</details><p class="microcopy">Local rules and browser spellcheck only. These checks do not validate scientific claims.</p>',btn('Done','close-modal'),true);
  }
  function updateStatus(){const d=doc();if(!d)return;const cardCount=document.querySelector('.cycle-card.is-active .cycle-card-words');if(cardCount)cardCount.textContent=C.wordCount(C.exportText(d))+'w';if($('document-stats')&&document.activeElement?.id!=='word-target')$('document-stats').innerHTML=stats();renderFiles();updateCursor();}
  function updateCursor(){
    const d=doc(),editor=$('document-editor');if(!d||!editor)return;
    const start=editor.selectionStart||0,end=editor.selectionEnd||0,before=editor.value.slice(0,start),line=before.split('\n').length,column=start-before.lastIndexOf('\n');
    $('cursor-status').textContent='Ln '+line+'  Col '+column+(end>start?'  Sel '+C.wordCount(editor.value.slice(start,end))+'w':'');
  }
  function setDraft(text,force=false){const d=doc();if(!d||!C.citations(text).every((x,i)=>x===continuous(d).locked[i])||C.citations(text).length!==continuous(d).locked.length)return false;if(screen(d)===text)return true;remember(force);if(!C.updateContinuous(d,storage(d,text)))return false;markChanged();return true;}
  function referenceHtml(r){return '<article class="reference-record"><div class="row spread"><span class="pill">PMID '+h(r.pmid)+'</span><span class="muted">'+h(r.year)+'</span></div><h3>'+h(r.title)+'</h3><p class="reference-meta">'+h((r.authors||[]).slice(0,3).join('; '))+'<br>'+h(r.journal)+'</p>'+(doc()?'<button class="button small-button primary" data-action="insert-pmid" data-pmid="'+h(r.pmid)+'">Insert ['+h(r.pmid)+']</button>':'')+(r.abstract?'<details><summary>Abstract</summary><p>'+h(r.abstract)+'</p></details>':'')+'</article>';}
  function renderReferenceResults(){const q=($('reference-search')?.value||'').toLowerCase();const list=state.library.filter(r=>[r.pmid,r.title,...(r.authors||[]),r.year,r.journal,r.abstract].join(' ').toLowerCase().includes(q));$('reference-results').innerHTML=list.length?'<p class="microcopy">'+list.length+' matching records'+(list.length>60?' · first 60 shown':'')+'</p>'+list.slice(0,60).map(referenceHtml).join(''):'<p class="muted">Import NBIB files or choose the folder containing your references. PMIDs are read directly from those records.</p>';}
  function references(){const d=doc(),pos=d?positions.get(d.id):null;referencePosition=d?{docId:d.id,position:pos?.seen?pos.end:screen(d).length}:null;modal('References & exact [PMID] insertion','<div class="row wrap">'+btn(icon('open')+'NBIB folder','nbib-folder','small-button primary')+btn('NBIB files','nbib-files','small-button')+btn('Export cited NBIB','export-nbib','small-button')+'</div><label class="search-field library-search">'+icon('search')+'<input id="reference-search" type="search" placeholder="Search title, author, PMID, or year…" aria-label="Search NBIB references"></label><div id="reference-results"></div>'+(d?'<details class="manual-reference"><summary>Enter an exact bracketed citation yourself</summary><label class="form-field">Reference token<input id="manual-citation" placeholder="Paste the exact [PMID] or an existing EndNote field"></label>'+btn('Insert entered citation','insert-manual','small-button')+'</details>':''),'',true);renderReferenceResults();$('reference-search').focus();}
  function insertReference(token){const d=state.docs.find(x=>x.id===referencePosition?.docId)||doc();if(!d)return;state.activeId=d.id;const position=referencePosition?.docId===d.id?referencePosition.position:screen(d).length;remember(true);const after=C.insertContinuousCitation(d,token,storage(d,screen(d).slice(0,position)).length);if(!C.auditDocument(d).ok)throw new Error('Citation insertion did not pass integrity checks.');const end=C.exportText(d).slice(0,after).replace(/\r\n|\r/g,'\n').length;positions.set(d.id,{start:end,end,seen:true});closeModal();markChanged();render();focusDraft(end,end);toast('Inserted '+token+' exactly.');}
  function focusDraft(start,end=start){const editor=$('document-editor');if(!editor)return;editor.focus();editor.setSelectionRange(start,end);positions.set(doc().id,{start,end,seen:true});updateCursor();}
  function citationAudit(){const d=doc();if(!d)return;const result=C.auditDocument(d),tokens=C.citationSpans(C.exportText(d)),pmids=C.pmidsIn(C.exportText(d)),ids=[...new Set(pmids)],library=new Map(state.library.map(r=>[r.pmid,r]));modal('Citation audit','<div class="audit-summary"><div class="audit-stat"><strong>'+result.original+'</strong><span>original citation groups</span></div><div class="audit-stat"><strong>'+result.added+'</strong><span>manually added groups</span></div><div class="audit-stat"><strong>'+ids.filter(id=>library.has(id)).length+'/'+ids.length+'</strong><span>PMIDs with imported NBIB</span></div></div><p>'+h(result.ok?'All protected reference strings match the approved inventory in the same order.':result.errors.join(' '))+'</p><p class="microcopy">Rewriting can change surrounding wording. Review each citation’s relationship to the claim you intend it to support.</p>'+tokens.map((t,i)=>{const id=C.pmidsIn(t.text)[0],record=id?library.get(id):null;return '<div class="audit-reference"><strong>'+h(t.text)+'</strong><p>'+h(C.exportText(d).slice(Math.max(0,t.start-200),t.start))+'</p>'+(id?'<small>'+(record?h(record.title):'Matching NBIB record not imported')+'</small>':'<small>Protected source bracket group</small>')+'</div>';}).join(''),btn('Done','close-modal'),true);}
  function findDialog(){if(!doc())return;modal('Find & replace in this file','<label class="form-field">Find<input id="find-text"></label><label class="form-field">Replace with<input id="replace-text"></label><label><input id="find-case" type="checkbox"> Match case</label><p id="find-preview">Protected reference strings are excluded from replacements.</p>',btn('Cancel','close-modal')+btn('Replace prose','apply-replace','primary'));$('find-text').focus();}
  function checkpointDialog(){const d=doc();if(!d)return;modal('Version checkpoints','<label class="form-field">Checkpoint name<input id="checkpoint-name" placeholder="Before revising the argument"></label>'+btn('Save checkpoint','save-checkpoint','primary')+'<p class="microcopy">Up to five checkpoints per file, included in workspace backups.</p>'+[...(d.checkpoints||[])].reverse().map(x=>'<div class="checkpoint-row"><div><strong>'+h(x.label)+'</strong><small>'+h(new Date(x.time).toLocaleString())+'</small></div><button class="button small-button" data-action="restore-checkpoint" data-id="'+h(x.id)+'">Restore</button></div>').join(''),btn('Done','close-modal'));}
  function workspaceDialog(){modal('Tools','<div class="modal-menu">'+[['browser-storage','Browser storage','Back up and remove the old browser copy.'],['journal','Journal instructions','Survey official rules by journal name.'],['audit','Citation audit','Exact bracket strings and their surrounding text.'],['checks','Local checks','Spacing, grammar, and scientific-token changes.'],['notes','Notes','Your own writing notes.'],['changes','Show changes','Compare the original with the current draft.'],['backup','Workspace backup','Download drafts, originals, notes, and references.'],['restore-backup','Restore workspace','Open a workspace JSON backup.'],['export-all','Export all TXT','One ZIP with each open section.'],['combine','Combine manuscript','One TXT in left-sidebar order.'],['export-nbib','Export cited NBIB','Original records for cited PMIDs.'],['checkpoints','Checkpoints','Save and restore versions.'],['file-settings','File settings','Rename, reorder, or set a word target.'],['settings','Settings','Text size and import encoding.'],['help','Help','Editor shortcuts and workflow.']].map(([a,t,p])=>'<button class="menu-tile" data-action="'+a+'"><strong>'+t+'</strong><span>'+p+'</span></button>').join('')+'</div>',btn('Done','close-modal'));}
  function settingsDialog(){modal('Settings','<label class="form-field">Text size<select id="font-setting">'+[12,13,14,15,16,18,20,22,24].map(n=>'<option value="'+n+'" '+(state.fontSize===n?'selected':'')+'>'+n+' px</option>').join('')+'</select></label><label class="form-field">Import encoding<select id="encoding-setting">'+[['auto','Auto: UTF-8 / Unicode BOM'],['utf-8','UTF-8'],['big5','Traditional Chinese (Big5)'],['windows-1252','Western (Windows-1252)'],['utf-16le','UTF-16 little endian']].map(([v,l])=>'<option value="'+v+'" '+(state.encoding===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label><p>Writing and references stay in your browser. Optional journal-name research uses the local Codex login and the internet.</p>'+(unreadable!==null?'<p>The previous autosave has been kept for recovery.</p>'+btn('Download recovery copy','recovery')+btn('Browser storage','browser-storage'):''),btn('Cancel','close-modal')+btn('Save settings','save-settings','primary'));}
  function applyAppearance(){
    state.appearance=A.normalize(state.appearance);const s=document.documentElement.style,a=state.appearance;
    s.setProperty('--reading-font',A.fonts[a.font]);s.setProperty('--reading-color',a.color);s.setProperty('--reading-word-space',a.wordSpacing+'px');s.setProperty('--reading-line-height',a.lineHeight);s.setProperty('--reading-size',state.fontSize+'px');
  }
  function syncAppearanceControls(){
    const a=state.appearance;if(!$('appearance-color'))return;
    $('appearance-color').value=a.color;$('appearance-hex').value=a.color;
    $('appearance-word-value').textContent=a.wordSpacing+' px';$('appearance-line-value').textContent=a.lineHeight.toFixed(2);$('appearance-size-value').textContent=state.fontSize+' px';
    document.querySelectorAll('[data-color]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.color===a.color)));
  }
  function appearanceDialog(){
    const a=state.appearance,colors=[['White','#ffffff'],['Warm white','#ffe6b3'],['Green','#b4efbe'],['Cyan','#a8e8ff'],['Lavender','#dacaff']];
    modal('Appearance','<p>Change how your manuscript reads on screen. Your TXT, spaces, and citations stay exactly the same.</p><div class="appearance-grid"><label class="form-field">Reading font<select id="appearance-font">'+[['sans','Arial · clear reading'],['verdana','Verdana · wider letters'],['serif','Georgia · serif'],['mono','Consolas · matrix']].map(([v,l])=>'<option value="'+v+'" '+(a.font===v?'selected':'')+'>'+l+'</option>').join('')+'</select></label><label class="form-field">Text size <output id="appearance-size-value">'+state.fontSize+' px</output><input id="appearance-size" type="range" min="12" max="24" step="1" value="'+state.fontSize+'"></label><label class="form-field">Extra word spacing <output id="appearance-word-value">'+a.wordSpacing+' px</output><input id="appearance-word" type="range" min="0" max="8" step="0.5" value="'+a.wordSpacing+'"></label><label class="form-field">Line spacing <output id="appearance-line-value">'+a.lineHeight.toFixed(2)+'</output><input id="appearance-line" type="range" min="1.2" max="2" step="0.05" value="'+a.lineHeight+'"></label></div><label class="form-field">Manuscript text color</label><div class="color-presets">'+colors.map(([name,color])=>'<button class="button color-preset" data-action="set-text-color" data-color="'+color+'" aria-label="'+name+' text" aria-pressed="'+(a.color===color)+'"><span style="background:'+color+'"></span>'+name+'</button>').join('')+'</div><div class="color-custom"><label class="form-field">Custom color<input id="appearance-color" type="color" value="'+a.color+'"></label><label class="form-field">Hex color<input id="appearance-hex" maxlength="7" spellcheck="false" value="'+a.color+'" placeholder="#ffffff"></label></div><div class="appearance-preview" aria-label="Reading appearance preview">Clear spaces between words make a long paragraph easier to read.\n\nAdjust the word spacing and choose a comfortable text color.</div><p class="microcopy">Applied immediately; included when you save a workspace backup. The background stays pure black.</p>',btn('Reset appearance','reset-appearance')+btn('Done','close-modal','primary'));
  }
  function fileSettings(){const d=doc();if(!d)return;modal('File settings','<label class="form-field">File name<input id="file-name" value="'+h(d.name)+'"></label><label class="form-field">Word target<input id="file-target" type="number" min="0" value="'+d.target+'"></label><div class="row">'+btn('Move up','move-up','small-button')+btn('Move down','move-down','small-button')+'</div>',btn('Cancel','close-modal')+btn('Save','save-file-settings','primary'));}
  function browserStorageDialog(){
    const size=legacyBrowserCopy?Math.ceil(new Blob([legacyBrowserCopy]).size/1024):0;
    modal('Browser storage','<p>Browser autosave is off. Your open workspace is kept in memory. Save TXT or a workspace backup before closing or reloading.</p>'+(size?'<p>An older browser copy still uses about '+size+' KB. Download a backup, then remove that copy to free its storage. Removing it keeps the current editor open.</p>':'<p>This editor has no saved workspace in browser storage.</p>')+(unreadable!==null?'<p>The older copy could not be read. Download its recovery JSON before removing it.</p>'+btn('Download recovery copy','recovery'):''),btn('Done','close-modal')+btn('Save workspace backup','backup','primary')+(size?btn('Remove old browser copy','clear-browser-copy'):''));
  }

  function profileKey(p){return p.retrievedAt+'|'+p.query;}
  function activeProfile(){return state.journalProfiles.find(p=>profileKey(p)===state.activeJournal);}
  function saveProfile(profile){
    const p=J.validateProfile(profile);
    state.journalProfiles=state.journalProfiles.filter(x=>!(x.query.toLowerCase()===p.query.toLowerCase()&&x.requestedArticleType.toLowerCase()===p.requestedArticleType.toLowerCase()));
    state.journalProfiles.push(p);state.journalProfiles=state.journalProfiles.slice(-12);state.activeJournal=profileKey(p);journalArticle=p.articleTypes.includes(p.requestedArticleType)?p.requestedArticleType:p.articleTypes[0]||'';markChanged();
  }
  function journalServiceLabel(){
    const el=$('journal-service');if(!el)return;
    el.innerHTML=journalAvailable===true?'LIVE LOOKUP · uses your local Codex login':journalAvailable===false?'Automatic lookup runs in the <a href="http://127.0.0.1:8766/" target="_blank" rel="noopener noreferrer">local editor</a> (start it with Start Manuscript Studio.cmd or npm start). Imported surveys and checklists work here. '+btn('Retry connection','retry-journal','small-button'):'Checking journal lookup service…';
    if($('journal-survey-button'))$('journal-survey-button').disabled=!!journalJob||journalAvailable===false;
  }
  async function checkJournalService(){
    if(!/^https?:$/.test(location.protocol)){journalAvailable=false;journalServiceLabel();return;}
    try{const response=await fetch('/api/journal/status',{cache:'no-store',signal:AbortSignal.timeout(8000)});const value=response.ok?await response.json():null;journalAvailable=value?.available===true;
      if(value?.recentJob&&!journalJob&&value.recentJob.query&&(!activeProfile()||activeProfile().query!==value.recentJob.query.journalName||activeProfile().retrievedAt<new Date(value.recentJob.created).toISOString())){
        const j=value.recentJob;journalJob={id:j.id,...j.query,message:j.message,started:j.created};state.journalQuery={...j.query};if($('journal-name')){$('journal-name').value=j.query.journalName;$('journal-query-type').value=j.query.articleType;}updateJournalProgress();pollJournal(j.id);
      }
    }catch{journalAvailable=false;}
    journalServiceLabel();
  }
  function journalDialog(){
    const p=activeProfile();
    modal('Journal instructions','<div class="journal-search"><label class="form-field">Journal name<input id="journal-name" maxlength="160" placeholder="e.g. Ophthalmology or PLOS ONE" value="'+h(journalJob?.journalName||state.journalQuery.journalName||p?.query||'')+'"></label><label class="form-field">Article type (optional)<input id="journal-query-type" maxlength="160" placeholder="e.g. Original research" value="'+h(journalJob?.articleType||state.journalQuery.articleType||p?.requestedArticleType||'')+'"></label><button class="button primary" id="journal-survey-button" data-action="survey-journal">Survey</button></div><p class="microcopy" id="journal-service"></p><p class="microcopy">Surveys usually take 1–4 minutes. Only the journal name and article type leave this editor. Manuscript text and NBIB files are never sent to the survey.</p><div id="journal-progress" role="status" aria-live="polite"></div><div class="row wrap journal-saved"><label>Loaded surveys <select id="journal-profile" aria-label="Loaded journal survey"><option value="">Select a survey</option>'+[...state.journalProfiles].reverse().map(x=>'<option value="'+h(profileKey(x))+'" '+(profileKey(x)===state.activeJournal?'selected':'')+'>'+h(x.journalName||x.query)+' · '+h(x.requestedArticleType||'General')+'</option>').join('')+'</select></label>'+btn('Import survey','import-journal','small-button')+(p?btn('Export survey','export-journal','small-button'):'')+'</div><div id="journal-report"></div>',btn('Done','close-modal'),true);
    renderJournalReport();journalServiceLabel();updateJournalProgress();$('journal-name').focus();
    checkJournalService();
  }
  function updateJournalProgress(message){
    if(message!==undefined)journalMessage=message;const el=$('journal-progress');if(el)el.innerHTML=journalJob?'<div class="row wrap"><span>'+h(journalJob.message)+(journalJob.started?' · '+Math.floor((Date.now()-journalJob.started)/1000)+'s':'')+'</span>'+(journalJob.id?btn('Cancel','cancel-journal','small-button'):'')+'</div>':journalMessage?h(journalMessage):'';
    journalServiceLabel();
  }
  function renderJournalReport(){
    const el=$('journal-report'),p=activeProfile();if(!el)return;if(!p){el.innerHTML='<p>Enter a journal name and press Survey to find its official writing instructions.</p>';return;}
    if(!p.articleTypes.includes(journalArticle))journalArticle=p.articleTypes.includes(p.requestedArticleType)?p.requestedArticleType:p.articleTypes[0]||'';
    const link=(url,label)=>'<a href="'+h(url)+'" target="_blank" rel="noopener noreferrer">'+h(label)+'</a>';
    const headings={word_limit:'Word and item limits',citations:'Citations and references',sections:'Required sections',abstract:'Abstract',figures_tables:'Figures and tables',formatting:'Formatting',declarations:'Declarations and ethics',submission:'Submission and reporting'};
    let body='<div class="journal-heading"><h3>'+h(p.journalName||p.query)+'</h3><span class="microcopy">'+h(p.publisher)+' · Retrieved '+h(new Date(p.retrievedAt).toLocaleString())+'</span></div>';
    if(p.coverage==='partial')body+='<p class="survey-partial">PARTIAL SURVEY · Some official instructions could not be read directly. Review the coverage notes and source links.</p>';if(p.status!=='found'&&(p.instructionsUrl||p.officialUrl))body+='<p>'+link(p.instructionsUrl||p.officialUrl,p.instructionsUrl?'Open official author instructions':'Open journal website')+'</p>';if(p.status!=='found')body+='<p>'+h(p.status==='ambiguous'?'Several journals match. Choose the intended journal and survey its full name.':'No verified author instructions could be retrieved. Check the access notes and official links.')+'</p>'+p.candidates.map(x=>'<div class="row wrap">'+link(x.url,x.name)+'<button class="button small-button" data-action="journal-candidate" data-name="'+h(x.name)+'">Survey this journal</button></div>').join('');
    if(p.warnings.length)body+='<ul class="journal-warnings">'+p.warnings.map(x=>'<li>'+h(x)+'</li>').join('')+'</ul>';
    if(p.status==='found'){
      body+='<p>'+link(p.instructionsUrl,'Official author instructions')+'</p><label class="journal-type">Show rules for <select id="journal-article" aria-label="Journal article type">'+p.articleTypes.map(t=>'<option '+(t===journalArticle?'selected':'')+'>'+h(t)+'</option>').join('')+'</select></label>'+btn('Survey this article type','survey-journal-type','small-button')+'<p class="microcopy">Check boxes record your own review. Word counts exclude bracketed citations; apply a limit only to a file containing the stated scope. Missing rules remain unknown.</p>';
      const visible=new Set(J.forArticle(p,journalArticle));
      for(const [category,title] of Object.entries(headings)){
        const rules=p.requirements.map((r,i)=>({r,i})).filter(x=>x.r.category===category&&visible.has(x.r));if(!rules.length)continue;
        body+='<section class="journal-category"><h4>'+title+'</h4>'+rules.map(({r,i})=>{const key=profileKey(p)+'|'+i,goal=J.wordGoal(r);return '<div class="journal-rule"><label class="journal-reviewed"><input type="checkbox" data-journal-check="'+i+'" '+(state.journalChecks[key]?'checked':'')+' aria-label="Reviewed: '+h(r.label)+'"><strong>'+h(r.label)+(r.maximum!==null?' · ≤'+r.maximum+' '+h(r.unit):'')+'</strong></label><div><p>'+h(r.detail)+'</p><div class="row wrap"><span class="microcopy">'+h(r.articleType)+(r.status==='not_found'?' · Unknown':r.status==='unlimited'?' · No stated cap':'')+'</span>'+(r.sourceUrl?link(r.sourceUrl,'Source'):'')+(goal!==null?'<button class="button small-button" data-action="apply-journal-goal" data-index="'+i+'" title="Apply to '+h(doc()?.name)+'">Set file goal: '+goal+'w ('+h(r.scope.replace(/_/g,' '))+')</button>':'')+'</div></div></div>';}).join('')+'</section>';
      }
      body+='<details class="journal-sources"><summary>All official sources ('+p.sources.length+')</summary><ul>'+p.sources.map(s=>'<li>'+link(s.url,s.title)+'</li>').join('')+'</ul></details>';
    }
    el.innerHTML=body;
  }
  async function startJournalSurvey(){
    if(journalJob)return;
    const journalName=$('journal-name').value.trim(),articleType=$('journal-query-type').value.trim();if(!journalName)throw new Error('Enter a journal name.');state.journalQuery={journalName,articleType};journalMessage='';
    journalJob={journalName,articleType,started:Date.now(),message:'Finding official journal instructions…'};updateJournalProgress();
    try{const response=await fetch('/api/journal/survey',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({journalName,articleType})});let value;try{value=await response.json();}catch{throw new Error('Open the local editor with npm start to survey a journal by name.');}if(!response.ok)throw new Error(value.error||'Journal survey could not start.');journalJob={id:value.id,journalName,articleType,started:Date.now(),message:value.message};updateJournalProgress();setTimeout(()=>pollJournal(value.id),1000);}catch(e){journalJob=null;updateJournalProgress(e.message);throw e;}
  }
  async function pollJournal(id){
    if(journalJob?.id!==id)return;
    try{const response=await fetch('/api/journal/survey/'+encodeURIComponent(id),{cache:'no-store'});if(!response.ok)throw new Error('Journal service is unavailable. Try the survey again.');const value=await response.json();if(journalJob?.id!==id)return;if(value.status==='running'){journalJob.message=value.message;updateJournalProgress();setTimeout(()=>pollJournal(id),1500);return;}journalJob=null;if(value.status!=='complete')throw new Error(value.message||'Journal survey failed.');saveProfile(value.profile);if($('journal-report')){journalDialog();updateJournalProgress('Survey ready in memory. Save a workspace backup to keep it.');}else toast('Journal survey ready. Open Journal to review the instructions.');}catch(e){journalJob=null;updateJournalProgress(e.message);toast(e.message,true);}
  }
  function help(){modal('Help','<p>Write directly in the full document. Switch files on the left, or turn on Cycle mode to see every loaded TXT as a small card with visible text and a slight edge overlap. Left/Right selects cards with wraparound. Enter or click a card’s text to edit it, and Expand opens the full-size editor. Esc returns to browsing; Alt+Left/Right also selects cards while editing. Each file keeps its reading position. Use Source to view the original alongside your draft. Set a per-file word goal in the writing toolbar; clear it to remove the goal.</p><p>Refs imports NBIB files or a folder and inserts exact PMID tokens. Use Appearance on the left for fonts, word/line spacing, and text color. Protected brackets cannot be changed by normal typing, pasting, or Find / replace.</p><p>Journal surveys official author instructions by journal name in the local editor (npm start), using your Codex login and live web research. Surveys and checklists stay in memory until exported. Offline copies can review imported surveys. Rules are source-linked, separated by article type, and must be reviewed.</p><p>Tools contains local checks, notes, changes, citation auditing, checkpoints, TXT / ZIP / NBIB exports, and portable workspace backups. Browser autosave is off. Save a workspace backup before closing or reloading. Original disk files are never overwritten. Manuscript analysis remains removed.</p><p><kbd>Ctrl / ⌘ S</kbd> Save TXT · <kbd>Ctrl / ⌘ O</kbd> Open · <kbd>Ctrl / ⌘ Shift F</kbd> Find / replace</p>',btn('Done','close-modal'));}

  document.addEventListener('click',async event=>{const el=event.target.closest('[data-action]');if(!el||el.disabled)return;event.preventDefault();const action=el.dataset.action,d=doc();try{switch(action){
    case 'home':render();break;
    case 'open':$('txt-input').click();break;
    case 'toggle-cycle':captureEditorView();state.cycleMode=!state.cycleMode;render();markChanged();if(state.cycleMode){$('cycle-stage').focus({preventScroll:true});toast('Cards: Left / Right selects a file. Enter or click its text to edit. Expand opens the full-size editor.');}else $('cycle-toggle').focus({preventScroll:true});break;
    case 'cycle-previous':flipDocument(-1);break;
    case 'cycle-next':flipDocument(1);break;
    case 'edit-cycle-card':editCycleCard(el.dataset.id);break;
    case 'expand-cycle-card':editCycleCard(el.dataset.id,true);break;
    case 'new':newFile();break;
    case 'create-file':{const created=C.parseDocument($('new-text').value,$('new-name').value.trim()||'Untitled.txt');created.lastExportText=null;addDocument(created);markChanged();closeModal();updateMemoryStatus();render();$('document-editor').focus();break;}
    case 'close-modal':closeModal();break;
    case 'save':saveTxt();break;
    case 'select-file':selectDocument(el.dataset.id);break;
    case 'close-file':{const closing=state.docs.find(x=>x.id===el.dataset.id);modal('Close '+closing.name+'?','<p>This removes the file, its notes, and saved drafts from this browser workspace. Download a backup if you want to keep them.'+(dirty(closing)?' This draft has changes since its last export.':'')+'</p>',btn('Cancel','close-modal')+btn('Back up workspace','backup')+'<button class="button primary" data-action="confirm-close" data-id="'+h(closing.id)+'">Close file</button>');break;}
    case 'confirm-close':state.docs=state.docs.filter(x=>x.id!==el.dataset.id);if(!doc())state.activeId=state.docs[0]?.id;closeModal();markChanged();render();break;
    case 'references':case 'library':references();break;
    case 'journal':journalDialog();break;
    case 'survey-journal':await startJournalSurvey();break;
    case 'survey-journal-type':$('journal-query-type').value=journalArticle;await startJournalSurvey();break;
    case 'cancel-journal':{const id=journalJob?.id;if(id){journalJob=null;await fetch('/api/journal/survey/'+encodeURIComponent(id),{method:'DELETE'});updateJournalProgress('Survey cancelled.');}break;}
    case 'journal-candidate':$('journal-name').value=el.dataset.name;await startJournalSurvey();break;
    case 'import-journal':$('journal-input').click();break;
    case 'export-journal':if(activeProfile())download(C.safeName((activeProfile().journalName||'Journal')+' instructions').replace(/\.txt$/i,'')+'.journal.json',JSON.stringify(activeProfile(),null,2),'application/json');break;
    case 'apply-journal-goal':{const rule=activeProfile()?.requirements[Number(el.dataset.index)],goal=J.wordGoal(rule);if(goal===null||!d)throw new Error('This rule has no numeric word limit.');d.target=goal;markChanged();updateStatus();toast(d.name+' goal set to '+goal+' words. Check that this file matches the '+rule.scope.replace(/_/g,' ')+' scope.');break;}
    case 'nbib-files':$('nbib-input').click();break;
    case 'nbib-folder':$('nbib-folder').click();break;
    case 'insert-pmid':if(!state.library.some(r=>r.pmid===el.dataset.pmid))throw new Error('This PMID is absent from the imported library.');insertReference('['+el.dataset.pmid+']');break;
    case 'insert-manual':insertReference($('manual-citation').value.trim());break;
    case 'audit':citationAudit();break;
    case 'undo':undo();break;
    case 'redo':undo(true);break;
    case 'font-up':state.fontSize=Math.min(24,state.fontSize+1);document.documentElement.style.setProperty('--reading-size',state.fontSize+'px');markChanged();break;
    case 'font-down':state.fontSize=Math.max(12,state.fontSize-1);document.documentElement.style.setProperty('--reading-size',state.fontSize+'px');markChanged();break;
    case 'toggle-source':if(state.cycleMode){modal('Original — '+d.name,'<label class="form-field">Original source text<textarea class="cycle-source-preview" readonly>'+h(d.originalText)+'</textarea></label>',btn('Done','close-modal'),true);break;}captureEditorView();state.sourceVisible=!state.sourceVisible;render();markChanged();break;
    case 'notes':notesDialog();break;
    case 'changes':changesDialog();break;
    case 'checks':checksDialog();break;
    case 'apply-issue':{const issue=currentIssues[Number(el.dataset.index)],text=screen(d);if(!issue||text.slice(issue.start,issue.end)!==issue.before)break;const changed=text.slice(0,issue.start)+issue.replacement+text.slice(issue.end);if(!setDraft(changed,true))throw new Error('This suggestion would alter a citation.');closeModal();$('document-editor').value=changed;focusDraft(issue.start,issue.start+issue.replacement.length);updateStatus();break;}
    case 'dismiss-issue':{const issue=currentIssues[Number(el.dataset.index)];dismissed.add(d.id+'|'+issue.start+'|'+issue.title+'|'+screen(d));checksDialog();break;}
    case 'workspace':workspaceDialog();break;
    case 'backup':backup();break;
    case 'restore-backup':$('backup-input').click();break;
    case 'confirm-backup':if(pendingBackup){C.validateWorkspace(pendingBackup);state={...state,...pendingBackup};state.docs.forEach(C.enableContinuous);state.activeId=state.docs.some(x=>x.id===state.activeId)?state.activeId:state.docs[0]?.id;normalizePreferences(pendingBackup);history.clear();positions.clear();unreadable=null;pendingBackup=null;closeModal();backupRevision=sessionRevision;updateMemoryStatus();render();toast('Workspace restored in memory, including full drafts and notes.');}break;
    case 'export-all':exportAll();break;
    case 'export-nbib':exportNbib();break;
    case 'combine':if(state.docs.length&&audit(state.docs))download('Combined-manuscript.txt',state.docs.map(x=>C.exportText(x).trimEnd()).join('\n\n')+'\n');break;
    case 'find':findDialog();break;
    case 'apply-replace':{const find=$('find-text').value,replacement=$('replace-text').value;if(!find)throw new Error('Enter text to find.');const result=C.replaceProse(screen(d),find,replacement,$('find-case').checked);if(!C.updateContinuous({...d,continuous:clone(continuous(d))},storage(d,result.text)))throw new Error('A replacement cannot introduce or change protected references.');checkpoint('Before Find / replace');setDraft(result.text,true);closeModal();render();toast(result.count+' prose matches replaced. Citations were excluded.');break;}
    case 'checkpoints':checkpointDialog();break;
    case 'save-checkpoint':checkpoint($('checkpoint-name').value.trim()||new Date().toLocaleString());checkpointDialog();toast('Checkpoint saved.');break;
    case 'restore-checkpoint':{const cp=d.checkpoints.find(x=>x.id===el.dataset.id);if(!cp)break;remember(true);restore(d,cp.snapshot);closeModal();markChanged();render();toast('Checkpoint restored. Undo is available.');break;}
    case 'settings':settingsDialog();break;
    case 'appearance':appearanceDialog();break;
    case 'set-text-color':state.appearance.color=el.dataset.color;applyAppearance();syncAppearanceControls();markChanged();break;
    case 'reset-appearance':state.appearance=A.normalize();state.fontSize=16;applyAppearance();markChanged();appearanceDialog();break;
    case 'save-settings':state.fontSize=Number($('font-setting').value);state.encoding=$('encoding-setting').value;closeModal();markChanged();render();break;
    case 'file-settings':fileSettings();break;
    case 'save-file-settings':{const name=C.safeName($('file-name').value.trim()||'Untitled.txt');if(state.docs.some(x=>x.id!==d.id&&x.name.toLowerCase()===name.toLowerCase()))throw new Error('This file name is already open.');d.name=name;d.target=Math.min(1000000,Math.max(0,Number($('file-target').value)||0));closeModal();markChanged();render();break;}
    case 'move-up':case 'move-down':{const i=state.docs.indexOf(d),j=i+(action==='move-up'?-1:1);if(j>=0&&j<state.docs.length){[state.docs[i],state.docs[j]]=[state.docs[j],state.docs[i]];renderFiles();markChanged();}break;}
    case 'recovery':if(unreadable!==null)download('Workspace-recovery.json',unreadable,'application/json');break;
    case 'browser-storage':browserStorageDialog();break;
    case 'retry-journal':journalAvailable=null;await checkJournalService();break;
    case 'clear-browser-copy':localStorage.removeItem(KEY);legacyBrowserCopy=null;unreadable=null;closeModal();updateMemoryStatus();toast('Old browser copy removed. Your open workspace stays in memory.');break;
    case 'help':help();break;
  }}catch(e){error(e.message);}});

  document.addEventListener('input',event=>{const el=event.target,d=doc();if(el.id==='journal-name')state.journalQuery.journalName=el.value;if(el.id==='journal-query-type')state.journalQuery.articleType=el.value;if(el.id==='document-editor'&&d){const position=el.selectionStart,scroll=el.scrollTop;if(!setDraft(el.value)){el.value=screen(d);el.setSelectionRange(Math.max(0,position-1),Math.max(0,position-1));el.scrollTop=scroll;$('editor-alert').textContent='Citation text is protected. Your last valid draft was kept. Add references through Refs.';$('editor-alert').classList.add('visible');}else{$('editor-alert').classList.remove('visible');positions.set(d.id,{start:el.selectionStart,end:el.selectionEnd,seen:true});clearTimeout(checkTimer);checkTimer=setTimeout(updateStatus,250);}}else if(el.id==='file-notes'&&d){continuous(d).note=el.value;markChanged();}else if(el.id==='reference-search')renderReferenceResults();else if(['find-text','replace-text','find-case'].includes(el.id)&&d){const result=C.replaceProse(screen(d),$('find-text').value,$('replace-text').value,$('find-case').checked);$('find-preview').textContent=result.count+' prose matches; all bracketed references are excluded.';}});
  for(const name of ['pointerup','keyup','select'])document.addEventListener(name,event=>{if(event.target.id==='document-editor'&&doc()){positions.set(doc().id,{start:event.target.selectionStart,end:event.target.selectionEnd,seen:true});updateCursor();}});
  document.addEventListener('input',event=>{if(event.target.id==='word-target'&&doc()){doc().target=Math.floor(Math.min(1000000,Math.max(0,Number(event.target.value)||0)));markChanged();$('goal-status').textContent=goalStatus();}});
  function appearanceInput(el){
    const id=el.id,a=state.appearance;
    if(id==='appearance-font')a.font=el.value;
    else if(id==='appearance-size')state.fontSize=Number(el.value);
    else if(id==='appearance-word')a.wordSpacing=Number(el.value);
    else if(id==='appearance-line')a.lineHeight=Number(el.value);
    else if(['appearance-color','appearance-hex'].includes(id)){if(!/^#[0-9a-f]{6}$/i.test(el.value))return;a.color=el.value;}
    else return;
    applyAppearance();syncAppearanceControls();markChanged();
  }
  for(const name of ['input','change'])document.addEventListener(name,event=>appearanceInput(event.target));
  document.addEventListener('change',event=>{const el=event.target;if(el.id==='word-target'&&doc())el.value=doc().target||'';if(el.id==='journal-profile'){state.activeJournal=el.value;journalArticle='';markChanged();journalDialog();}if(el.id==='journal-article'){journalArticle=el.value;renderJournalReport();}if(el.matches('[data-journal-check]')&&activeProfile()){state.journalChecks[profileKey(activeProfile())+'|'+el.dataset.journalCheck]=el.checked;markChanged();}});
  $('journal-input').addEventListener('change',async event=>{try{const file=event.target.files[0];if(!file)return;if(file.size>250000)throw new Error('Journal profile exceeds 250 KB.');saveProfile(JSON.parse(await file.text()));journalDialog();toast('Journal survey imported.');}catch(e){error(e.message);}finally{event.target.value='';}});
  document.addEventListener('keydown',event=>{if(event.key==='Enter'&&['journal-name','journal-query-type'].includes(event.target.id)){event.preventDefault();if(!$('journal-survey-button').disabled)startJournalSurvey().catch(e=>error(e.message));}});
  $('txt-input').addEventListener('change',async event=>{await openTxt(event.target.files);event.target.value='';});
  $('nbib-input').addEventListener('change',async event=>{await openNbib(event.target.files);event.target.value='';});
  $('nbib-folder').addEventListener('change',async event=>{await openNbib(event.target.files);event.target.value='';});
  $('backup-input').addEventListener('change',async event=>{if(event.target.files[0])await openBackup(event.target.files[0]);event.target.value='';});
  let dragDepth=0;document.addEventListener('dragenter',event=>{if([...(event.dataTransfer?.types||[])].includes('Files')){event.preventDefault();dragDepth++;$('drop-overlay').hidden=false;}});document.addEventListener('dragover',event=>{if([...(event.dataTransfer?.types||[])].includes('Files'))event.preventDefault();});document.addEventListener('dragleave',()=>{dragDepth=Math.max(0,dragDepth-1);if(!dragDepth)$('drop-overlay').hidden=true;});
  document.addEventListener('drop',async event=>{if(!event.dataTransfer?.files.length)return;event.preventDefault();dragDepth=0;$('drop-overlay').hidden=true;const files=[...event.dataTransfer.files];await openTxt(files);if(files.some(f=>/\.nbib$/i.test(f.name)))await openNbib(files);const json=files.find(f=>/\.json$/i.test(f.name));if(json)await openBackup(json);});
  document.addEventListener('keydown',event=>{if($('modal').open)return;const command=event.ctrlKey||event.metaKey;if(command&&event.key.toLowerCase()==='s'){event.preventDefault();if(event.shiftKey)backup();else saveTxt();}if(command&&event.key.toLowerCase()==='o'){event.preventDefault();$('txt-input').click();}if(command&&event.shiftKey&&event.key.toLowerCase()==='f'){event.preventDefault();findDialog();}});
  document.addEventListener('keydown',event=>{
    if(!state.cycleMode||$('modal').open||event.isComposing||event.ctrlKey||event.metaKey||event.shiftKey)return;
    const target=event.target,editor=target?.id==='document-editor'||target?.id==='original-editor';
    if(event.key==='Escape'&&editor&&!event.altKey){event.preventDefault();captureEditorView();$('cycle-stage')?.focus({preventScroll:true});return;}
    if(event.key==='Enter'&&target?.id==='cycle-stage'&&!event.altKey){event.preventDefault();editCycleCard(state.activeId);return;}
    if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
    const field=target?.closest?.('input,textarea,select,[contenteditable],[role="textbox"],[role="slider"]');
    if(field&&!(editor&&event.altKey))return;
    event.preventDefault();flipDocument(event.key==='ArrowLeft'?-1:1);
  });
  document.addEventListener('scroll',event=>{const el=event.target;if(el?.classList?.contains('cycle-card-preview-button'))positions.set(el.dataset.id,{...positions.get(el.dataset.id),scrollTop:el.scrollTop});},true);
  new ResizeObserver(()=>{const stage=$('cycle-stage');if(!state.cycleMode||!stage||Number(stage.dataset.columns)===cardColumns())return;const editing=document.activeElement?.id==='document-editor';captureEditorView();render();if(editing){$('document-editor').focus({preventScroll:true});restoreEditorView();}}).observe($('workspace-main'));
  window.addEventListener('beforeunload',event=>{if(sessionRevision!==backupRevision){event.preventDefault();event.returnValue='';}});
  let saved=null;try{saved=localStorage.getItem(KEY);legacyBrowserCopy=saved;if(saved){const loaded=C.validateWorkspace(JSON.parse(saved));state={...state,...loaded};state.docs.forEach(C.enableContinuous);state.activeId=state.docs.some(x=>x.id===state.activeId)?state.activeId:state.docs[0]?.id;normalizePreferences(loaded);}}catch(e){unreadable=saved;toast('A previous browser copy could not be opened. Use Tools → Browser storage to download its recovery copy.',true);}
  render();updateMemoryStatus();
})();
