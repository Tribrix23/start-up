export class PollybaseError extends Error {
  constructor(message: string, status: number, retryAfter?: string | null, details?:{code?:string;requestId?:string|null});
  status: number;
  retryAfter: string | null;
  code: string; requestId: string | null; retryable: boolean; cause?: unknown;
}
export type Document = Record<string, unknown>;
export type SqlRow = Record<string, string | null>;
export type Route = 'source' | 'replica' | null;
export type Consistency = 'auto' | 'strong';
export interface RequestOptions { signal?: AbortSignal }
export interface ClientOptions { fetch?: typeof fetch; timeout?: number; maxRetries?: number; maxRetryDelay?: number }
export interface ReadOptions extends RequestOptions { consistency?: Consistency }
export interface PageOptions extends RequestOptions { limit?: number; cursor?: string | null }
export interface CollectionPageOptions extends PageOptions { partitionKey?: string }
export interface CollectionQuery extends CollectionPageOptions {
  where?: Record<string, string | number | boolean | null>;
}
export interface WriteOptions extends RequestOptions {
  idempotencyKey: string;
  /** Decimal version from get(), or "0" for create-only. */
  ifMatch?: string;
}
export interface GatewayInfo {
  clusterId: string; version: string; capabilities?:string[]; endpoints: Record<string, string>; queryMode: string;
}
export interface Database { id: string; name: string; adapter: string }
export interface Collection {
  id: string; name: string; policyId: string; copies: number; generation: number;
  records: number; nodes: string[] | null; plannedNodes: string[] | null; importState: string;
  table: Document | null; totalBuckets: number; movingBuckets: number; retiredBuckets: number;
  failedBuckets: number; repairingRecords: number; rebalanceTotal: number;
  rebalanceEtaSeconds: number | null; publicCleanupBuckets: number; cleanupEtaSeconds: number | null;
  failureDomainsVerified: boolean;
}
export interface Table {
  name: string;
  kind: 'postgres' | 'pollydb' | 'collection';
  databaseId?: string; collectionId?: string; key?: string; partitionKey?: string;
}
export interface Column { name: string; type: string; primary: boolean; sensitive?: boolean; foreign?: boolean }
export interface QueryResult<T> { rows: T[]; columns: Column[]; more: boolean; route: Route }
export interface Saved { key: string; saved: true }
export interface Version { key: string; version: string; bucket: number }
export interface Commit extends Version { committed: true }
export interface CollectionRecord<T> extends Version { document: T }
export interface ManagedRecord<T> { key: string; document: T }
export interface ManagedDatabase<T extends object> {
  list(options?: PageOptions): Promise<{
    records: (ManagedRecord<T> & {updatedAt: string})[]; nextCursor: string | null;
  }>;
  get(key: string, options?: RequestOptions): Promise<ManagedRecord<T>>;
  put(key: string, document: T, options?: RequestOptions): Promise<Saved>;
  delete(key: string, options?: RequestOptions): Promise<{deleted: true}>;
}
export interface ShardedCollection<T extends object> {
  list(options?: CollectionPageOptions): Promise<{keys: string[]; nextCursor: string | null; snapshot: false}>;
  query(options?: CollectionQuery): Promise<{
    records: CollectionRecord<T>[]; nextCursor: string | null; scanned: number; snapshot: false;
  }>;
  get(key: string, options?: RequestOptions): Promise<CollectionRecord<T>>;
  put(key: string, document: T, options: WriteOptions & {partitionKey?: string}): Promise<Commit>;
  delete(key: string, options: WriteOptions): Promise<Commit>;
}
export type Target = {databaseId?: string; collectionId?: never} | {collectionId: string; databaseId?: never};
export type Scalar = string | number | boolean | null;
export interface Filter<K extends string=string> {column:K;op:'eq'|'ne'|'gt'|'gte'|'lt'|'lte'|'like'|'ilike'|'isNull'|'notNull';value?:Scalar}
export interface SelectOptions<T=Document> extends ReadOptions {limit?:number;cursor?:string|null;where?:Partial<Record<keyof T & string,Scalar>>;filters?:readonly Filter<keyof T & string>[];order?:{column:keyof T & string;desc?:boolean}}
export interface MutationOptions<T=Document> extends RequestOptions {where?:Partial<Record<keyof T & string,Scalar>>;filters?:readonly Filter<keyof T & string>[];idempotencyKey?:string;ifMatch?:string}
export interface TableColumn {name:string;type:string;nullable:boolean;primary:boolean;generated:boolean;hasDefault:boolean}
export interface TableDescription {table:Table;columns:TableColumn[]}
export interface RoutingInfo {table:Table;readRoute:'source'|'collection';policyId?:string;shardKey?:string;state?:string;snapshot:false;supports:Record<string,boolean>}
export interface TableClient<T, Insert = Partial<T>, Update = Partial<T>> {
  select<K extends keyof T & string>(columns:readonly K[], options?:SelectOptions<T>):Promise<{rows:Pick<T,K>[];route:Route|'collection';nextCursor:string|null;snapshot?:false}>;
  describe(options?:RequestOptions):Promise<TableDescription>;
  explain(options?:RequestOptions):Promise<RoutingInfo>;
  update(key:string,patch:Update,options?:MutationOptions<T>):Promise<{affected:1;key:string}|Commit>;
  delete(key:string,options?:MutationOptions<T>):Promise<{affected:1;key:string}|Commit>;
  select(columns?: '*', options?: SelectOptions<T>): Promise<{
    rows: T[]; route: Route | 'collection'; nextCursor: string | null;
  }>;
  insert(row: Insert, options?: RequestOptions & {idempotencyKey?: string}): Promise<
    {inserted: 1} | Saved | Commit
  >;
}
export interface Client {
  info(options?: RequestOptions): Promise<GatewayInfo>;
  databases(options?: RequestOptions): Promise<Database[]>;
  tables(options?: RequestOptions): Promise<Table[]>;
  collections(options?: RequestOptions): Promise<Collection[]>;
  query<T = SqlRow>(databaseId: string, sql: string, options?: ReadOptions): Promise<QueryResult<T>>;
  database<T extends object = Document>(id: string): ManagedDatabase<T>;
  collection<T extends object = Document>(id: string): ShardedCollection<T>;
  from<T = Document>(table: string, target?: Target): TableClient<T>;
}
export function createClient(endpoint: string, key: string, options?: ClientOptions): Client;

export type TableDefinition = {Row:object;Insert:object;Update:object};
export type TypedClient<S extends {[K in keyof S]:TableDefinition}> = Omit<Client,'from'> & {from<K extends keyof S & string>(table:K,target?:Target):TableClient<S[K]['Row'],S[K]['Insert'],S[K]['Update']>};
export function createTypedClient<S extends {[K in keyof S]:TableDefinition}>(endpoint:string,key:string,options?:ClientOptions):TypedClient<S>;
