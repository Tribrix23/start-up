// Server-side ESM client. Never bundle a cluster key in a public application.
export class PollybaseError extends Error {
  constructor(message, status, retryAfter = null, details = {}) {
    super(message);
    this.name = "PollybaseError";
    this.status = status;
    this.retryAfter = retryAfter;
    this.code = details.code ?? ({400:'INVALID_REQUEST',401:'UNAUTHENTICATED',403:'PERMISSION_DENIED',404:'NOT_FOUND',408:'TIMEOUT',409:'CONFLICT',429:'RATE_LIMITED',502:'GATEWAY_UNAVAILABLE',503:'SERVICE_UNAVAILABLE',504:'TIMEOUT'}[status] ?? 'GATEWAY_ERROR');
    this.requestId = details.requestId ?? null;
    this.retryable = this.code !== 'COMMIT_UNKNOWN' && ([408,429,502,503,504].includes(status) || this.code === 'NETWORK_ERROR');
  }
}

function check(condition, message) {
  if (!condition) throw new TypeError(message);
}
function object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function segment(value) {
  check(typeof value === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(value), "Invalid gateway ID or record key.");
  return value;
}
function consistencyMode(value) {
  check(value === "auto" || value === "strong", "Expected auto or strong consistency.");
  return value;
}
function checkPartition(value) {
  if (value !== undefined) check(typeof value === "string" && !/[\0\r\n]/.test(value) &&
    new TextEncoder().encode(value).length <= 256, "Invalid partition key.");
}
function page(limit, cursor, partitionKey, maxCursor = 256) {
  check(Number.isInteger(limit) && limit >= 1 && limit <= 100, "Limit must be 1–100.");
  if (cursor != null) check(typeof cursor === "string" && new TextEncoder().encode(cursor).length <= maxCursor,
    "Invalid pagination cursor.");
  checkPartition(partitionKey);
  return {limit, cursor: cursor || undefined, partitionKey: partitionKey || undefined};
}
function queryString(fields) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(fields)) if (value != null) params.set(name, value);
  return "?" + params;
}
function validResponse(condition) {
  if (!condition) throw new PollybaseError("Invalid gateway response", 200, null, {code:"INVALID_RESPONSE"});
}
function rowsOf(data) {
  const columns = data.table?.columns;
  validResponse(Array.isArray(columns) && columns.every(c => typeof c?.name === "string") && Array.isArray(data.rows));
  const names = columns.map(c => c.name);
  validResponse(new Set(names).size === names.length);
  return data.rows.map(values => {
    validResponse(Array.isArray(values) && values.length === names.length);
    return Object.fromEntries(names.map((name, i) => [name, values[i]]));
  });
}
function pageOf(data, field, cursorField = "nextCursor") {
  validResponse(Array.isArray(data[field]) && (data[cursorField] == null || typeof data[cursorField] === "string"));
  const { [cursorField]: cursor, ...rest } = data;
  return {...rest, nextCursor: cursor || null};
}

