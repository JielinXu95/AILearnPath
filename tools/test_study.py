# Copyright 2026 Jielin Xu
# SPDX-License-Identifier: Apache-2.0
"""Exercise the loopback server without contacting any model."""
import json
import threading
import unittest
from http.client import HTTPConnection
from unittest.mock import patch

import study


class LocalStudyTest(unittest.TestCase):
    def setUp(self):
        server = study.ThreadingHTTPServer(("127.0.0.1", 0), study.Study)
        self.port = server.server_port
        self.origin = f"http://127.0.0.1:{self.port}"
        self.addCleanup(server.server_close)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.shutdown)

    def call(self, path, origin=None):
        conn = HTTPConnection("127.0.0.1", self.port, timeout=5)
        self.addCleanup(conn.close)
        if origin:
            data = {"model": "example", "messages": [{"role": "user", "content": "test"}], "stream": False}
            conn.request("POST", path, json.dumps(data), {"Origin": origin,
                         "Content-Type": "application/json", "Authorization": "Bearer example"})
        else:
            conn.request("GET", path)
        res = conn.getresponse()
        return res.status, res.read()

    def test_paths(self):
        self.assertIn(b'local-tutor', self.call("/")[1])
        for path in study.STATIC:
            self.assertEqual(self.call("/" + path)[0], 200)
        self.assertEqual(self.call("/tools/study.py")[0], 404)

    @patch("study.upstream", return_value=b'{"choices":[{"message":{"content":"OK"}}]}')
    def test_requests(self, mock):
        self.assertEqual(self.call("/tutor/ollama", "https://example.org")[0], 403)
        self.assertEqual(self.call("/tutor/custom", self.origin)[0], 400)
        mock.assert_not_called()
        for path, expected in study.ENDPOINTS.items():
            status, result = self.call(path, self.origin)
            self.assertEqual(status, 200)
            self.assertEqual(json.loads(result)["choices"][0]["message"]["content"], "OK")
            self.assertEqual(mock.call_args.args[0], expected)
            self.assertEqual(mock.call_args.args[2], "Bearer example")


if __name__ == "__main__":
    unittest.main()
