import type {Client, Target, Scalar} from './index.js';
export interface ListOptions<Context = unknown> {
  client: Client; table: string; target?: Target; fields: readonly string[]; limit?: number;
  scope?: (request:Request, context:Context)=>Record<string,Scalar>|null|Promise<Record<string,Scalar>|null>;
  paginated?:boolean;
  authorize: (request:Request, context:Context) => boolean | Promise<boolean>;
}
export function createListHandler<C = unknown>(options:ListOptions<C>): (request:Request, context?:C)=>Promise<Response>;
