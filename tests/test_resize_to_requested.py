"""Tests for resize_saved_image_if_needed."""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import generate_images  # noqa: E402


def _make_png(path: Path, w: int, h: int) -> None:
    from PIL import Image
    Image.new("RGB", (w, h), color=(127, 127, 127)).save(path, "PNG")


class ResizeTests(unittest.TestCase):
    def test_no_op_when_already_correct(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "x.png"
            _make_png(p, 1024, 1024)
            info = generate_images.resize_saved_image_if_needed(p, "1024x1024")
            self.assertEqual(info["requested"], "1024x1024")
            self.assertEqual(info["actual"], "1024x1024")
            self.assertFalse(info["resized"])
            self.assertTrue(info["aspect_matched"])

    def test_resizes_when_aspect_matches(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "x.png"
            _make_png(p, 1024, 1024)
            info = generate_images.resize_saved_image_if_needed(p, "2048x2048")
            self.assertTrue(info["resized"])
            self.assertTrue(info["aspect_matched"])
            from PIL import Image
            with Image.open(p) as im:
                self.assertEqual(im.size, (2048, 2048))

    def test_resizes_16_9(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "x.png"
            _make_png(p, 1024, 576)  # 16:9
            info = generate_images.resize_saved_image_if_needed(p, "2048x1152")
            self.assertTrue(info["resized"])
            from PIL import Image
            with Image.open(p) as im:
                self.assertEqual(im.size, (2048, 1152))

    def test_does_not_resize_when_aspect_differs(self) -> None:
        """Portrait 1024x1536 vs square 1024x1024: aspect mismatch,
        must NOT distort — actual size is reported back instead."""
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "x.png"
            _make_png(p, 1024, 1536)
            info = generate_images.resize_saved_image_if_needed(p, "1024x1024")
            self.assertFalse(info["resized"])
            self.assertFalse(info["aspect_matched"])
            self.assertEqual(info["actual"], "1024x1536")
            # File untouched
            from PIL import Image
            with Image.open(p) as im:
                self.assertEqual(im.size, (1024, 1536))

    def test_handles_invalid_size_string(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "x.png"
            _make_png(p, 1024, 1024)
            info = generate_images.resize_saved_image_if_needed(p, "garbage")
            self.assertEqual(info["resized"], False)
            self.assertEqual(info["actual"], "garbage")


if __name__ == "__main__":
    unittest.main()
