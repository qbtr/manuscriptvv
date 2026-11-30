import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

// Optional static file server. The editor has no model or analysis endpoints.
export function createStudioServer(){
  return http.createServer(async(req,res)=>{
    const pathname=new URL(req.url,'http://localhost').pathname;
    if(!['GET','HEAD'].includes(req.method)||!['/','/index.html','/favicon.ico'].includes(pathname)){
      res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('Not found.');return;
    }
    if(pathname==='/favicon.ico'){res.writeHead(204);res.end();return;}
    try{
      const page=await readFile(new URL('./dist/index.html',import.meta.url));
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
      res.end(req.method==='HEAD'?undefined:page);
    }catch{res.writeHead(500);res.end('Build the editor with npm run build.');}
  });
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const url='http://127.0.0.1:8766';
  const open=()=>{if(process.argv.includes('--open')&&process.platform==='win32')spawn('cmd.exe',['/c','start','',url],{windowsHide:true,stdio:'ignore'});};
  const server=createStudioServer();
  server.on('error',error=>{if(error.code==='EADDRINUSE'){console.log('Editor already running: '+url);open();}else{console.error(error.message);process.exitCode=1;}});
  server.listen(8766,'127.0.0.1',()=>{console.log('manuscriptvv: '+url);open();});
}
