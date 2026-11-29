"""Make the README pictures (docs/img) from the end-to-end test screenshots (results/ui).

Run after ``make e2e``: the screenshots come from the real app and model, so the README never shows a mock-up.
Each picture is resized to a fixed width and cut to a maximum height (the top of the page).

    python scripts/readme_images.py
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / "results" / "ui"
OUT = ROOT / "docs" / "img"

# (screenshot, README picture, width in px, maximum height in px)
JOBS = [
    ("live-1440.jpg", "live-desktop.jpg", 1600, 1000),
    ("live-390.jpg", "live-phone.jpg", 520, 1125),
    ("scanner-result-1440.jpg", "scanner-desktop.jpg", 1440, 1924),
    ("history-390.jpg", "history-phone.jpg", 390, 2051),
    ("field-intelligence-1440.jpg", "field-intelligence.jpg", 1200, 3000),
    ("report-card-390.jpg", "report-phone.jpg", 358, 1500),
    ("home-dashboard-390.jpg", "dashboard-phone.jpg", 390, 1500),
    ("assistant-390.jpg", "assistant-phone.jpg", 390, 1500),
]


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    for source, target, width, max_height in JOBS:
        path = SHOTS / source
        if not path.exists():
            print(f"skipped {target}: {path} is missing (run make e2e)")
            continue
        with Image.open(path) as image:
            rgb = image.convert("RGB")
            height = round(rgb.height * width / rgb.width)
            small = rgb.resize((width, height), Image.Resampling.LANCZOS)
            small = small.crop((0, 0, width, min(height, max_height)))
            small.save(OUT / target, "JPEG", quality=82, optimize=True)
            print(f"{target}: {small.size[0]}x{small.size[1]}, {(OUT / target).stat().st_size // 1024} KB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