export function createClient(endpoint, key, {fetch: send = globalThis.fetch, timeout = 22000, maxRetries = 2, maxRetryDelay = 3000} = {}) {
  if (typeof window !== "undefined" || globalThis.navigator?.product === "ReactNative")
    throw new Error("Use a server endpoint for Pollybase requests.");
  const url = new URL(endpoint);
  const local = /^(?:[a-z0-9-]+\.)?localhost$|^127\.0\.0\.1$|^\[::1\]$/.test(url.hostname);
  if (url.username || url.password || url.href.includes("?") || url.href.includes("#") ||
      !(url.protocol === "https:" || (local && url.protocol === "http:")))
    throw new TypeError("Use HTTPS or a local development endpoint.");
  check(typeof key === "string" && /^[!-~]+$/.test(key), "Invalid or missing Pollybase key.");
  check(typeof send === "function" && Number.isInteger(timeout) && timeout > 0 && timeout <= 2147483647,
    "Provide a fetch function and a positive timeout in milliseconds.");
  check(Number.isInteger(maxRetries) && maxRetries >= 0 && maxRetries <= 5 && Number.isInteger(maxRetryDelay) && maxRetryDelay >= 0 && maxRetryDelay <= 30000, "Invalid retry configuration.");
  const base = url.href.replace(/\/+$/, "");

  async function request(path, {method = "GET", body, idempotencyKey, ifMatch, signal} = {}) {
    const headers = {Authorization: "Bearer " + key};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (idempotencyKey !== undefined) {
      check(typeof idempotencyKey === "string" && /^[!-~]{8,128}$/.test(idempotencyKey),
        "Use an Idempotency-Key of 8–128 visible ASCII characters.");
      headers["Idempotency-Key"] = idempotencyKey;
    }
    if (ifMatch !== undefined) {
      check(typeof ifMatch === "string" && /^(0|[1-9]\d{0,18})$/.test(ifMatch), "Use a decimal version string.");
      headers["If-Match"] = '"' + ifMatch + '"';
    }
    const deadline = AbortSignal.timeout(timeout);
    const combined = signal ? AbortSignal.any([signal, deadline]) : deadline;
    const safe = method === 'GET' || method === 'POST' && (/^(query|select|table\/(select|describe|explain))$/.test(path) || /^collections\/[^/]+\/query$/.test(path)) || !!idempotencyKey && /^(PUT|DELETE)$/.test(method) && /^collections\/[^/]+\/records\//.test(path);
    const serialized = JSON.stringify(body);
    for(let attempt=0;;attempt++) {
      let failure;
      try {
        combined.throwIfAborted();
        const response = await send(base + (path ? "/v1/" + path : ""), {
          method, headers, body:serialized, redirect:"error", cache:"no-store", credentials:"omit", signal:combined
        });
        let data;
        try { data = await response.json(); } catch(error) { if(!(error instanceof SyntaxError))throw error; }
        if(response.ok && object(data))return {data, route:response.headers.get('x-pollybase-route')};
        failure = new PollybaseError(typeof data?.error === 'string' ? data.error : 'Invalid gateway response', response.status, response.headers.get('retry-after'), {code:typeof data?.code==='string'?data.code:undefined,requestId:response.headers.get('x-pollybase-request-id')});
        if(response.ok)failure.code='INVALID_RESPONSE';
      } catch(error) {
        if(signal?.aborted)throw new PollybaseError('Request cancelled',0,null,{code:'CANCELLED'});
        if(deadline.aborted)throw new PollybaseError('Request timed out',408,null,{code:'TIMEOUT'});
        failure = new PollybaseError('Could not reach the Pollybase gateway',0,null,{code:'NETWORK_ERROR'});
        failure.cause=error;
      }
      if(!safe || !failure.retryable || attempt>=maxRetries)throw failure;
      let delay=Math.min(maxRetryDelay,200*2**attempt+Math.floor(Math.random()*100));
      if(failure.retryAfter){
        const seconds=Number(failure.retryAfter);
        const advised=Number.isFinite(seconds)?seconds*1000:Date.parse(failure.retryAfter)-Date.now();
        if(Number.isFinite(advised)){if(advised>maxRetryDelay)throw failure;delay=Math.max(delay,advised,0);}
      }
      try { await new Promise((resolve,reject)=>{
        const abort=()=>{clearTimeout(timer);reject(combined.reason)};
        const timer=setTimeout(()=>{combined.removeEventListener('abort',abort);resolve()},delay);
        combined.addEventListener('abort',abort,{once:true});if(combined.aborted)abort();
      }); } catch {throw new PollybaseError(signal?.aborted?'Request cancelled':'Request timed out',signal?.aborted?0:408,null,{code:signal?.aborted?'CANCELLED':'TIMEOUT'});}
    }
  }

  async function discover(resource, {signal} = {}) {
    const {data} = await request(resource, {signal});
    validResponse(Array.isArray(data[resource]));
    return data[resource];
  }
  function records(path, sharded) {
    const root = path + "/records";
    async function write(method, key, document, {idempotencyKey, ifMatch, partitionKey, signal} = {}) {
      if (sharded) check(idempotencyKey !== undefined, "Collection writes require an Idempotency-Key.");
      else check([idempotencyKey, ifMatch, partitionKey].every(v => v === undefined),
        "PollyDB writes do not support collection options.");
      if (method === "PUT") {
        check(object(document), "Expected a document object.");
        checkPartition(partitionKey);
      }
      const body = method === "PUT" ? {document, partitionKey} : undefined;
      const {data} = await request(root + "/" + segment(key), {method, body, idempotencyKey, ifMatch, signal});
      validResponse(sharded ? data.committed === true && typeof data.version === "string"
        : method === "PUT" ? data.saved === true : data.deleted === true);
      return data;
    }
    return {
      async list({limit = 50, cursor, partitionKey, signal} = {}) {
        check(sharded || partitionKey === undefined, "Partition keys require a collection.");
        const params = page(limit, cursor, partitionKey, sharded ? 256 : 200);
        const search = queryString(sharded ? params : {limit, after: params.cursor});
        const {data} = await request(root + search, {signal});
        return sharded ? pageOf(data, "keys") : pageOf(data, "records", "next");
      },
      async get(key, {signal} = {}) {
        return (await request(root + "/" + segment(key), {signal})).data;
      },
      put: (key, document, options) => write("PUT", key, document, options),
      delete: (key, options) => write("DELETE", key, undefined, options)
    };
  }

  return {
    async info({signal} = {}) { return (await request("", {signal})).data; },
    databases: options => discover("databases", options),
    tables: options => discover("tables", options),
    collections: options => discover("collections", options),
    async query(databaseId, sql, {consistency = "auto", signal} = {}) {
      check(typeof sql === "string" && sql.trim() && new TextEncoder().encode(sql).length <= 32768,
        "Provide a read-only SELECT query up to 32 KiB.");
      const body = {databaseId: segment(databaseId), sql, consistency: consistencyMode(consistency)};
      const {data, route} = await request("query", {method: "POST", body, signal});
      return {rows: rowsOf(data), columns: data.table.columns, more: data.more === true, route};
    },
    database(id) { return records("databases/" + segment(id), false); },
    collection(id) {
      const path = "collections/" + segment(id);
      return {
        ...records(path, true),
        async query({limit = 25, cursor, partitionKey, where, signal} = {}) {
          if (where !== undefined) {
            check(object(where) && Object.keys(where).length <= 8 && Object.entries(where).every(([k, v]) =>
              k && new TextEncoder().encode(k).length <= 128 &&
              (v === null || typeof v === "string" || typeof v === "boolean" || Number.isFinite(v))),
              "Use up to eight scalar equality filters.");
          }
          const body = {...page(limit, cursor, partitionKey), where};
          const {data} = await request(path + "/query", {method: "POST", body, signal});
          return pageOf(data, "records");
        }
      };
    },
    from(table, {databaseId, collectionId} = {}) {
      check(typeof table === "string" && table.trim(), "Provide a table name.");
      check(databaseId === undefined || collectionId === undefined, "Choose only one target.");
      if (databaseId !== undefined) segment(databaseId);
      if (collectionId !== undefined) segment(collectionId);
      const target = {table, databaseId, collectionId};
      return {
        async select(columns = "*", {limit = 25, cursor, where, filters, order, consistency = "auto", signal} = {}) {
          const selection=columns==='*'?undefined:columns;
          check(selection===undefined||Array.isArray(selection)&&selection.length>0&&selection.every(c=>typeof c==='string'&&c),"Select '*' or a nonempty column array.");
          const body={...target,limit:page(limit,cursor,undefined,4096).limit,consistency:consistencyMode(consistency),...(selection?{columns:selection}:{}),...(cursor?{cursor}:{}),...tableQueryOptions(where,filters,order)};
          const {data,route}=await request('table/select',{method:'POST',body,signal});
          // Legacy response shapes remain readable during a staged gateway upgrade.
          if(Array.isArray(data.rows)&&data.rows.every(object))return {...data,route:data.route??route,nextCursor:data.nextCursor||null};
          if(data.records){const result=pageOf(data,'records');return {rows:result.records.map(r=>r.document),route:'collection',nextCursor:result.nextCursor};}
          return {rows:rowsOf(data),route,nextCursor:null};
        },
        async describe({signal}={}) {return (await request('table/describe',{method:'POST',body:target,signal})).data;},
        async explain({signal}={}) {return (await request('table/explain',{method:'POST',body:target,signal})).data;},
        async update(key,patch,{where,filters,idempotencyKey,ifMatch,signal}={}) {
          check(object(patch)&&Object.keys(patch).length>0,'Provide a nonempty update patch.');
          check(typeof key==='string'&&key.length>0&&key.length<=256,'Provide a primary key as a string.');
          return (await request('table/update',{method:'POST',body:{...target,key,row:patch,...tableQueryOptions(where,filters)},idempotencyKey,ifMatch,signal})).data;
        },
        async delete(key,{where,filters,idempotencyKey,ifMatch,signal}={}) {
          check(typeof key==='string'&&key.length>0&&key.length<=256,'Provide a primary key as a string.');
          return (await request('table/delete',{method:'POST',body:{...target,key,...tableQueryOptions(where,filters)},idempotencyKey,ifMatch,signal})).data;
        },
        async insert(row, {idempotencyKey, signal} = {}) {
          check(object(row) && Object.keys(row).length > 0, "Provide a nonempty row object.");
          const body = {...target, row};
          const {data} = await request("insert", {method: "POST", body, idempotencyKey, signal});
          validResponse(data.inserted === 1 || data.saved === true || data.committed === true);
          return data;
        }
      };
    }
  };
}

function tableQueryOptions(where,filters,order) {
  check(where===undefined||object(where),'Use an equality-filter object.');
  check(filters===undefined||Array.isArray(filters),'Use an array of filters.');
  const combined=[...Object.entries(where??{}).map(([column,value])=>({column,op:'eq',value})),...filters??[]];
  check(combined.length<=16&&combined.every(f=>object(f)&&typeof f.column==='string'&&f.column&&['eq','ne','gt','gte','lt','lte','like','ilike','isNull','notNull'].includes(f.op)&&(['isNull','notNull'].includes(f.op)||f.value===null||['string','boolean'].includes(typeof f.value)||typeof f.value==='number'&&Number.isFinite(f.value))),'Use up to sixteen validated scalar filters.');
  check(order===undefined||object(order)&&typeof order.column==='string'&&order.column&&(order.desc===undefined||typeof order.desc==='boolean'),'Provide a sort column and optional desc flag.');
  return {...(combined.length?{filters:combined}:{}),...(order?{order}:{})};
}
export const createTypedClient = createClient;
