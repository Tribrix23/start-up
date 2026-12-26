#!/usr/bin/env node
import {writeFile} from 'node:fs/promises';
import {createClient} from './index.js';
import {generateTypes} from './types.js';

try {
  const args=process.argv.slice(2);
  if(args.shift()!=='types')throw Error('Usage: pollybase-sdk types --out pollybase.types.ts [--table orders --database-id UUID | --table orders --collection-id UUID]');
  const options={};
  while(args.length){const name=args.shift();if(!['--out','--table','--database-id','--collection-id'].includes(name)||!args[0]||args[0].startsWith('--')||name in options)throw Error('Invalid or duplicate option');options[name]=args.shift();}
  if(!options['--out'])throw Error('Provide --out. Credentials must be in POLLYBASE_ENDPOINT and POLLYBASE_KEY environment variables.');
  if(options['--database-id']&&options['--collection-id'])throw Error('Choose one target');
  const client=createClient(process.env.POLLYBASE_ENDPOINT??process.env.POLLYBASE_URL,process.env.POLLYBASE_KEY??process.env.POLLYBASE_API_KEY);
  const table=options['--table'];
  if(!table&&(options['--database-id']||options['--collection-id']))throw Error('Provide --table with a target');
  const tables=table?[{name:table,...(options['--database-id']?{databaseId:options['--database-id']}:{collectionId:options['--collection-id']})}]:undefined;
  const output=await generateTypes(client,{tables});
  await writeFile(options['--out'],output,{encoding:'utf8',flag:'wx'});
  console.log('Created TypeScript declarations.');
} catch {
  console.error('Type generation failed. Check gateway access, table target, output path (must not exist), and command options.');
  process.exitCode=1;
}
