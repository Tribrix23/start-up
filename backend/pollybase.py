#!/usr/bin/env python3
"""Pollybase authenticated cluster initialization; Python standard library only."""
import argparse
import getpass
import http.cookiejar
import json
import sys
import urllib.error
import urllib.parse
import urllib.request


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['init'])
    parser.add_argument('--workspace', required=True)
    parser.add_argument('--server', default='http://localhost:3000')
    parser.add_argument('--email')
    args = parser.parse_args()
    server = args.server.rstrip('/')
    parsed = urllib.parse.urlsplit(server)
    if parsed.scheme != 'https' and not (parsed.scheme == 'http' and parsed.hostname in ('localhost', '127.0.0.1', '::1')):
        parser.error('Use HTTPS for remote servers.')
    if parsed.username or parsed.password or parsed.query or parsed.fragment or parsed.path:
        parser.error('Server must be an origin without credentials or a path.')
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *unused):
            return None
    client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()), NoRedirect())
    def api(path, data=None):
        request = urllib.request.Request(server + path, data=None if data is None else json.dumps(data).encode(), headers={'Content-Type':'application/json','Origin':server})
        try:
            with client.open(request, timeout=30) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            try:
                message = json.load(error).get('error', 'Request failed')
            except (ValueError, AttributeError):
                message = 'Request failed'
            raise RuntimeError(message) from None
    email = args.email or input('Account email: ').strip()
    login = api('/api/auth/login', {'email':email, 'password':getpass.getpass('Account password: ')})
    if login.get('mfaRequired'):
        code = getpass.getpass('Email code or recovery code: ' if login.get('emailEnabled') else 'Authenticator or recovery code: ')
        api('/api/auth/security', {'action':'login-verify','code':code,'method':'email' if login.get('emailEnabled') and len(code) == 6 else 'recovery'})
    try:
        clusters = api('/api/clusters')['clusters']
        existing = next((c for c in clusters if c['name'].lower() == args.workspace.lower()), None)
        secret = getpass.getpass('Cluster password (12–128 characters): ')
        if not existing:
            if secret != getpass.getpass('Confirm cluster password: '):
                raise RuntimeError('Passwords do not match')
            api('/api/clusters', {'name':args.workspace,'password':secret,'plan':'Developer','topology':'Custom','audience':'Personal','useCase':'','provider':''})
        result = api('/api/cli/connect', {'name':args.workspace,'password':secret})
        print('Connected cluster:', result['clusterId'])
        print('Connection registration:', result['connection']['id'])
    finally:
        try:
            api('/api/auth/logout', {})
        except (RuntimeError, urllib.error.URLError):
            pass



if __name__ == '__main__':
    try:
        main()
    except (RuntimeError, urllib.error.URLError, KeyboardInterrupt) as error:
        print(str(error) or 'Cancelled', file=sys.stderr)
        sys.exit(1)
