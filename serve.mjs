import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {surveyJournal,validateQuery} from './journal-survey.mjs';

// Manuscripts stay in the browser. The only research endpoint accepts public journal names.
export function createStudioServer({surveyor=surveyJournal}={}){
  const jobs=new Map();
  const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));};
  const server=http.createServer(async(req,res)=>{
    try{
    const pathname=new URL(req.url,'http://localhost').pathname;
    const expectedPort=String(server.address()?.port);
    let host;try{host=new URL('http://'+req.headers.host);}catch{json(res,403,{error:'Local access only.'});return;}
    if(!['127.0.0.1','localhost','[::1]'].includes(host.hostname)||host.port!==expectedPort){json(res,403,{error:'Local access only.'});return;}
    if(pathname.startsWith('/api/journal/')){
      if(req.headers.origin&&req.headers.origin!==host.origin){json(res,403,{error:'Open the local editor to survey journals.'});return;}
      if(pathname==='/api/journal/status'&&req.method==='GET'){const latest=[...jobs.entries()].filter(([,j])=>Date.now()-j.created<1800000&&j.status!=='failed').at(-1);const recentJob=latest?{id:latest[0],status:latest[1].status,query:latest[1].query,message:latest[1].message,created:latest[1].created}:null;json(res,200,{available:true,mode:'local-codex',sends:['journalName','articleType'],recentJob});return;}
      if(pathname==='/api/journal/survey'&&req.method==='POST'){
        if(!(req.headers['content-type']||'').startsWith('application/json')){json(res,415,{error:'Use application/json.'});return;}
        const chunks=[];let bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>2048){json(res,413,{error:'Journal lookup accepts names only, up to 2 KB.'});return;}chunks.push(chunk);}const body=Buffer.concat(chunks).toString('utf8');
        let query;try{query=validateQuery(JSON.parse(body));}catch(e){json(res,400,{error:e.message});return;}
        for(const [id,job] of jobs)if(Date.now()-job.created>1800000)jobs.delete(id);
        if([...jobs.values()].some(j=>j.status==='running')){json(res,409,{error:'A journal survey is already running. Wait for it to finish.'});return;}
        if([...jobs.values()].filter(j=>Date.now()-j.created<60000).length>=6){json(res,429,{error:'Please wait a minute before surveying again.'});return;}
        while(jobs.size>=10)jobs.delete(jobs.keys().next().value);
        const id=randomUUID(),controller=new AbortController(),job={query,status:'running',message:'Finding official journal instructions…',created:Date.now(),controller};jobs.set(id,job);
        json(res,202,{id,status:job.status,message:job.message});
        Promise.resolve().then(()=>surveyor(query,{signal:controller.signal,onProgress:message=>job.message=message})).then(profile=>{if(controller.signal.aborted)return;job.profile=globalThis.MSTJournal.validateProfile(profile);job.status='complete';job.message='Survey complete.';}).catch(e=>{job.status='failed';job.message=e.message||'Journal survey failed.';});return;
      }
      const match=pathname.match(/^\/api\/journal\/survey\/([a-f0-9-]{36})$/),job=match&&jobs.get(match[1]);
      if(job&&req.method==='GET'){json(res,200,{id:match[1],status:job.status,message:job.message,...(job.profile?{profile:job.profile}:{})});return;}
      if(job&&req.method==='DELETE'){job.controller.abort();job.status='failed';job.message='Journal survey cancelled.';json(res,200,{status:'cancelled'});return;}
      json(res,404,{error:'Journal survey not found.'});return;
    }
    if(!['GET','HEAD'].includes(req.method)||!['/','/index.html','/favicon.ico'].includes(pathname)){
      res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('Not found.');return;
    }
    if(pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}
    try{
      const page=await readFile(new URL('./dist/index.html',import.meta.url));
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
      res.end(req.method==='HEAD'?undefined:page);
    }catch{res.writeHead(500);res.end('Build the editor with npm run build.');}
    }catch{if(!res.headersSent)json(res,500,{error:'The local request did not finish. Try again.'});else res.end();}
  });
  server.on('close',()=>{for(const job of jobs.values())job.controller.abort();});
  return server;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const url='http://127.0.0.1:8766';
  const open=()=>{if(process.argv.includes('--open')&&process.platform==='win32')spawn('cmd.exe',['/c','start','',url],{windowsHide:true,stdio:'ignore'});};
  const server=createStudioServer();
  server.on('error',error=>{if(error.code==='EADDRINUSE'){console.log('Editor already running: '+url);open();}else{console.error(error.message);process.exitCode=1;}});
  server.listen(8766,'127.0.0.1',()=>{console.log('manuscriptvv: '+url);open();});
}
