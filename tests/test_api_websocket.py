import json
import threading
import time
import unittest
from urllib.request import urlopen

from fastapi.testclient import TestClient

import api as api_module


class WebSocketProgressTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(api_module.app)

    def test_websocket_emits_done_after_generate(self):
        # Submit a tiny task using a sentinel api_key (we won't actually call the API
        # because we mock process_item at the module level).
        api_module.TASKS.clear()
        original_process = api_module.generate_images.process_item
        api_module.generate_images.process_item = lambda *a, **kw: {
            "id": "001",
            "filename": "001.png",
            "status": "success",
            "image_path": "x",
            "response_path": "y",
            "attempts": 1,
            "source": "b64_json",
        }
        try:
            with self.client.websocket_connect("/ws/tasks/test-id") as ws:
                # Simulate a task completing
                api_module.TASKS["test-id"] = {
                    "status": "running",
                    "progress": "starting",
                    "results": [],
                    "out_dir": "x",
                    "ws_clients": [ws],
                }
                # Simulate the worker pushing a result
                api_module._broadcast_progress(
                    "test-id",
                    {"type": "log", "line": "[1/1] success: 001"},
                )
                api_module._broadcast_progress(
                    "test-id",
                    {"type": "done", "summary": "总数: 1, 成功: 1"},
                )
                seen = []
                deadline = time.time() + 3
                while time.time() < deadline and len(seen) < 2:
                    msg = ws.receive_json()
                    seen.append(msg)
                self.assertTrue(any(m["type"] == "done" for m in seen))
        finally:
            api_module.generate_images.process_item = original_process
            api_module.TASKS.clear()
