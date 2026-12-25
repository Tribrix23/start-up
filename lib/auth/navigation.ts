// Accept local dashboard destinations and the dedicated CLI approval return.
export function dashboardReturnTo(value:unknown):string|null {
 if(typeof value!=='string'||value.length>2048||!value.startsWith('/')||/[\\\u0000-\u001f\u007f]/.test(value))return null;
 try{
  const url=new URL(value,'https://pollybase.invalid');
  if(url.origin!=='https://pollybase.invalid')return null;
  if(url.pathname==='/authenticate/cli')return /^[A-F0-9]{12}$/.test(url.searchParams.get('code')??'')&&url.searchParams.size===1?url.pathname+url.search:null;
  if(!url.pathname.startsWith('/dashboard/'))return null;
  if(url.pathname.split('/').some(segment=>/[\\/]/.test(decodeURIComponent(segment))))return null;
  return url.pathname+url.search;
 }catch{return null}
}
export function dashboardLoginURL(path:unknown){
 const destination=dashboardReturnTo(path);
 return '/authenticate/login'+(destination?'?next='+encodeURIComponent(destination):'');
}
