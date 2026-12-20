import contextlib
import http.server
import importlib.util
import io
import json
from pathlib import Path
import sys
import threading
import unittest
from unittest.mock import patch

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('pollybase', Path(__file__).with_name('pollybase.py'))
cli = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cli)

class CliTest(unittest.TestCase):
    def test_authenticated_create_and_connect(self):
        requests = []
        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass
            def respond(self, data):
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                if self.path.endswith('/login'):
                    self.send_header('Set-Cookie', 'session=test; Path=/; HttpOnly')
                self.end_headers()
                self.wfile.write(json.dumps(data).encode())
            def do_GET(self):
                requests.append((self.path, self.headers.get('Cookie'), None))
                self.respond({'clusters': []})
            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
                requests.append((self.path, self.headers.get('Cookie'), body))
                if self.path.endswith('/connect'):
                    self.respond({'clusterId':'test-cluster', 'connection':{'id':'test-connection'}})
                else:
                    self.respond({})
        server = http.server.HTTPServer(('127.0.0.1', 0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with patch.object(sys, 'argv', ['pollybase.py','init','--workspace','test-cluster','--server',f'http://127.0.0.1:{server.server_port}','--email','test@example.invalid']), patch.object(cli.getpass, 'getpass', side_effect=['account-test','cluster-test-secret','cluster-test-secret']), contextlib.redirect_stdout(io.StringIO()) as out:
                cli.main()
            self.assertIn('test-connection', out.getvalue())
            self.assertEqual([r[0] for r in requests], ['/api/auth/login','/api/clusters','/api/clusters','/api/cli/connect','/api/auth/logout'])
            self.assertTrue(all(r[1] == 'session=test' for r in requests[1:]))
            self.assertEqual(requests[2][2]['name'], 'test-cluster')
        finally:
            server.shutdown()
            server.server_close()
            thread.join()

if __name__ == '__main__':
    unittest.main()
