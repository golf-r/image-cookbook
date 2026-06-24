"""Tests for the new prompt + output-preset browse endpoints."""
import sys
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import api  # noqa: E402


class BrowseEndpointsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(api.app)

    def test_prompts_endpoint_returns_items(self) -> None:
        r = self.client.get("/api/prompts")
        self.assertEqual(r.status_code, 200)
        data = r.json()
        self.assertIn("items", data)
        # There is at least one prompts.json checked in to the repo
        paths = [item["path"] for item in data["items"]]
        self.assertTrue(any("prompts.json" in p for p in paths), f"no prompts.json in {paths}")

    def test_prompts_endpoint_reports_size(self) -> None:
        r = self.client.get("/api/prompts")
        items = r.json()["items"]
        for item in items:
            self.assertIn("size", item)
            self.assertGreater(item["size"], 0)
            self.assertIn("name", item)
            self.assertIn("dir", item)

    def test_output_presets_are_suggestions_only(self) -> None:
        """The /api/output-presets endpoint is a *suggestion* list shown in
        the UI dropdown. The server does NOT enforce it; any relative path
        is accepted as long as safe_path passes."""
        r = self.client.get("/api/output-presets")
        self.assertEqual(r.status_code, 200)
        items = r.json()["items"]
        # Suggestions are present, but not enforced
        self.assertGreater(len(items), 0)
        for p in items:
            self.assertIn("path", p)

    def test_generate_rejects_traversal_out_dir(self) -> None:
        r = self.client.post(
            "/api/generate",
            json={
                "prompts_path": "prompts.json",
                "out_dir": "../../etc/passwd",
                "endpoint": api.generate_images.DEFAULT_ENDPOINT,
                "model": api.generate_images.DEFAULT_MODEL,
                "api_key": "sk-test",
                "size": api.generate_images.DEFAULT_SIZE,
                "workers": 1,
                "start": 1,
                "limit": None,
                "enable_reference": False,
                "reference_image": None,
            },
        )
        self.assertEqual(r.status_code, 400)
        self.assertIn("out_dir", r.json()["detail"])

    def test_generate_accepts_arbitrary_relative_out_dir(self) -> None:
        """Any CWD-relative path that safe_path accepts must be
        accepted at the API layer (we don't 400 on a brand-new directory)."""
        import uuid as _uuid
        unique = f"output_webui/test-{_uuid.uuid4().hex[:8]}"
        r = self.client.post(
            "/api/generate",
            json={
                "prompts_path": "prompts.json",
                "out_dir": unique,
                "endpoint": api.generate_images.DEFAULT_ENDPOINT,
                "model": api.generate_images.DEFAULT_MODEL,
                "api_key": "sk-test",
                "size": api.generate_images.DEFAULT_SIZE,
                "workers": 1,
                "start": 1,
                "limit": None,
                "enable_reference": False,
                "reference_image": None,
            },
        )
        # /api/generate returns 200 + task_id (the worker may fail later
        # because we don't have a real API key, but the request itself is
        # accepted)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertIn("task_id", r.json())


if __name__ == "__main__":
    unittest.main()
