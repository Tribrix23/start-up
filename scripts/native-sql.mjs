import {spawnSync,spawn} from 'node:child_process';
import {existsSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {randomBytes,randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const folder=resolve(root,'infra/native-sql'),local=resolve(folder,'.local');
const environment={...process.env,POLLYBASE_SQL_LOCAL:local,COMPOSE_PROGRESS:"plain"};
const compose=['compose','--project-name','pollybase-native-sql-dev','--file',resolve(folder,'compose.dev.yaml')];
const dockerCandidates=process.platform==='win32'?['C:/Program Files/Docker/Docker/resources/bin/docker.exe',resolve(process.env.LOCALAPPDATA??resolve(process.env.USERPROFILE??'','AppData/Local'),'Programs/DockerDesktop/resources/bin/docker.exe')]:[];
const docker=process.env.DOCKER_BINARY||dockerCandidates.find(candidate=>existsSync(candidate))||'docker';
const go=process.env.GO_BINARY||(process.platform==='win32'&&existsSync('C:/Program Files/Go/bin/go.exe')?'C:/Program Files/Go/bin/go.exe':'go');
function run(args,{capture=false,input}={}){const result=spawnSync(docker,args,{cwd:root,env:environment,encoding:'utf8',input,stdio:capture?['pipe','pipe','pipe']:['pipe','inherit','inherit'],windowsHide:true});if(result.error?.code==='ENOENT')throw Error('Docker is not installed. Install/start Docker Desktop with Linux containers, or run this setup on a Linux Docker host.');if(result.error||result.status!==0)throw Error('Docker command failed. Check the Docker daemon and the preceding non-secret diagnostics.');return result.stdout?.trim()??'';}
function sql(statement){return run([...compose,'exec','-T','coordinator','psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres','-t','-A'],{capture:true,input:statement+'\n'});}
function ready(){run(['info','--format','{{.ServerVersion}}'],{capture:true});run(['compose','version'],{capture:true});}
function prepare(){mkdirSync(local,{recursive:true,mode:0o700});const password=resolve(local,'password');if(!existsSync(password)){const volumes=run(['volume','ls','--filter','label=com.docker.compose.project=pollybase-native-sql-dev','--format','{{.Name}}'],{capture:true});if(volumes)throw Error('Existing SQL volumes were found without their password file. Restore the original file; refusing to rotate credentials or remove data.');writeFileSync(password,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600});}
 const result=spawnSync(go,['run','./cmd/native-sql-certgen','-dir',resolve(local,'tls')],{cwd:resolve(root,'backend'),env:process.env,stdio:'inherit',windowsHide:true});if(result.error||result.status!==0)throw Error('TLS generation failed. Install Go or set GO_BINARY.');}
function up(){prepare();run([...compose,'up','-d','--wait','coordinator','worker-1','worker-2']);sql("SELECT citus_set_coordinator_host('coordinator',5432);\nSELECT citus_add_node('worker-1',5432) WHERE NOT EXISTS(SELECT 1 FROM pg_dist_node WHERE nodename='worker-1' AND nodeport=5432);\nSELECT citus_add_node('worker-2',5432) WHERE NOT EXISTS(SELECT 1 FROM pg_dist_node WHERE nodename='worker-2' AND nodeport=5432);");console.log('TLS development coordinator is available at 127.0.0.1:5544, database postgres, role postgres. Password and CA are in infra/native-sql/.local; secret contents are not printed.');}
function addWorker(){run([...compose,'--profile','expansion','up','-d','--wait','worker-3']);sql("SELECT citus_add_node('worker-3',5432) WHERE NOT EXISTS(SELECT 1 FROM pg_dist_node WHERE nodename='worker-3' AND nodeport=5432);");}
async function smoke(){
 up();if(sql("SELECT EXISTS(SELECT 1 FROM pg_dist_node WHERE nodename='worker-3' AND isactive);")==='t')throw Error('The SQL integrity test requires a fresh two-worker development cluster. An existing third worker was found; no nodes or volumes were removed.');const uri=new URL('postgresql://postgres@127.0.0.1:5544/postgres');uri.password=readFileSync(resolve(local,'password'),'utf8').trim();uri.searchParams.set('sslmode','verify-full');uri.searchParams.set('sslrootcert',resolve(local,'tls/ca.crt'));
 const integration=spawnSync(go,['test','-run','TestNativeCitusIntegration','-count=1','.'],{cwd:resolve(root,'backend'),env:{...process.env,TEST_CITUS_URL:uri.toString()},stdio:'inherit',windowsHide:true});if(integration.error||integration.status!==0)throw Error('Native SQL adapter integration test failed.');
 const schema='pollybase_sql_smoke_'+randomUUID().replaceAll('-','');const relation=`${schema}.events`;
 let writing;
 try{
  sql(`CREATE SCHEMA ${schema};\nCREATE TABLE ${relation}(device_id bigint NOT NULL,event_id bigint NOT NULL,value bigint NOT NULL,PRIMARY KEY(device_id,event_id));\nINSERT INTO ${relation} SELECT n%50,n,n FROM generate_series(1,1000)n;`);
  const before=sql(`SELECT count(*)||':'||sum(value) FROM ${relation};`);
  sql(`SELECT create_distributed_table_concurrently('${relation}','device_id',colocate_with=>'none',shard_count=>32);`);
  if(sql(`SELECT count(*)||':'||sum(value) FROM ${relation};`)!==before)throw Error('Existing-row count or aggregate changed during native distribution.');
  const workers=Number(sql(`SELECT count(DISTINCT n.nodename) FROM pg_dist_shard s JOIN pg_dist_placement p USING(shardid) JOIN pg_dist_node n USING(groupid) WHERE s.logicalrelid='${relation}'::regclass AND p.shardstate=1 AND n.noderole='primary';`));if(workers<2)throw Error('Expected placements on two worker primaries.');
  addWorker();
  const child=spawn(docker,[...compose,'exec','-T','coordinator','psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d','postgres'],{cwd:root,env:environment,stdio:['pipe','ignore','inherit'],windowsHide:true});
  writing=new Promise((accept,reject)=>{child.once('error',reject);child.once('exit',code=>code===0?accept():reject(Error('Concurrent SQL writer failed.')));});
  for(let index=0;index<100;index++)child.stdin.write(`UPDATE ${relation} SET value=value+1 WHERE device_id=1 AND event_id=1;\nSELECT pg_sleep(0.03);\n`);child.stdin.end();
  sql("SELECT citus_rebalance_start(shard_transfer_mode=>'auto');");
  if(Number(sql(`SELECT count(*) FROM ${relation};`))!==1000)throw Error('SQL read changed during rebalancing.');
  sql('SELECT citus_rebalance_wait();');await writing;
  if(sql(`SELECT count(*)||':'||sum(value) FROM ${relation};`)!=='1000:500600')throw Error('Rows or concurrent updates changed during redistribution.');
  const newPlacements=Number(sql(`SELECT count(*) FROM pg_dist_shard s JOIN pg_dist_placement p USING(shardid) JOIN pg_dist_node n USING(groupid) WHERE s.logicalrelid='${relation}'::regclass AND n.nodename='worker-3' AND p.shardstate=1;`));if(newPlacements<1)throw Error('No shards moved to the third worker.');
  console.log('PASS: existing SQL rows distributed across workers; normal SQL reads and writes preserved during third-worker redistribution.');
 }finally{if(writing)await writing.catch(()=>{});sql(`DROP SCHEMA IF EXISTS ${schema} CASCADE;`);}
}
try{ready();const command=process.argv[2]??'status';if(command==='up')up();else if(command==='test')await smoke();else if(command==='add-worker'){addWorker();sql("SELECT citus_rebalance_start(shard_transfer_mode=>'auto');");console.log('Third worker registered and native rebalance scheduled. Inspect SELECT * FROM citus_rebalance_status() on the coordinator.');}else if(command==='stop')run([...compose,'--profile','expansion','stop']);else if(command==='status')run([...compose,'--profile','expansion','ps']);else throw Error('Use up, status, test, add-worker, or stop. No command deletes database volumes.');}catch(error){console.error(error.message);process.exitCode=1;}
