(function(root){
  'use strict';
  const categories=['word_limit','citations','sections','abstract','figures_tables','formatting','declarations','submission'];
  const scopes=['main_text','abstract','total','references','figures','tables','title','keywords','other'];
  function publicUrl(value){
    if(typeof value!=='string'||value.length>2000)return false;
    try{const u=new URL(value),host=u.hostname.toLowerCase();return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password&&!u.port&&host.includes('.')&&!/^[\d.]+$/.test(host)&&!host.includes(':')&&!/(^|\.)(localhost|local|internal|test|invalid|example|onion)$/.test(host);}catch{return false;}
  }
  function text(value,max=2000){if(typeof value!=='string'||value.length>max)throw new Error('Invalid journal profile text.');return value;}
  function sourceKey(value){const u=new URL(value);u.hash='';for(const key of [...u.searchParams.keys()])if(key.startsWith('utm_'))u.searchParams.delete(key);return u.href.replace(/\/$/,'');}
  function validateProfile(value){
    if(!value||value.format!=='manuscriptvv-journal-profile'||value.version!==1||!['found','ambiguous','not_found'].includes(value.status))throw new Error('Unsupported journal profile.');
    const sources=value.sources;
    if(!Array.isArray(sources)||sources.length>30||sources.some(s=>!s||!publicUrl(s.url)||typeof s.title!=='string'||s.title.length>300))throw new Error('Invalid journal source links.');
    const urls=new Set(sources.map(s=>sourceKey(s.url)));
    if(!Array.isArray(value.requirements)||value.requirements.length>80)throw new Error('Invalid journal requirements.');
    if(!Array.isArray(value.articleTypes)||value.articleTypes.length>30||value.articleTypes.some(x=>typeof x!=='string'||!x.trim()||x.length>160)||new Set(value.articleTypes).size!==value.articleTypes.length||(value.status==='found'&&!value.articleTypes.length))throw new Error('Invalid journal article types.');
    const requirements=value.requirements.map(r=>{
      if(!r||!categories.includes(r.category)||!scopes.includes(r.scope)||!['stated','unlimited','not_found'].includes(r.status)||!['words','characters','references','items','none'].includes(r.unit))throw new Error('Invalid journal requirement.');
      if(r.maximum!==null&&(!Number.isInteger(r.maximum)||r.maximum<0||r.maximum>1000000||r.status!=='stated'||r.unit==='none'))throw new Error('Invalid journal limit.');
      if(r.status==='not_found'&&r.maximum!==null)throw new Error('An unknown rule cannot have a numeric limit.');
      if((r.sourceUrl!==null||r.status!=='not_found')&&(!publicUrl(r.sourceUrl)||!urls.has(sourceKey(r.sourceUrl))))throw new Error('A journal requirement is missing its source.');
      if(r.articleType!=='All article types'&&!value.articleTypes.includes(r.articleType))throw new Error('A requirement has an unknown article type.');
      return {articleType:text(r.articleType,160),category:r.category,scope:r.scope,label:text(r.label,180),detail:text(r.detail,1800),status:r.status,maximum:r.maximum,unit:r.unit,sourceUrl:r.sourceUrl};
    });
    if(!Array.isArray(value.articleTypes)||value.articleTypes.length>30||!Array.isArray(value.warnings)||value.warnings.length>30||!Array.isArray(value.candidates)||value.candidates.length>8)throw new Error('Invalid journal profile lists.');
    if(value.status!=='found'&&requirements.some(r=>r.status!=='not_found'))throw new Error('Resolve the journal identity before using its rules.');
    if(value.status==='found'&&(!publicUrl(value.officialUrl)||!publicUrl(value.instructionsUrl)||!urls.has(sourceKey(value.instructionsUrl))||!sources.length))throw new Error('Official author instructions were not found.');
    if(typeof value.retrievedAt!=='string'||!Number.isFinite(Date.parse(value.retrievedAt)))throw new Error('Missing journal retrieval date.');
    return {format:value.format,version:1,status:value.status,coverage:value.status!=='found'?'unavailable':['full','partial','unavailable'].includes(value.coverage)?value.coverage:'unspecified',query:text(value.query,160),requestedArticleType:text(value.requestedArticleType,160),journalName:text(value.journalName,200),publisher:text(value.publisher,200),officialUrl:value.officialUrl===null?null:(publicUrl(value.officialUrl)?value.officialUrl:null),instructionsUrl:value.instructionsUrl===null?null:(publicUrl(value.instructionsUrl)?value.instructionsUrl:null),articleTypes:value.articleTypes.map(x=>text(x,160)),requirements,sources:sources.map(s=>({title:s.title,url:s.url})),warnings:value.warnings.map(x=>text(x,1800)),candidates:value.candidates.map(x=>{if(!x||!publicUrl(x.url))throw new Error('Invalid journal candidate.');return {name:text(x.name,200),url:x.url};}),retrievedAt:value.retrievedAt};
  }
  function forArticle(profile,type){return profile.requirements.filter(r=>r.articleType==='All article types'||r.articleType===type);}
  function wordGoal(rule){return rule?.status==='stated'&&rule.unit==='words'&&['main_text','abstract','total','title'].includes(rule.scope)&&Number.isInteger(rule.maximum)?rule.maximum:null;}
  root.MSTJournal=Object.freeze({publicUrl,sourceKey,validateProfile,forArticle,wordGoal});
})(globalThis);
