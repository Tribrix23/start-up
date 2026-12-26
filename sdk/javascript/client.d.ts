export interface AppOptions {
  origin?: string;
  getToken?: () => string | Promise<string>;
  getCsrfToken?: () => string | Promise<string>;
  fetch?: typeof fetch;
  timeout?: number;
}
export interface AppRequest {
  signal?: AbortSignal;
  query?: Record<string,string | number | boolean | null | undefined>;
}
export interface AppClient {
  get<T = unknown>(resource:string, options?:AppRequest): Promise<T>;
  post<T = unknown>(resource:string, body:unknown, options?:AppRequest): Promise<T>;
  put<T = unknown>(resource:string, body:unknown, options?:AppRequest): Promise<T>;
  delete<T = unknown>(resource:string, options?:AppRequest): Promise<T>;
}
export class AppError extends Error { constructor(status:number); status:number }
export function createAppClient(options?:AppOptions):AppClient;
