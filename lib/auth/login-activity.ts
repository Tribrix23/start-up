import 'server-only';
import {randomUUID} from 'node:crypto';
import {database} from '../db.ts';
import {tokenHash} from './sessions.ts';
export async function recordLogin(request:Request,token:string){
 const ua=(request.headers.get('user-agent')??'').slice(0,500);
 const os=/Windows/i.test(ua)?'Windows':/Android/i.test(ua)?'Android':/iPhone|iPad/i.test(ua)?'iOS':/Mac OS/i.test(ua)?'macOS':/Linux/i.test(ua)?'Linux':'Unknown';
 const browser=/Edg\//.test(ua)?'Edge':/Chrome\//.test(ua)?'Chrome':/Firefox\//.test(ua)?'Firefox':/Safari\//.test(ua)?'Safari':'Unknown';
 const model=(request.headers.get('sec-ch-ua-model')??'').replaceAll('"','').slice(0,120)||(/iPhone/.test(ua)?'iPhone':/iPad/.test(ua)?'iPad':'Model unavailable');
 const location=process.env.VERCEL==='1'?[request.headers.get('x-vercel-ip-city'),request.headers.get('x-vercel-ip-country')].filter(Boolean).join(', ').slice(0,150):'Unavailable';
 const metadata=JSON.stringify({os,browser,deviceModel:model,location,userAgent:ua});
 await database().query('WITH updated AS (UPDATE pollybase_sessions SET metadata=$2 WHERE token_hash=$1 RETURNING user_id) INSERT INTO pollybase_login_events(id,user_id,metadata) SELECT $3,user_id,$2 FROM updated',[tokenHash(token),metadata,randomUUID()]);
}
