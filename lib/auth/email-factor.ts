import 'server-only';
import {randomBytes,randomInt} from 'node:crypto';
import {database} from '../db.ts';
import {tokenHash} from './sessions.ts';
import {reserveEmailSend} from './email-rate-limit.ts';
import {sendVerificationEmail} from '../email/brevo.ts';
export const emailFactorCookie='pollybase_email_factor';
export const emailFactorOptions={httpOnly:true,sameSite:'strict' as const,secure:process.env.NODE_ENV==='production',path:'/api/auth',maxAge:300};
export async function issueEmailFactor(user:string,binding:string,purpose:string){
 const token=randomBytes(32).toString('hex'),id=tokenHash(token),code=randomInt(0,1000000).toString().padStart(6,'0');const client=await database().connect();let recipient;
 try{await client.query('BEGIN');recipient=(await client.query('SELECT u.email,p.first_name FROM pollybase_users u JOIN pollybase_profiles p ON p.user_id=u.id WHERE u.id=$1',[user])).rows[0];if(!recipient)throw Error('Account unavailable');await reserveEmailSend(client,recipient.email);await client.query('DELETE FROM pollybase_mfa_email_codes WHERE expires_at<now()');await client.query('INSERT INTO pollybase_mfa_email_codes(id,user_id,binding,purpose,code_hash) VALUES($1,$2,$3,$4,$5)',[id,user,binding,purpose,tokenHash(token+':'+code)]);await client.query('COMMIT');}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
 try{await sendVerificationEmail(recipient.first_name,recipient.email,code,'mfa');await database().query('UPDATE pollybase_mfa_email_codes SET sent=true WHERE id=$1',[id]);}catch(e){await database().query('DELETE FROM pollybase_mfa_email_codes WHERE id=$1',[id]);throw e;}return token;
}
export async function verifyEmailFactor(user:string,binding:string,purpose:string,token:string|undefined,code:string){if(!token||!/^\d{6}$/.test(code))return false;const result=await database().query('UPDATE pollybase_mfa_email_codes SET attempts=attempts+1 WHERE id=$1 AND user_id=$2 AND binding=$3 AND purpose=$4 AND sent AND expires_at>now() AND attempts<5 RETURNING code_hash=$5 AS matches',[tokenHash(token),user,binding,purpose,tokenHash(token+':'+code)]);if(!result.rows[0]?.matches)return false;return !!(await database().query('DELETE FROM pollybase_mfa_email_codes WHERE id=$1 RETURNING id',[tokenHash(token)])).rowCount;}
export async function emailFactorEnabled(user:string){return !!(await database().query('SELECT 1 FROM pollybase_mfa WHERE user_id=$1 AND email_enabled',[user])).rowCount;}
