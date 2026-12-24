const {Client}=require('pg'),{randomUUID,randomBytes,createHash}=require('crypto'),assert=require('assert/strict');
require('@next/env').loadEnvConfig(process.cwd(),true);
const hash=value=>createHash('sha256').update(value).digest('hex');
(async()=>{
 const url=new URL(process.env.DATABASE_URL);if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Local fixtures only');
 const db=new Client({connectionString:url.href});await db.connect();const user=randomUUID(),cookie=randomBytes(32).toString('hex'),devices=[];
 const api=async(path,body,auth='',origin='http://localhost:3000')=>{
  const headers={'content-type':'application/json',origin};if(auth==='browser')headers.cookie='pollybase_session='+cookie;else if(auth)headers.authorization='Bearer '+auth;
  const r=await fetch('http://localhost:3000/api/'+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined});const text=await r.text();let data;try{data=JSON.parse(text)}catch{data={error:text}}return{status:r.status,data};
 };
 const start=async()=>{const result=await api('cli/auth/start',{});assert.equal(result.status,200,JSON.stringify(result));devices.push(result.data.deviceCode);return result.data};
 const advance=code=>db.query("UPDATE pollybase_cli_authorizations SET last_poll_at=now()-interval '3 seconds' WHERE device_hash=$1",[hash(code)]);
 try{
  // No usable password: approval relies on the already authenticated browser.
  await db.query("INSERT INTO pollybase_users(id,email,password_hash) VALUES($1,$2,'oauth-only-fixture')",[user,user+'@example.invalid']);
  await db.query("INSERT INTO pollybase_sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '10 minutes')",[hash(cookie),user]);
  const device=await start();assert.match(device.userCode,/^[A-F0-9]{12}$/);
  assert.equal((await api('cli/auth/poll',{deviceCode:device.deviceCode})).data.status,'pending');
  assert.equal((await api('cli/auth/poll',{deviceCode:device.deviceCode})).status,429);
  assert.equal((await api('cli/auth/approve',{code:device.userCode,approve:true})).status,401);
  assert.equal((await api('cli/auth/approve',{code:device.userCode,approve:true},'browser','https://other.invalid')).status,403);
  assert.equal((await api('cli/auth/approve',{code:device.userCode,approve:true},'browser')).status,200);
  assert.equal((await api('cli/auth/approve',{code:device.userCode,approve:true},'browser')).status,400);
  await advance(device.deviceCode);
  const grant=await api('cli/auth/poll',{deviceCode:device.deviceCode});assert.equal(grant.status,200,JSON.stringify(grant));const token=grant.data.accessToken;assert.match(token,/^pb_pat_[a-f0-9]{64}$/);
  assert.equal((await api('cli/auth/poll',{deviceCode:device.deviceCode})).status,400);
  assert.equal((await api('clusters',null,token)).status,200);
  assert.equal((await api('account',null,token)).status,403);
  const cluster=await api('clusters',{name:'cli-'+randomUUID().slice(0,8),plan:'Developer',topology:'Custom',audience:'Personal',password:'fixture-cluster-secret',region:'auto'},token);assert.equal(cluster.status,201,JSON.stringify(cluster));
  assert.equal((await api(`clusters/${cluster.data.cluster.id}/settings`,{name:'blocked'},token)).status,403);
  assert.equal((await api('cli/connect',{name:cluster.data.cluster.name,password:'fixture-cluster-secret'},token)).status,200);
  const stored=(await db.query('SELECT scopes,expires_at<now()+interval \'11 minutes\' AS short FROM pollybase_access_tokens WHERE token_hash=$1',[hash(token)])).rows[0];assert.equal(stored.short,true);assert.deepEqual(stored.scopes,['clusters:read','clusters:create','cli:connect']);
  assert.equal((await api('cli/auth/revoke',{},token)).status,200);assert.equal((await api('clusters',null,token)).status,401);
  const denied=await start();assert.equal((await api('cli/auth/approve',{code:denied.userCode,approve:false},'browser')).status,200);assert.equal((await api('cli/auth/poll',{deviceCode:denied.deviceCode})).status,400);
  const expired=await start();await db.query("UPDATE pollybase_cli_authorizations SET expires_at=now()-interval '1 second' WHERE device_hash=$1",[hash(expired.deviceCode)]);assert.equal((await api('cli/auth/approve',{code:expired.userCode,approve:true},'browser')).status,400);assert.equal((await api('cli/auth/poll',{deviceCode:expired.deviceCode})).status,400);
  console.log('PASS passwordless browser approval, CSRF/session checks, single redemption, denial, expiry, polling limits, scoped CLI cluster creation/connection, and revocation');
 }finally{await db.query('DELETE FROM pollybase_cli_authorizations WHERE device_hash=ANY($1::text[])',[devices.map(hash)]);await db.query('DELETE FROM pollybase_users WHERE id=$1',[user]);await db.end()}
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1});
