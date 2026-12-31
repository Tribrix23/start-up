// Browser cookie and absolute server cap. The server expires inactive sessions sooner.
export const sessionLifetimeSeconds=30*24*60*60;
export const sessionCookie=process.env.NODE_ENV==='production'?'__Host-pollybase_session':'pollybase_session';
export const sessionCookieOptions={httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax' as const,path:'/',maxAge:sessionLifetimeSeconds,priority:'high' as const};

// Reject ambiguous cookies rather than selecting a token by header order.
export function sessionTokenFromHeader(header:string|null):string|undefined {
 const values=(header??'').split(';').map(part=>part.trim()).filter(part=>part.slice(0,part.indexOf('='))===sessionCookie).map(part=>part.slice(part.indexOf('=')+1));
 return values.length===1&&/^[a-f0-9]{64}$/.test(values[0])?values[0]:undefined;
}
