import type {Client, Table, RequestOptions} from './index.js';
export function generateTypes(client:Client, options?:RequestOptions & {tables?:readonly Table[]}):Promise<string>;
