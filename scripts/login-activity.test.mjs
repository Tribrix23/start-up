import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes,randomUUID} from 'node:crypto';
import {Pool} from 'pg';
test('login activity records server time and available device information for only its owner',{skip:!process.env.TEST_DATABASE_URL},async()=>{
 const admin=new Pool({connectionString:process.env.TEST_DATABASE_URL});const schema='pollybase_test_'+randomBytes(8).toString('hex');await admin.query(`CREATE SCHEMA "${schema}"`);const url=new URL(process.env.TEST_DATABASE_URL);url.searchParams.set('options',`-c search_path=${schema}`);process.env.DATABASE_URL=url.href;
 const {database}=await import('../lib/db.ts');const {ensureAuthSchema}=await import('../lib/auth/schema.ts');const {createSession}=await import('../lib/auth/sessions.ts');const {recordLogin}=await import('../lib/auth/login-activity.ts');
 try{await ensureAuthSchema();const user=randomUUID();await database().query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,'device@example.invalid','unused')",[user]);const session=await createSession(database(),user);const initial=await recordLogin(new Request('http://localhost:3000/api/auth/login',{headers:{'user-agent':'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Edg/130.0','sec-ch-ua-model':'"Test model"'}}),session.token,'a'.repeat(64));assert.equal(initial.unrecognized,true);const events=await database().query('SELECT user_id,metadata,created_at FROM pollybase_login_events');assert.equal(events.rowCount,1);assert.equal(events.rows[0].user_id,user);assert.equal(events.rows[0].metadata.os,'Windows');assert.equal(events.rows[0].metadata.browser,'Edge');assert.equal(events.rows[0].metadata.deviceModel,'Test model');assert.ok(events.rows[0].created_at instanceof Date);const active=await database().query('SELECT metadata FROM pollybase_sessions WHERE user_id=$1',[user]);assert.equal(active.rows[0].metadata.deviceModel,'Test model');
 const request=new Request('https://example.org');
 assert.equal((await recordLogin(request,session.token,'a'.repeat(64))).unrecognized,false);
 assert.equal((await recordLogin(request,session.token,'b'.repeat(64))).unrecognized,true);
 }
 finally{await database().end();await admin.query(`DROP SCHEMA "${schema}" CASCADE`);await admin.end();}
});
