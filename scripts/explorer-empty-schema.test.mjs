import assert from 'node:assert/strict';
import test from 'node:test';
import {resolveExplorerTable} from '../lib/clusters/explorer-table-selection.ts';

const auth={schema:'auth',name:'users',key:'auth.users',columns:[],sources:[]};
const orders={schema:'public',name:'orders',key:'public.orders',columns:[],sources:[]};

test('an empty accessible public schema stays selected instead of jumping to auth',()=>{
 assert.equal(resolveExplorerTable([auth],['public','',''],true,['public','auth']),undefined);
 assert.equal(resolveExplorerTable([auth],[],true,['public','auth']),undefined);
});

test('a newly created table becomes selectable in a previously empty schema',()=>{
 assert.equal(resolveExplorerTable([auth,orders],['public','',''],true,['public','auth']),orders);
});

test('explicit nonempty schemas and partial-catalog selections are retained',()=>{
 assert.equal(resolveExplorerTable([auth,orders],['auth','users',auth.key],true,['public','auth']),auth);
 assert.equal(resolveExplorerTable([auth],['public','orders',orders.key],false,['auth']),undefined);
 assert.equal(resolveExplorerTable([auth],['removed','',''],true,['auth']),auth);
});
