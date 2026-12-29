import {createHash} from 'node:crypto';
// Routing is server-side. Clients can select a cluster, never a destination.
const regionPattern = /^[a-z]{2}(?:-[a-z]+)+-\d+$/;
const uuid = '[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}';
const gateway = /^\/api\/gateway\/(pb-[a-f0-9]{32})(?:\/[a-zA-Z0-9_-]{1,100}){0,5}\/?$/;
const cluster = new RegExp('^/api/clusters/('+uuid+')/(?:gateway(?:/[a-zA-Z0-9_-]{1,200}){0,5}|databases/'+uuid+'/explore|managed-databases/'+uuid+'/records(?:/[a-zA-Z0-9_-]{1,200})?|sharding/'+uuid+'/(?:query|records(?:/[a-zA-Z0-9_-]{1,200})?))/?$');

// Older cluster UUIDs predate embedded placement. Only migrated clusters
// have a full local control database. Keep account operations centralized.
const migratedClusters = new Map([
  ['e1ad77edd5638ae11b4970c13afb4c7013b093d1e40f40c449233c4a961a9a32', 'ap-southeast-1'],
  ['e8d15e73af827165c96358eb0ade1228fb9e734cfdcbf6ffda5740dbd2056c3b', 'ap-southeast-1'],
]);
const partition = new RegExp('^/api/clusters/('+uuid+')/managed-databases/?$');
const workspace = new RegExp('^/api/clusters/('+uuid+')/(?:databases|topology|sharding|sql-sharding|automations|cron|cascades|queries|logs|events|monitoring|alerts)(?:/[a-zA-Z0-9_-]{1,200}){0,5}/?$');

type Target = {origin:string; key:string};
type Placement = {region:string; id:string};
const cache = new Map<string, {until:number; value:Placement}>();

export function dataTarget(path:string) {
  const name = path.split('?')[0];
  return gateway.exec(name)?.[1] ?? cluster.exec(name)?.[1];
}

function destinations(raw:string) {
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error('Invalid regional routing');
  const targets = new Map<string,Target>();
  const origins = new Set([process.env.PUBLIC_ORIGIN, process.env.POLLYBASE_API_ORIGIN]);
  const keys = new Set([process.env.POLLYBASE_BRIDGE_KEY]);
  for (const [region, value] of Object.entries(parsed)) {
    const {origin, key} = value as Target;
    if (!regionPattern.test(region) || typeof origin !== 'string' || !origin.startsWith('https://') ||
        new URL(origin).origin !== origin || origins.has(origin) ||
        typeof key !== 'string' || !/^[0-9a-f]{64}$/.test(key) || keys.has(key))
      throw Error('Invalid regional routing target');
    origins.add(origin);
    keys.add(key);
    targets.set(region, {origin, key});
  }
  return targets;
}

export async function resolveDataRoute(path:string, lookup:(path:string)=>Promise<Response>) {
  const raw = process.env.POLLYBASE_REGIONAL_APIS;
  const data = dataTarget(path);
  const name = path.split('?')[0];
  const ref = data ?? partition.exec(name)?.[1] ?? workspace.exec(name)?.[1];
  if (!ref) return;

  const id = ref.startsWith('pb-')
    ? ref.slice(3).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
    : ref;
  const migrated = migratedClusters.get(createHash('sha256').update(id).digest('hex'));
  if (!data && !migrated) return;
  const targets = destinations(raw || '{}');
  const pins = JSON.parse(process.env.POLLYBASE_CLUSTER_REGIONS || '{}');
  if (!pins || typeof pins !== 'object' || Array.isArray(pins)) throw Error('Invalid regional placement');
  const pinned = Object.hasOwn(pins, id) ? pins[id] : migrated;
  if (migrated && pinned !== migrated) throw Error('Conflicting regional placement');
  const regional = id[14] === '8';
  if (regional || pinned !== undefined) {
    const matches = [...targets.keys()].filter(region => regional
      ? createHash('sha256').update(region).digest('hex').slice(0,8) === id.slice(0,8)
      : region === pinned);
    if (matches.length !== 1 || (pinned !== undefined && pinned !== matches[0]))
      throw Error('Missing or ambiguous regional API');
    const region = matches[0];
    const canonical = ref.startsWith('pb-')
      ? path.replace('/api/gateway/'+ref, '/api/clusters/'+id+'/gateway') : path;
    return {target:targets.get(region)!, path:canonical, region, missing:false as const};
  }
  if (!targets.size) return;
  const cacheKey = process.env.POLLYBASE_API_ORIGIN + '/' + ref;
  const hit = cache.get(cacheKey);
  let placement:Placement;
  if (hit && hit.until > Date.now()) {
    placement = hit.value;
  } else {
    // The directory sees only a cluster identifier, never cookies, SQL, query strings or payloads.
    const response = await lookup('/api/ssr/data-route?ref=' + ref);
    if (response.status === 404) return {missing:true as const};
    if (!response.ok) throw Error('Cluster directory unavailable');
    placement = await response.json();
    if (typeof placement.region !== 'string' || !regionPattern.test(placement.region) ||
        typeof placement.id !== 'string' || !new RegExp('^'+uuid+'$').test(placement.id) ||
        (!ref.startsWith('pb-') && placement.id !== ref)) throw Error('Invalid cluster placement');
    if (cache.size >= 2048) cache.delete(cache.keys().next().value!);
    cache.set(cacheKey, {value:placement, until:Date.now()+30000});
  }
  const target = targets.get(placement.region);
  if (!target) return;
  const canonical = ref.startsWith('pb-')
    ? path.replace('/api/gateway/'+ref, '/api/clusters/'+placement.id+'/gateway') : path;
  return {target, path:canonical, region:placement.region, missing:false as const};
}
