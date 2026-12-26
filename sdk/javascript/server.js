// The caller fixes the table and explicitly chooses which columns can leave the server.
export function createListHandler({client, table, target, fields, authorize, scope, paginated = false, limit = 25}) {
  if (typeof authorize !== "function" || !Array.isArray(fields) || !fields.length ||
      fields.some(field => typeof field !== "string" || !field)) throw new TypeError("Require authorization and explicit fields");
  if(scope!==undefined&&typeof scope!=='function')throw new TypeError('Provide a server-owned scope function');
  const source = client.from(table, target);
  const columns = [...fields];
  const headers = {"Cache-Control":"private, no-store"};
  return async (request, context) => {
    if (request.method !== "GET") return new Response(null, {status:405, headers:{...headers, Allow:"GET"}});
    try {
      if (await authorize(request, context) !== true) return new Response(null, {status:403, headers});
      const where=scope?await scope(request,context):undefined;
      if(scope&&(!where||typeof where!=='object'||Array.isArray(where)||Object.keys(where).length===0))return new Response(null,{status:403,headers});
      const cursor=paginated?new URL(request.url).searchParams.get('cursor'):undefined;
      const {rows,nextCursor} = await source.select(columns, {limit, ...(where?{where}:{}), ...(cursor?{cursor}:{}), signal:request.signal});
      const visible = rows.map(row => Object.fromEntries(columns.filter(k => Object.hasOwn(row,k)).map(k => [k,row[k]])));
      return Response.json(paginated?{rows:visible,nextCursor:nextCursor??null}:visible, {headers});
    } catch {
      return Response.json({error:"Resource unavailable"}, {status:502, headers});
    }
  };
}
