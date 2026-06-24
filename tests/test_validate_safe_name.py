"""Tests for the path validation helper used by /api/generate."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import generate_images  # noqa: E402


class ValidateSafeNameTests(unittest.TestCase):
    def test_accepts_simple_relative(self) -> None:
        p = generate_images.safe_path("output_webui")
        self.assertEqual(str(p).replace("\\", "/"), "output_webui")

    def test_accepts_nested_relative(self) -> None:
        p = generate_images.safe_path("output_webui/foo/bar")
        self.assertEqual(str(p).replace("\\", "/"), "output_webui/foo/bar")

    def test_accepts_windows_separators(self) -> None:
        p = generate_images.safe_path("output_webui\\foo")
        self.assertEqual(str(p).replace("\\", "/"), "output_webui/foo")

    def test_rejects_parent_traversal(self) -> None:
        with self.assertRaises(ValueError):
            generate_images.safe_path("../etc/passwd")

    def test_rejects_nested_parent_traversal(self) -> None:
        with self.assertRaises(ValueError):
            generate_images.safe_path("output_webui/../../../etc")

    def test_rejects_absolute_posix(self) -> None:
        with self.assertRaises(ValueError):
            generate_images.safe_path("/etc/passwd")

    def test_rejects_absolute_windows(self) -> None:
        with self.assertRaises(ValueError):
            generate_images.safe_path("C:\\Windows\\System32")

    def test_rejects_windows_drive_letter(self) -> None:
        with self.assertRaises(ValueError):
            generate_images.safe_path("D:")

    def test_rejects_reserved_device_name(self) -> None:
        with self.assertRaises(ValueError):
            generate_images.safe_path("CON")
        with self.assertRaises(ValueError):
            generate_images.safe_path("output_webui/COM1")

    def test_rejects_empty(self) -> None:
        with self.assertRaises(ValueError):
            generate_images.safe_path("")
        with self.assertRaises(ValueError):
            generate_images.safe_path("   ")

    def test_rejects_nul_byte(self) -> None:
        with self.assertRaises(ValueError):
            generate_images.safe_path("output\x00webui")


if __name__ == "__main__":
    unittest.main()
