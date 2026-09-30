import http from 'node:http';
import {scan} from './scanner.mjs';
const port=7148;
const allowed=new Set(['https://lastlight-command.acostahf4.chatgpt.site','http://127.0.0.1:5173','http://localhost:5173']);
let snapshot={agents:[],warnings:[],scannedAt:0,version:1},running=false;
async function refresh(){if(running)return;running=true;try{snapshot=await scan();}catch{snapshot={...snapshot,warnings:['Agent activity could not be read.'],scannedAt:Date.now()};}finally{running=false;}}
await refresh();setInterval(refresh,3000).unref();
const server=http.createServer((req,res)=>{const origin=req.headers.origin;if(req.headers.host!==`127.0.0.1:${port}`&&req.headers.host!==`localhost:${port}`){res.writeHead(403);return res.end();}if(origin&&!allowed.has(origin)){res.writeHead(403);return res.end();}const headers={'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};if(origin)headers['Access-Control-Allow-Origin']=origin;headers['Access-Control-Allow-Methods']='GET, OPTIONS';headers['Access-Control-Allow-Headers']='Content-Type';headers['Access-Control-Allow-Private-Network']='true';if(req.method==='OPTIONS'){res.writeHead(204,headers);return res.end();}if(req.method!=='GET'){res.writeHead(405,headers);return res.end(JSON.stringify({error:'Read-only companion.'}));}if(req.url==='/health'){res.writeHead(200,headers);return res.end(JSON.stringify({ok:true,version:1}));}if(req.url==='/api/agents'){res.writeHead(200,headers);return res.end(JSON.stringify(snapshot));}res.writeHead(404,headers);res.end(JSON.stringify({error:'Not found.'}));});
server.listen(port,'127.0.0.1',()=>console.log(`Lastlight companion: http://127.0.0.1:${port}\nDetecting local Codex and Claude Code sessions. Leave this running while using Lastlight.`));
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?'A companion is already using port 7148.':e.message);process.exitCode=1;});
