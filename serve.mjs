import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {analyzeMeaning} from './meaning.mjs';
import {spawn} from 'node:child_process';
const origin='http://127.0.0.1:8766';
let busy=false;
const reply=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
const server=http.createServer(async(req,res)=>{
  try {
    if(req.headers.host!=='127.0.0.1:8766'&&req.headers.host!=='localhost:8766'){reply(res,403,{error:'Unrecognized local host.'});return;}
    if(req.url==='/api/status'){reply(res,200,{meaning:true,provider:'Codex',sendsTextOnlyOnRequest:true});return;}
    if(req.url==='/api/meaning'&&req.method==='POST'){
      if(![origin,'http://localhost:8766'].includes(req.headers.origin)||!String(req.headers['content-type']).includes('application/json')){reply(res,403,{error:'Open the local editor to analyze meaning.'});return;}
      if(busy){reply(res,429,{error:'One passage is already being analyzed. Keep writing while it finishes.'});return;}
      let body='';for await(const chunk of req){body+=chunk;if(body.length>120000){reply(res,413,{error:'Select a smaller passage.'});return;}}
      const {source}=JSON.parse(body); if(typeof source!=='string'||!source.trim()||source.length>18000){reply(res,400,{error:'Select a passage of up to 18,000 characters.'});return;}
      busy=true;const controller=new AbortController();res.on('close',()=>{if(!res.writableEnded)controller.abort();});
      try{reply(res,200,{result:await analyzeMeaning(source,{signal:controller.signal})});}catch(error){if(!res.destroyed)reply(res,422,{error:error.message});}finally{busy=false;}return;
    }
    if(req.url==='/favicon.ico'){res.writeHead(204);res.end();return;}
    if(req.url!=='/'&&req.url!=='/index.html'){reply(res,404,{error:'Not found.'});return;}
    const page=await readFile(new URL('./dist/index.html',import.meta.url));res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(page);
  }catch(error){reply(res,500,{error:error.message});}
});
server.listen(8766,'127.0.0.1',()=>{console.log('Manuscript Studio: '+origin);console.log('Meaning analysis uses your Codex login only when Analyze meaning is clicked.');if(process.argv.includes('--open'))spawn('cmd.exe',['/c','start','',origin],{windowsHide:true,stdio:'ignore'});});
