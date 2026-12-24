// Accept only local dashboard destinations. The destination still requires authorization.
export function dashboardReturnTo(value:unknown):string|null {
 if(typeof value!=='string'||value.length>2048||!value.startsWith('/dashboard/')||/[\\\u0000-\u001f\u007f]/.test(value))return null;
 try{
  const url=new URL(value,'https://pollybase.invalid');
  if(url.origin!=='https://pollybase.invalid'||!url.pathname.startsWith('/dashboard/'))return null;
  if(url.pathname.split('/').some(segment=>/[\\/]/.test(decodeURIComponent(segment))))return null;
  return url.pathname+url.search;
 }catch{return null}
}
export function dashboardLoginURL(path:unknown){
 const destination=dashboardReturnTo(path);
 return '/authenticate/login'+(destination?'?next='+encodeURIComponent(destination):'');
}
