import assert from 'node:assert/strict';
import {createElement, act} from 'react';
import renderer from 'react-test-renderer';
import {createRenderer, h, nextTick} from 'vue';
import {usePollybase,createAppClient} from '@pollybase/react';
import {usePollybase as useVue} from '@pollybase/vue';
import {createListHandler} from '@pollybase/react/next';
import {createListEndpoint} from '@pollybase/sveltekit/server';
import {createLoad} from '@pollybase/sveltekit';

const client=createAppClient({fetch:async()=>Response.json(['ok'])});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
let react;
function View(){react=usePollybase(client,'items');return null;}
let root;
await act(async()=>{root=renderer.create(createElement(View));});
assert.deepEqual(react.data,['ok']);
await act(async()=>react.reload());
assert.equal(react.loading,false);
await act(async()=>root.unmount());

const vue=createRenderer({createElement:()=>({}),insert(){},remove(){},setElementText(){},parentNode(){},nextSibling(){}});
let state;
const app=vue.createApp({setup(){state=useVue(client,'items');return ()=>h('p');}});
app.mount({});
await nextTick();
await new Promise(resolve=>setImmediate(resolve));
assert.deepEqual(state.data.value,['ok']);
app.unmount();
const request=new Request('https://app.test/api/items');
const opts={client:{from:()=>({select:async()=>({rows:[{id:1,secret:true}]})})},table:'item',fields:['id'],authorize:()=>true};
assert.deepEqual(await (await createListHandler(opts)(request)).json(),[{id:1}]);
const get=createListEndpoint({...opts,authorize:(_,e)=>e.locals.admin});
assert.deepEqual(await createLoad('items')({fetch:()=>get({request,locals:{admin:true}})}),{data:[{id:1}]});
assert.equal((await get({request,locals:{admin:false}})).status,403);
console.log('React, Vue, Next.js and SvelteKit adapter checks passed');
