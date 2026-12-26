function fieldType(type) {
  if (/\[\]$/.test(type)) return 'unknown[]';
  if (/^(smallint|integer|real|double precision)$/.test(type)) return 'number';
  if (/^(bigint|numeric|decimal)/.test(type)) return 'string | number';
  if (type === 'boolean') return 'boolean';
  if (/^jsonb?$/.test(type)) return 'unknown';
  if (/^(text|character|varchar|char|uuid|date|time|timestamp|bytea|inet|cidr|macaddr|name)/.test(type)) return 'string';
  return 'unknown';
}

/** Generate declarations only from gateway-authorized catalogs, never database credentials. */
export async function generateTypes(client, {tables, signal} = {}) {
  const list = tables ?? await client.tables({signal});
  const seen = new Set();
  const definitions = [];
  for (const table of list) {
    if (seen.has(table.name)) throw new Error('Duplicate table name. Generate types for explicit databaseId or collectionId targets.');
    seen.add(table.name);
    const target = table.collectionId ? {collectionId:table.collectionId} : {databaseId:table.databaseId};
    const {columns,table:resolved} = await client.from(table.name,target).describe({signal});
    if (!Array.isArray(columns) || !columns.length) throw new Error('Table columns unavailable.');
    const fields = (mode) => columns.filter(c=>mode==='Row'||!c.generated&&(mode!=='Update'||!c.primary&&c.name!==(resolved?.partitionKey??table.partitionKey))).map(c=>{
      const optional = mode==='Update'||mode==='Insert'&&(c.nullable||c.hasDefault);
      const type=fieldType(c.type)+(c.nullable?' | null':'');
      return `      ${JSON.stringify(c.name)}${optional?'?':''}: ${type};`;
    }).join('\n');
    definitions.push(`  ${JSON.stringify(table.name)}: {\n${['Row','Insert','Update'].map(mode=>`    ${mode}: {\n${fields(mode)}\n    };`).join('\n')}\n  };`);
  }
  return '// Generated from Pollybase gateway metadata. Regenerate after schema changes.\nexport interface Tables {\n'+definitions.join('\n')+'\n}\n';
}
