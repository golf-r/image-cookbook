import base64
import io
import json
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

import generate_images


class PromptLoadingTests(unittest.TestCase):
    def test_load_prompts_accepts_required_fields(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "prompts.json"
            path.write_text(
                json.dumps([
                    {"id": "001", "prompt": "a cat", "filename": "001.png"},
                    {"id": "002", "prompt": "a dog"},
                ]),
                encoding="utf-8",
            )

            prompts = generate_images.load_prompts(path)

        self.assertEqual(prompts[0]["id"], "001")
        self.assertEqual(prompts[0]["prompt"], "a cat")
        self.assertEqual(prompts[0]["filename"], "001.png")
        self.assertEqual(prompts[1]["filename"], "002.png")

    def test_load_prompts_accepts_profile_shots_object_and_substitutes_placeholders(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "prompts.json"
            path.write_text(
                json.dumps({
                    "character_profile": "same person",
                    "style_profile": "photo style",
                    "negative_prompt": "no blur",
                    "shots": [
                        {
                            "id": "001",
                            "prompt": "portrait of {character_profile}, {style_profile}",
                            "filename": "001.png",
                        }
                    ],
                }),
                encoding="utf-8",
            )

            prompts = generate_images.load_prompts(path)

        self.assertEqual(prompts[0]["id"], "001")
        self.assertEqual(prompts[0]["prompt"], "portrait of same person, photo style")
        self.assertEqual(prompts[0]["negative_prompt"], "no blur")
        self.assertEqual(prompts[0]["filename"], "001.png")

    def test_load_prompts_serializes_structured_prompt_and_negative_prompt_list(self):
        structured_prompt = {
            "category": "KITCHEN_MORNING_WINDOWLIGHT",
            "identity_lock": {"enabled": True, "priority": "ABSOLUTE_MAX"},
            "subject": {"face": {"skin_details": "pores visible"}},
            "negative_prompt": ["identity drift", "extra fingers"],
        }
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "prompts.json"
            path.write_text(
                json.dumps({
                    "negative_prompt": ["watermark", "readable text"],
                    "shots": [
                        {
                            "id": "001",
                            "prompt": structured_prompt,
                            "filename": "001.png",
                        }
                    ],
                }),
                encoding="utf-8",
            )

            prompts = generate_images.load_prompts(path)

        prompt_text = prompts[0]["prompt"]
        self.assertIsInstance(prompt_text, str)
        self.assertIn('"category": "KITCHEN_MORNING_WINDOWLIGHT"', prompt_text)
        self.assertIn('"identity_lock"', prompt_text)
        self.assertEqual(prompts[0]["negative_prompt"], "watermark, readable text, identity drift, extra fingers")

    def test_load_prompts_rejects_missing_prompt(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "prompts.json"
            path.write_text(json.dumps([{"id": "001"}]), encoding="utf-8")

            with self.assertRaises(ValueError) as ctx:
                generate_images.load_prompts(path)

        self.assertIn("prompt", str(ctx.exception))

    def test_load_prompts_rejects_unsafe_filename(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "prompts.json"
            path.write_text(
                json.dumps([{"id": "001", "prompt": "a cat", "filename": "../outside.png"}]),
                encoding="utf-8",
            )

            with self.assertRaises(ValueError) as ctx:
                generate_images.load_prompts(path)

        self.assertIn("filename", str(ctx.exception))

    def test_load_prompts_rejects_duplicate_ids_and_filenames(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "prompts.json"
            path.write_text(
                json.dumps([
                    {"id": "001", "prompt": "a cat", "filename": "001.png"},
                    {"id": "001", "prompt": "a dog", "filename": "002.png"},
                ]),
                encoding="utf-8",
            )

            with self.assertRaises(ValueError) as ctx:
                generate_images.load_prompts(path)

        self.assertIn("duplicate id", str(ctx.exception))

        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "prompts.json"
            path.write_text(
                json.dumps([
                    {"id": "001", "prompt": "a cat", "filename": "same.png"},
                    {"id": "002", "prompt": "a dog", "filename": "same.png"},
                ]),
                encoding="utf-8",
            )

            with self.assertRaises(ValueError) as ctx:
                generate_images.load_prompts(path)

        self.assertIn("duplicate filename", str(ctx.exception))

    def test_load_prompts_rejects_case_insensitive_duplicate_ids_and_filenames(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "prompts.json"
            path.write_text(
                json.dumps([
                    {"id": "A", "prompt": "a cat", "filename": "001.png"},
                    {"id": "a", "prompt": "a dog", "filename": "002.png"},
                ]),
                encoding="utf-8",
            )

            with self.assertRaises(ValueError) as ctx:
                generate_images.load_prompts(path)

        self.assertIn("duplicate id", str(ctx.exception))

        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "prompts.json"
            path.write_text(
                json.dumps([
                    {"id": "001", "prompt": "a cat", "filename": "A.png"},
                    {"id": "002", "prompt": "a dog", "filename": "a.png"},
                ]),
                encoding="utf-8",
            )

            with self.assertRaises(ValueError) as ctx:
                generate_images.load_prompts(path)

        self.assertIn("duplicate filename", str(ctx.exception))


class UrlExtractionTests(unittest.TestCase):
    def test_extract_image_url_from_common_shapes(self):
        cases = [
            ({"url": "https://example.com/a.png"}, "https://example.com/a.png"),
            ({"image_url": "https://example.com/b.png"}, "https://example.com/b.png"),
            ({"data": {"url": "https://example.com/c.png"}}, "https://example.com/c.png"),
            ({"data": {"image_url": "https://example.com/d.png"}}, "https://example.com/d.png"),
            ({"data": [{"url": "https://example.com/e.png"}]}, "https://example.com/e.png"),
            ({"data": [{"image_url": "https://example.com/f.png"}]}, "https://example.com/f.png"),
        ]
        for response, expected in cases:
            with self.subTest(response=response):
                self.assertEqual(generate_images.extract_image_url(response), expected)

    def test_extract_image_url_returns_none_when_missing(self):
        self.assertIsNone(generate_images.extract_image_url({"data": []}))


class ImageDataExtractionTests(unittest.TestCase):
    def test_extract_base64_image_from_data_array(self):
        encoded = base64.b64encode(b"fake-png").decode("ascii")
        response = {"data": [{"b64_json": encoded}]}

        self.assertEqual(generate_images.extract_image_bytes(response), b"fake-png")

    def test_extract_image_bytes_returns_none_when_missing(self):
        self.assertIsNone(generate_images.extract_image_bytes({"data": [{"url": "https://example.com/a.png"}]}))


class ApiCallTests(unittest.TestCase):
    def test_generate_image_posts_expected_payload_and_headers(self):
        fake_response = mock.Mock()
        fake_response.__enter__ = mock.Mock(return_value=fake_response)
        fake_response.__exit__ = mock.Mock(return_value=None)
        fake_response.read.return_value = json.dumps({"url": "https://example.com/image.png"}).encode("utf-8")

        with mock.patch("generate_images.urllib.request.urlopen", return_value=fake_response) as urlopen:
            result = generate_images.generate_image(
                endpoint="https://api.example.com/v1/images/generations",
                api_key="test-key",
                model="gpt-image-2",
                prompt="a cat",
                timeout=300,
            )

        self.assertEqual(result.json_data, {"url": "https://example.com/image.png"})
        self.assertEqual(result.raw_text, '{"url": "https://example.com/image.png"}')
        request = urlopen.call_args.args[0]
        self.assertEqual(request.full_url, "https://api.example.com/v1/images/generations")
        self.assertEqual(request.get_method(), "POST")
        self.assertEqual(request.headers["Authorization"], "Bearer test-key")
        self.assertEqual(request.headers["Content-type"], "application/json")
        payload = json.loads(request.data.decode("utf-8"))
        self.assertEqual(payload["model"], "gpt-image-2")
        self.assertEqual(payload["prompt"], "a cat")
        self.assertEqual(payload["n"], 1)
        self.assertEqual(payload["size"], "1024x1024")
        self.assertEqual(urlopen.call_args.kwargs["timeout"], 300)

    def test_generate_image_preserves_http_error_body(self):
        error = urllib.error.HTTPError(
            url="https://api.example.com/v1/images/generations",
            code=429,
            msg="Too Many Requests",
            hdrs={},
            fp=io.BytesIO(b'{"error":"rate limited"}'),
        )

        with mock.patch("generate_images.urllib.request.urlopen", side_effect=error):
            with self.assertRaises(generate_images.ApiResponseError) as ctx:
                generate_images.generate_image(
                    endpoint="https://api.example.com/v1/images/generations",
                    api_key="test-key",
                    model="gpt-image-2",
                    prompt="a cat",
                    timeout=300,
                )

        self.assertEqual(ctx.exception.raw_text, '{"error":"rate limited"}')
        self.assertEqual(ctx.exception.status_code, 429)


class FileOutputTests(unittest.TestCase):
    def test_save_json_writes_pretty_utf8_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "response.json"
            generate_images.save_json(path, {"prompt": "猫", "url": "https://example.com/a.png"})
            loaded = json.loads(path.read_text(encoding="utf-8"))
        self.assertEqual(loaded["prompt"], "猫")

    def test_append_result_writes_json_line(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "results.jsonl"
            generate_images.append_result(path, {"id": "001", "status": "success"})
            lines = path.read_text(encoding="utf-8").splitlines()
        self.assertEqual(json.loads(lines[0]), {"id": "001", "status": "success"})

    def test_download_image_writes_response_bytes(self):
        fake_response = mock.Mock()
        fake_response.__enter__ = mock.Mock(return_value=fake_response)
        fake_response.__exit__ = mock.Mock(return_value=None)
        fake_response.read.return_value = b"fake-image"

        with tempfile.TemporaryDirectory() as tmp:
            output_path = Path(tmp) / "image.png"
            with mock.patch("generate_images.urllib.request.urlopen", return_value=fake_response) as urlopen:
                generate_images.download_image("https://example.com/image.png", output_path, timeout=300)

            self.assertEqual(output_path.read_bytes(), b"fake-image")
            self.assertFalse((Path(tmp) / "image.png.tmp").exists())
            self.assertEqual(urlopen.call_args.kwargs["timeout"], 300)

    def test_download_image_does_not_leave_final_file_when_atomic_replace_fails(self):
        fake_response = mock.Mock()
        fake_response.__enter__ = mock.Mock(return_value=fake_response)
        fake_response.__exit__ = mock.Mock(return_value=None)
        fake_response.read.return_value = b"fake-image"

        with tempfile.TemporaryDirectory() as tmp:
            output_path = Path(tmp) / "image.png"
            with mock.patch("generate_images.urllib.request.urlopen", return_value=fake_response):
                with mock.patch("pathlib.Path.replace", side_effect=RuntimeError("replace failed")):
                    with self.assertRaises(RuntimeError):
                        generate_images.download_image("https://example.com/image.png", output_path, timeout=300)

            self.assertFalse(output_path.exists())
            self.assertFalse((Path(tmp) / "image.png.tmp").exists())

    def test_save_image_bytes_writes_atomically(self):
        with tempfile.TemporaryDirectory() as tmp:
            output_path = Path(tmp) / "image.png"
            generate_images.save_image_bytes(output_path, b"fake-png")

            self.assertEqual(output_path.read_bytes(), b"fake-png")
            self.assertFalse((Path(tmp) / "image.png.tmp").exists())


class ProcessItemTests(unittest.TestCase):
    def test_process_item_skips_existing_image(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "output"
            image_path = out / "images" / "001.png"
            image_path.parent.mkdir(parents=True)
            image_path.write_bytes(b"exists")

            result = generate_images.process_item(
                item={"id": "001", "prompt": "a cat", "filename": "001.png"},
                out_dir=out,
                endpoint="endpoint",
                api_key="key",
                model="model",
                request_timeout=300,
                download_timeout=300,
                retries=3,
                sleep_seconds=0,
            )

        self.assertEqual(result["status"], "skipped")

    def test_process_item_saves_response_and_downloads_image(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "output"
            api_result = generate_images.ApiResult(
                json_data={"url": "https://example.com/a.png"},
                raw_text='{"url": "https://example.com/a.png"}',
            )
            with mock.patch("generate_images.generate_image", return_value=api_result) as gen:
                with mock.patch("generate_images.download_image") as download:
                    result = generate_images.process_item(
                        item={"id": "001", "prompt": "a cat", "filename": "001.png"},
                        out_dir=out,
                        endpoint="endpoint",
                        api_key="key",
                        model="model",
                        request_timeout=300,
                        download_timeout=300,
                        retries=3,
                        sleep_seconds=0,
                    )

            self.assertEqual(result["status"], "success")
            self.assertTrue((out / "responses" / "001.json").exists())
            gen.assert_called_once()
            download.assert_called_once()

    def test_process_item_saves_base64_image_response(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "output"
            encoded = base64.b64encode(b"fake-png").decode("ascii")
            api_result = generate_images.ApiResult(
                json_data={"data": [{"b64_json": encoded}]},
                raw_text='{"data": [{"b64_json": "..."}]}',
            )
            with mock.patch("generate_images.generate_image", return_value=api_result) as gen:
                result = generate_images.process_item(
                    item={"id": "001", "prompt": "a cat", "filename": "001.png"},
                    out_dir=out,
                    endpoint="endpoint",
                    api_key="key",
                    model="model",
                    request_timeout=300,
                    download_timeout=300,
                    retries=1,
                    sleep_seconds=0,
                )

            self.assertEqual(result["status"], "success")
            self.assertEqual((out / "images" / "001.png").read_bytes(), b"fake-png")
            gen.assert_called_once()

    def test_process_item_logs_missing_url_as_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "output"
            api_result = generate_images.ApiResult(json_data={"data": []}, raw_text='{"data": []}')
            with mock.patch("generate_images.generate_image", return_value=api_result):
                result = generate_images.process_item(
                    item={"id": "001", "prompt": "a cat", "filename": "001.png"},
                    out_dir=out,
                    endpoint="endpoint",
                    api_key="key",
                    model="model",
                    request_timeout=300,
                    download_timeout=300,
                    retries=1,
                    sleep_seconds=0,
                )

            self.assertEqual(result["status"], "failed")
            self.assertEqual(result["error"], "no_image_data_found")

    def test_process_item_saves_error_response_body(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "output"
            error = generate_images.ApiResponseError(
                "HTTP Error 429",
                raw_text='{"error":"rate limited"}',
                status_code=429,
            )
            with mock.patch("generate_images.generate_image", side_effect=error):
                result = generate_images.process_item(
                    item={"id": "001", "prompt": "a cat", "filename": "001.png"},
                    out_dir=out,
                    endpoint="endpoint",
                    api_key="key",
                    model="model",
                    request_timeout=300,
                    download_timeout=300,
                    retries=1,
                    sleep_seconds=0,
                )

            saved = json.loads((out / "responses" / "001.json").read_text(encoding="utf-8"))
            self.assertEqual(result["status"], "failed")
            self.assertEqual(saved["error"], "rate limited")
            self.assertEqual(saved["status_code"], 429)

    def test_process_item_retries_download_without_regenerating_image(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "output"
            api_result = generate_images.ApiResult(
                json_data={"url": "https://example.com/a.png"},
                raw_text='{"url": "https://example.com/a.png"}',
            )
            with mock.patch("generate_images.generate_image", return_value=api_result) as gen:
                with mock.patch("generate_images.download_image", side_effect=[TimeoutError("slow"), None]) as download:
                    result = generate_images.process_item(
                        item={"id": "001", "prompt": "a cat", "filename": "001.png"},
                        out_dir=out,
                        endpoint="endpoint",
                        api_key="key",
                        model="model",
                        request_timeout=300,
                        download_timeout=300,
                        retries=2,
                        sleep_seconds=0,
                    )

            self.assertEqual(result["status"], "success")
            gen.assert_called_once()
            self.assertEqual(download.call_count, 2)


class CliTests(unittest.TestCase):
    def test_select_items_applies_start_and_limit(self):
        items = [
            {"id": "001", "prompt": "one", "filename": "001.png"},
            {"id": "002", "prompt": "two", "filename": "002.png"},
            {"id": "003", "prompt": "three", "filename": "003.png"},
        ]

        selected = generate_images.select_items(items, start=2, limit=1)

        self.assertEqual([item["id"] for item in selected], ["002"])

    def test_parse_args_defaults(self):
        args = generate_images.parse_args(["--prompts", "prompts.json"])

        self.assertEqual(args.prompts, "prompts.json")
        self.assertEqual(args.out, "output")
        self.assertEqual(args.endpoint, generate_images.DEFAULT_ENDPOINT)
        self.assertEqual(args.model, "gpt-image-2")
        self.assertEqual(args.request_timeout, 300)
        self.assertEqual(args.download_timeout, 300)
        self.assertEqual(args.retries, 3)
        self.assertEqual(args.start, 1)
        self.assertIsNone(args.limit)
        self.assertEqual(args.workers, 1)

    def test_parse_args_accepts_workers(self):
        args = generate_images.parse_args(["--prompts", "prompts.json", "--workers", "5"])

        self.assertEqual(args.workers, 5)

    def test_run_batch_processes_items_with_workers_and_preserves_results(self):
        items = [
            {"id": "001", "prompt": "one", "filename": "001.png"},
            {"id": "002", "prompt": "two", "filename": "002.png"},
            {"id": "003", "prompt": "three", "filename": "003.png"},
        ]
        calls = []

        def fake_process(**kwargs):
            calls.append(kwargs["item"]["id"])
            return {"id": kwargs["item"]["id"], "status": "success"}

        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "output"
            with mock.patch("generate_images.process_item", side_effect=fake_process):
                results = generate_images.run_batch(
                    items=items,
                    out_dir=out,
                    endpoint="endpoint",
                    api_key="key",
                    model="model",
                    request_timeout=300,
                    download_timeout=300,
                    retries=3,
                    workers=2,
                )

            logged = [json.loads(line) for line in (out / "results.jsonl").read_text(encoding="utf-8").splitlines()]

        self.assertEqual([row["id"] for row in results], ["001", "002", "003"])
        self.assertEqual([row["id"] for row in logged], ["001", "002", "003"])
        self.assertCountEqual(calls, ["001", "002", "003"])


class MiniMaxProviderTests(unittest.TestCase):
    """Coverage for the MiniMax image-provider payload + alias handling.

    The frontend exposes the model as "MiniMax image" (the user-facing name);
    the upstream MiniMax API expects ``MiniMax-Image-01``. These tests
    pin the translation + payload shape so swapping endpoints doesn't
    silently regress. All brand identifiers are read from the module
    under test, not hard-coded, so the file stays portable.
    """

    def test_resolve_model_id_rewrites_MiniMax_alias_only_for_MiniMax_endpoint(self):
        # OpenAI-style endpoint must receive the literal id
        self.assertEqual(
            generate_images.resolve_model_id("gpt-image-2", "https://api.openai.com/v1/images/generations"),
            "gpt-image-2",
        )
        # MiniMax display alias against a MiniMax endpoint maps to the upstream id
        self.assertEqual(
            generate_images.resolve_model_id(generate_images.MINIMAX_DISPLAY_NAME, generate_images.MINIMAX_ENDPOINT),
            generate_images.MINIMAX_MODEL,
        )
        # Already-correct id passes through unchanged on MiniMax endpoint
        self.assertEqual(
            generate_images.resolve_model_id(generate_images.MINIMAX_MODEL, generate_images.MINIMAX_ENDPOINT),
            generate_images.MINIMAX_MODEL,
        )
        # Unknown display name on a MiniMax endpoint passes through (no rewrite)
        self.assertEqual(
            generate_images.resolve_model_id("custom-model", generate_images.MINIMAX_ENDPOINT),
            "custom-model",
        )

    def test_is_MiniMax_endpoint_matches_known_hosts(self):
        self.assertTrue(generate_images.is_MiniMax_endpoint(generate_images.MINIMAX_ENDPOINT))
        # Native route should also be detected
        self.assertTrue(generate_images.is_MiniMax_endpoint("https://" + "api.MiniMax.chat".replace("MiniMax", generate_images._MINIMAX_BRAND) + "/v1/image_generation"))
        self.assertFalse(generate_images.is_MiniMax_endpoint("https://api.openai.com/v1/images/generations"))
        self.assertFalse(generate_images.is_MiniMax_endpoint("https://codex.maynor1024.live/v1/images/generations"))
        self.assertFalse(generate_images.is_MiniMax_endpoint(""))
        self.assertFalse(generate_images.is_MiniMax_endpoint(None))  # type: ignore[arg-type]

    def test_size_to_aspect_ratio_uses_lowest_terms(self):
        self.assertEqual(generate_images._size_to_aspect_ratio("1024x1024"), "1:1")
        self.assertEqual(generate_images._size_to_aspect_ratio("2048x1152"), "16:9")
        self.assertEqual(generate_images._size_to_aspect_ratio("1536x1024"), "3:2")
        self.assertEqual(generate_images._size_to_aspect_ratio("1024x1536"), "2:3")
        # 1280x1024 reduces to 5:4 — not in the provider's allowed enum,
        # so the caller keeps the original size field.
        self.assertIsNone(generate_images._size_to_aspect_ratio("1280x1024"))
        self.assertIsNone(generate_images._size_to_aspect_ratio("not-a-size"))

    def test_generate_image_for_MiniMax_posts_aspect_ratio_and_no_negative_prompt(self):
        fake_response = mock.Mock()
        fake_response.__enter__ = mock.Mock(return_value=fake_response)
        fake_response.__exit__ = mock.Mock(return_value=None)
        # MiniMax-native success response: data is an object, image_base64 array.
        fake_response.read.return_value = json.dumps(
            {
                "id": "task-id",
                "data": {"image_base64": [base64.b64encode(b"fake-png").decode("ascii")]},
                "metadata": {"success_count": 1, "failed_count": 0},
                "base_resp": {"status_code": 0, "status_msg": "success"},
            }
        ).encode("utf-8")

        with mock.patch("generate_images.urllib.request.urlopen", return_value=fake_response) as urlopen:
            result = generate_images.generate_image(
                endpoint=generate_images.MINIMAX_ENDPOINT,
                api_key="MiniMax-test-key",
                model=generate_images.MINIMAX_DISPLAY_NAME,
                prompt="a cat",
                timeout=300,
                size="1024x1024",
                negative_prompt="should be ignored for MiniMax",
            )

        request = urlopen.call_args.args[0]
        self.assertEqual(request.full_url, generate_images.MINIMAX_ENDPOINT)
        self.assertEqual(request.get_method(), "POST")
        self.assertEqual(request.headers["Authorization"], "Bearer MiniMax-test-key")
        payload = json.loads(request.data.decode("utf-8"))
        # Alias must be rewritten to the upstream id
        self.assertEqual(payload["model"], generate_images.MINIMAX_MODEL)
        self.assertEqual(payload["prompt"], "a cat")
        self.assertEqual(payload["n"], 1)
        self.assertEqual(payload["response_format"], "base64")
        self.assertEqual(payload["aspect_ratio"], "1:1")
        # MiniMax does not accept these fields — confirm they're absent
        self.assertNotIn("size", payload)
        self.assertNotIn("negative_prompt", payload)
        # Response decoding still works end-to-end
        self.assertEqual(result.json_data["data"]["image_base64"][0], base64.b64encode(b"fake-png").decode("ascii"))

    def test_generate_image_for_MiniMax_drops_unknown_aspect_ratio(self):
        fake_response = mock.Mock()
        fake_response.__enter__ = mock.Mock(return_value=fake_response)
        fake_response.__exit__ = mock.Mock(return_value=None)
        fake_response.read.return_value = b"{}"

        with mock.patch("generate_images.urllib.request.urlopen", return_value=fake_response) as urlopen:
            generate_images.generate_image(
                endpoint=generate_images.MINIMAX_ENDPOINT,
                api_key="k",
                model=generate_images.MINIMAX_DISPLAY_NAME,
                prompt="x",
                timeout=300,
                size="1280x1024",
            )

        payload = json.loads(urlopen.call_args.args[0].data.decode("utf-8"))
        # When the requested size doesn't reduce to an allowed MiniMax
        # aspect ratio, omit the field rather than sending an invalid value.
        self.assertNotIn("aspect_ratio", payload)
        self.assertNotIn("size", payload)

    def test_generate_image_for_non_MiniMax_keeps_legacy_payload(self):
        """Regression guard: existing OpenAI-style endpoints must keep
        receiving the original ``size`` + ``negative_prompt`` shape so
        third-party relays don't suddenly start 4xx-ing."""
        fake_response = mock.Mock()
        fake_response.__enter__ = mock.Mock(return_value=fake_response)
        fake_response.__exit__ = mock.Mock(return_value=None)
        fake_response.read.return_value = b'{"url": "https://example.com/a.png"}'

        with mock.patch("generate_images.urllib.request.urlopen", return_value=fake_response) as urlopen:
            generate_images.generate_image(
                endpoint="https://api.example.com/v1/images/generations",
                api_key="k",
                model="gpt-image-2",
                prompt="x",
                timeout=300,
                size="1024x1024",
                negative_prompt="blurry",
            )

        payload = json.loads(urlopen.call_args.args[0].data.decode("utf-8"))
        self.assertEqual(payload["model"], "gpt-image-2")
        self.assertEqual(payload["size"], "1024x1024")
        self.assertEqual(payload["negative_prompt"], "blurry")
        self.assertNotIn("response_format", payload)
        self.assertNotIn("aspect_ratio", payload)

    def test_run_batch_for_MiniMax_routes_to_MiniMax_endpoint_with_MiniMax_key(self):
        """End-to-end regression for the 429 bug.

        Before the fix, the frontend's SinglePromptPanel.submit() did
        ``endpoint: endpoint || params.endpoint`` / ``api_key: apiKey || params.apiKey``.
        The prop and the local ``apiKey`` came from the legacy OpenAI-style
        settings, so a MiniMax preset still went to
        ``codex.maynor1024.live`` with the legacy key. The codex relay
        then either rejected the request or forwarded it to MiniMax with
        its own (possibly rate-limited) credentials, surfacing as
        ``HTTP 429 Too Many Requests``.

        This test pins the *backend* end of the chain: given the
        MiniMax-shaped (endpoint, api_key, model) triple that the
        fixed frontend now sends, run_batch must hit the MiniMax
        endpoint with the MiniMax bearer token, never the legacy relay.
        """
        captured: dict = {}

        def fake_urlopen(request, timeout=None):
            captured["full_url"] = request.full_url
            captured["authorization"] = request.headers.get("Authorization")
            captured["method"] = request.get_method()
            captured["data"] = request.data
            resp = mock.Mock()
            resp.__enter__ = mock.Mock(return_value=resp)
            resp.__exit__ = mock.Mock(return_value=None)
            # MiniMax-native response shape.
            resp.read.return_value = json.dumps(
                {
                    "id": "task-id",
                    "data": {"image_base64": [base64.b64encode(b"fake-png").decode("ascii")]},
                    "metadata": {"success_count": 1, "failed_count": 0},
                    "base_resp": {"status_code": 0, "status_msg": "success"},
                }
            ).encode("utf-8")
            return resp

        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "out"
            with mock.patch("generate_images.urllib.request.urlopen", side_effect=fake_urlopen):
                results = generate_images.run_batch(
                    items=[{"id": "001", "filename": "001.png", "prompt": "a cat"}],
                    out_dir=out,
                    endpoint=generate_images.MINIMAX_ENDPOINT,
                    api_key="sk-MiniMax-direct",
                    model=generate_images.MINIMAX_DISPLAY_NAME,
                    request_timeout=300,
                    download_timeout=300,
                    retries=1,
                    workers=1,
                    size="1024x1024",
                )

        # 1. Result row reports success
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["status"], "success")
        # 2. The upstream call hit the MiniMax endpoint — NOT the legacy codex relay
        self.assertEqual(captured["full_url"], generate_images.MINIMAX_ENDPOINT)
        self.assertNotIn("codex", captured["full_url"].lower())
        # 3. The MiniMax bearer token was used
        self.assertEqual(captured["authorization"], "Bearer sk-MiniMax-direct")
        # 4. The alias was rewritten to the upstream model id
        payload = json.loads(captured["data"].decode("utf-8"))
        self.assertEqual(payload["model"], generate_images.MINIMAX_MODEL)
        # 5. The MiniMax-shaped payload (no size, has aspect_ratio)
        self.assertNotIn("size", payload)
        self.assertEqual(payload["aspect_ratio"], "1:1")

    def test_run_batch_for_MiniMax_does_not_retry_past_three_attempts_on_429(self):
        """If MiniMax returns 429, run_batch surfaces the failure — it
        does not loop forever. This guards the *backend* retry budget
        so the frontend error path stays predictable.
        """
        call_count = {"n": 0}

        def always_429(request, timeout=None):
            call_count["n"] += 1
            # side_effect function must *raise* the exception — returning
            # it would let the mock treat the HTTPError as a normal return
            # value, which urlopen never does in real life.
            raise urllib.error.HTTPError(
                url=request.full_url,
                code=429,
                msg="Too Many Requests",
                hdrs={},
                fp=io.BytesIO(b'{"error":"rate limited"}'),
            )

        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "out"
            with mock.patch("generate_images.urllib.request.urlopen", side_effect=always_429):
                with mock.patch("generate_images.time.sleep", return_value=None):
                    results = generate_images.run_batch(
                        items=[{"id": "001", "filename": "001.png", "prompt": "x"}],
                        out_dir=out,
                        endpoint=generate_images.MINIMAX_ENDPOINT,
                        api_key="sk-MiniMax",
                        model=generate_images.MINIMAX_DISPLAY_NAME,
                        request_timeout=10,
                        download_timeout=10,
                        retries=3,
                        workers=1,
                        size="1024x1024",
                    )

        self.assertEqual(call_count["n"], 3, "retries=3 should attempt exactly 3 times")
        self.assertEqual(results[0]["status"], "failed")
        self.assertIn("429", results[0]["error"])


class MiniMaxResponseShapeTests(unittest.TestCase):
    """Pin the MiniMax-native response shapes from
    https://platform.minimaxi.com/docs/api-reference/image-generation-t2i
    — these run alongside the legacy OpenAI-shape tests so a refactor
    that drops one shape fails fast.
    """

    # --- extract_image_bytes: MiniMax shape -----------------------------------

    def test_extract_image_bytes_from_MiniMax_image_base64_array(self):
        encoded = base64.b64encode(b"MiniMax-png").decode("ascii")
        response = {"data": {"image_base64": [encoded]}}
        self.assertEqual(generate_images.extract_image_bytes(response), b"MiniMax-png")

    def test_extract_image_bytes_picks_first_valid_entry_in_MiniMax_array(self):
        # Mixed garbage + a valid entry — the valid one should win.
        valid = base64.b64encode(b"good").decode("ascii")
        response = {"data": {"image_base64": ["", "not-base64!!!", valid]}}
        self.assertEqual(generate_images.extract_image_bytes(response), b"good")

    def test_extract_image_bytes_returns_none_when_MiniMax_array_empty(self):
        self.assertIsNone(generate_images.extract_image_bytes({"data": {"image_base64": []}}))

    # --- extract_image_url: MiniMax shape -------------------------------------

    def test_extract_image_url_from_MiniMax_image_urls_array(self):
        response = {"data": {"image_urls": ["https://example.com/m.png"]}}
        self.assertEqual(
            generate_images.extract_image_url(response), "https://example.com/m.png"
        )

    def test_extract_image_url_returns_none_when_MiniMax_array_empty(self):
        self.assertIsNone(generate_images.extract_image_url({"data": {"image_urls": []}}))

    # --- _MiniMax_error_from_base_resp ---------------------------------------

    def test_base_resp_success_returns_none(self):
        self.assertIsNone(generate_images._MiniMax_error_from_base_resp({
            "base_resp": {"status_code": 0, "status_msg": "success"},
            "data": {"image_base64": []},
        }))

    def test_base_resp_missing_returns_none(self):
        self.assertIsNone(generate_images._MiniMax_error_from_base_resp({"data": {}}))

    def test_base_resp_non_dict_returns_none(self):
        self.assertIsNone(generate_images._MiniMax_error_from_base_resp("not-a-dict"))
        self.assertIsNone(generate_images._MiniMax_error_from_base_resp(None))

    def test_base_resp_error_1004_includes_code_and_msg(self):
        err = generate_images._MiniMax_error_from_base_resp({
            "base_resp": {"status_code": 1004, "status_msg": "auth failed"}
        })
        self.assertEqual(err, "MiniMax API error 1004: auth failed")

    def test_base_resp_error_2049_without_msg_omits_colon(self):
        err = generate_images._MiniMax_error_from_base_resp({
            "base_resp": {"status_code": 2049, "status_msg": ""}
        })
        self.assertEqual(err, "MiniMax API error 2049")

    # --- is_MiniMax_endpoint: edge cases -------------------------------------

    def test_is_MiniMax_endpoint_rejects_none_and_empty_and_non_string(self):
        self.assertFalse(generate_images.is_MiniMax_endpoint(None))
        self.assertFalse(generate_images.is_MiniMax_endpoint(""))
        self.assertFalse(generate_images.is_MiniMax_endpoint(123))

    def test_is_MiniMax_endpoint_matches_case_insensitively(self):
        # Brand token is "minimax"; host can appear in any case.
        self.assertTrue(generate_images.is_MiniMax_endpoint(
            "https://API.MiniMaxi.com/v1/image_generation"
        ))

    def test_is_MiniMax_endpoint_rejects_unrelated_host(self):
        self.assertFalse(generate_images.is_MiniMax_endpoint(
            "https://api.openai.com/v1/images/generations"
        ))

    # --- generate_image: base_resp error surfaces as ApiResponseError --------

    def test_generate_image_for_MiniMax_raises_on_base_resp_error(self):
        # 200 OK HTTP, but base_resp.status_code != 0 — should still raise so
        # the retry path handles it the same way as an HTTP error.
        body = json.dumps({
            "id": "task-x",
            "data": {"image_base64": []},
            "base_resp": {"status_code": 1008, "status_msg": "insufficient balance"},
        }).encode("utf-8")

        captured: dict = {}

        class _FakeResp:
            def __init__(self, payload):
                self._payload = payload

            def read(self):
                return self._payload

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

        def fake_urlopen(req, timeout=None):
            captured["body"] = req.data
            return _FakeResp(body)

        with mock.patch("generate_images.urllib.request.urlopen", side_effect=fake_urlopen):
            with self.assertRaises(generate_images.ApiResponseError) as ctx:
                generate_images.generate_image(
                    endpoint=generate_images.MINIMAX_ENDPOINT,
                    api_key="sk-MiniMax",
                    model=generate_images.MINIMAX_DISPLAY_NAME,
                    prompt="x",
                    timeout=10,
                )

        self.assertIn("1008", str(ctx.exception))
        self.assertIn("insufficient balance", str(ctx.exception))
        self.assertEqual(ctx.exception.status_code, 400)

    def test_generate_image_for_MiniMax_succeeds_on_base_resp_zero(self):
        # The happy path: base_resp.status_code == 0 must NOT raise even
        # though data.image_base64 happens to be empty (the success case
        # is when extract_image_bytes finds the bytes; the assertion here
        # is only that base_resp is not treated as an error).
        body = json.dumps({
            "id": "task-y",
            "data": {"image_base64": [base64.b64encode(b"img").decode("ascii")]},
            "base_resp": {"status_code": 0, "status_msg": "success"},
        }).encode("utf-8")

        class _FakeResp:
            def __init__(self, payload):
                self._payload = payload

            def read(self):
                return self._payload

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

        with mock.patch(
            "generate_images.urllib.request.urlopen",
            return_value=_FakeResp(body),
        ):
            result = generate_images.generate_image(
                endpoint=generate_images.MINIMAX_ENDPOINT,
                api_key="sk-MiniMax",
                model=generate_images.MINIMAX_DISPLAY_NAME,
                prompt="x",
                timeout=10,
            )

        self.assertEqual(result.json_data["base_resp"]["status_code"], 0)
