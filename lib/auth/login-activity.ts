import 'server-only';
import {randomUUID} from 'node:crypto';
import {database} from '../db.ts';
import {tokenHash} from './sessions.ts';
export async function recordLogin(request:Request,token:string,deviceHash?:string){
 const ua=(request.headers.get('user-agent')??'').slice(0,500);
 const os=/Windows/i.test(ua)?'Windows':/Android/i.test(ua)?'Android':/iPhone|iPad/i.test(ua)?'iOS':/Mac OS/i.test(ua)?'macOS':/Linux/i.test(ua)?'Linux':'Unknown';
 const browser=/Edg\//.test(ua)?'Edge':/Chrome\//.test(ua)?'Chrome':/Firefox\//.test(ua)?'Firefox':/Safari\//.test(ua)?'Safari':'Unknown';
 const model=(request.headers.get('sec-ch-ua-model')??'').replaceAll('"','').slice(0,120)||(/iPhone/.test(ua)?'iPhone':/iPad/.test(ua)?'iPad':'Model unavailable');
 const location=process.env.VERCEL==='1'?[request.headers.get('x-vercel-ip-city'),request.headers.get('x-vercel-ip-country')].filter(Boolean).join(', ').slice(0,150):'Unavailable';
 const metadata=JSON.stringify({os,browser,deviceModel:model,location,userAgent:ua});
 const result=await database().query(`WITH updated AS (
   UPDATE pollybase_sessions SET metadata=$2 WHERE token_hash=$1 RETURNING user_id
 ), logged AS (
   INSERT INTO pollybase_login_events(id,user_id,metadata,device_hash)
   SELECT $3,user_id,$2,$4 FROM updated RETURNING user_id,created_at
 ) SELECT u.email,logged.created_at AS time,NOT EXISTS(
   SELECT FROM pollybase_login_events prior WHERE prior.user_id=logged.user_id
   AND prior.device_hash=$4 AND prior.created_at>now()-interval '90 days'
 ) AS unrecognized FROM logged JOIN pollybase_users u ON u.id=logged.user_id`,
 [tokenHash(token),metadata,randomUUID(),deviceHash??null]);
 const row=result.rows[0];
 return row ? {email:row.email as string, time:row.time as Date, unrecognized:row.unrecognized as boolean, os,browser} : null;
}
