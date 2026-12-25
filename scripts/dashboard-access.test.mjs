import assert from 'node:assert/strict';
import test from 'node:test';
import {dashboardReturnTo,dashboardLoginURL} from '../lib/auth/navigation.ts';
import {sessionCookie,sessionCookieOptions,sessionLifetimeSeconds,sessionTokenFromHeader} from '../lib/auth/session-policy.ts';

test('login returns only to local dashboard paths',()=>{
 const target='/dashboard/00000000-0000-0000-0000-000000000001/david/workspace?=events&option=alerts';
 assert.equal(dashboardReturnTo(target),target);
 assert.equal(new URL(dashboardLoginURL(target),'https://local.invalid').searchParams.get('next'),target);
 for(const value of [undefined,[],{},'https://evil.invalid','//evil.invalid','/authenticate/login?next=//evil.invalid','/dashboard/\\evil','/dashboard/x/%2f%2fevil','/dashboard/x/%5cadmin','/dashboard/x/../../../evil','/dashboard/x\nLocation: https://evil.invalid','/dashboard/'+ 'x'.repeat(2050)])assert.equal(dashboardReturnTo(value),null,String(value));
});
test('session cookies reject malformed and ambiguous token values',()=>{
 const token='a'.repeat(64);assert.equal(sessionTokenFromHeader(`${sessionCookie}=${token}`),token);
 assert.equal(sessionTokenFromHeader(`theme=dark; ${sessionCookie}=${token}; other=1`),token);
 for(const value of [null,'',`${sessionCookie}=short`,`${sessionCookie}=${'z'.repeat(64)}`,`${sessionCookie}=${token}; ${sessionCookie}=${token}`,`${sessionCookie}=${token}; ${sessionCookie}=${'b'.repeat(64)}`])assert.equal(sessionTokenFromHeader(value),undefined);
 assert.equal(sessionCookieOptions.httpOnly,true);assert.equal(sessionCookieOptions.sameSite,'lax');assert.equal(sessionCookieOptions.path,'/');
 assert.equal(sessionLifetimeSeconds,2592000);assert.equal(sessionCookieOptions.maxAge,sessionLifetimeSeconds);
});

test('CLI approval survives GitHub/email sign-in only with an exact local code destination',()=>{
 const path='/authenticate/cli?code=AABBCCDDEEFF';assert.equal(dashboardReturnTo(path),path);
 assert.equal(new URL(dashboardLoginURL(path),'https://local.invalid').searchParams.get('next'),path);
 for(const value of ['/authenticate/cli','/authenticate/cli?code=bad','/authenticate/cli?code=AABBCCDDEEFF&next=https://evil.invalid','/authenticate/cli?code=AABBCCDDEEFF&code=AABBCCDDEEFF','authenticate/cli?code=AABBCCDDEEFF'])assert.equal(dashboardReturnTo(value),null,value);
});
