"""Is this photo good enough to analyse? Brightness and sharpness checks before trusting the model.

Intuition:
  * brightness = average grey level (0 = black, 255 = white). Very dark or washed-out photos hide the
    colours and spots the model looks for.
  * sharpness = how much the grey level changes between neighbouring pixels ("variance of the
    Laplacian"). A blurry photo has soft edges, so this number is small.
  * leaf fraction = share of pixels with a plant colour. Almost none means there is no leaf in the
    photo (or in the live scan box), so the model is not asked at all.

The limits are NOT guessed: ``python -m cropdoc.research.quality`` measures them on validation photos
(lab and field) and writes ``models/active/quality.json``. Without that file the check is skipped and
the response says ``checked: false``. The same measurement code exists in ml/src/cropdoc/quality.py
(a test keeps both identical).
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image

MEASURE_SIDE = 384  # measure on a fixed size so phone photos and small web photos are comparable


def measure(image: Image.Image) -> dict[str, float]:
    """Brightness (mean grey 0-255), sharpness (variance of the 4-neighbour Laplacian) and leaf fraction."""
    gray = image.convert("L")
    scale = MEASURE_SIDE / max(gray.size)
    if scale < 1:
        gray = gray.resize(
            (max(1, round(gray.width * scale)), max(1, round(gray.height * scale))), Image.Resampling.BILINEAR
        )
    a = np.asarray(gray, dtype=np.float32)
    leaf = leaf_fraction(image)
    if a.shape[0] < 3 or a.shape[1] < 3:
        return {"brightness": float(a.mean()), "sharpness": 0.0, "leaf_fraction": leaf}
    lap = a[1:-1, 2:] + a[1:-1, :-2] + a[2:, 1:-1] + a[:-2, 1:-1] - 4 * a[1:-1, 1:-1]
    return {"brightness": float(a.mean()), "sharpness": float(lap.var()), "leaf_fraction": leaf}


LEAF_SIDE = 128  # a colour share needs far fewer pixels than the sharpness measure


def leaf_fraction(image: Image.Image) -> float:
    """Share of pixels with a plant colour (hue from yellow-green to blue-green, not grey, not black).

    Intuition: a leaf, even a sick or yellowing one, still has green or yellow-green tissue; a wall, a face,
    the sky or bare soil has almost none. Brown is left out on purpose because soil is brown too."""
    rgb = image.convert("RGB")
    scale = LEAF_SIDE / max(rgb.size)
    if scale < 1:
        rgb = rgb.resize(
            (max(1, round(rgb.width * scale)), max(1, round(rgb.height * scale))), Image.Resampling.BILINEAR
        )
    hsv = np.asarray(rgb.convert("HSV"), dtype=np.float32)
    hue = hsv[..., 0] * (360.0 / 255.0)
    plant = (hue >= 40) & (hue <= 170) & (hsv[..., 1] >= 0.2 * 255) & (hsv[..., 2] >= 0.15 * 255)
    return float(plant.mean())


@dataclass
class QualityThresholds:
    """Limits from models/active/quality.json (None = check disabled)."""

    min_brightness: float | None = None
    max_brightness: float | None = None
    min_sharpness: float | None = None
    min_leaf_fraction: float | None = None
    source: str = ""

    @classmethod
    def load(cls, path: Path) -> QualityThresholds:
        if not path.exists():
            return cls()
        data = json.loads(path.read_text(encoding="utf-8"))
        limits = data.get("thresholds", {})
        return cls(
            min_brightness=limits.get("min_brightness"),
            max_brightness=limits.get("max_brightness"),
            min_sharpness=limits.get("min_sharpness"),
            min_leaf_fraction=limits.get("min_leaf_fraction"),
            source=data.get("source", ""),
        )

    @property
    def enabled(self) -> bool:
        limits = (self.min_brightness, self.max_brightness, self.min_sharpness, self.min_leaf_fraction)
        return any(v is not None for v in limits)

    def assess(self, image: Image.Image) -> dict:
        """{'checked', 'ok', 'issues', 'brightness', 'sharpness', 'leaf_fraction'} for the API response.

        Issues: too_dark, too_bright, no_leaf, blurry. The leaf check runs only when the light is fine,
        because a very dark or washed-out photo loses its colours and would look like "no leaf"."""
        if not self.enabled:
            return {"checked": False, "ok": True, "issues": []}
        m = measure(image)
        issues = []
        if self.min_brightness is not None and m["brightness"] < self.min_brightness:
            issues.append("too_dark")
        if self.max_brightness is not None and m["brightness"] > self.max_brightness:
            issues.append("too_bright")
        if not issues and self.min_leaf_fraction is not None and m["leaf_fraction"] < self.min_leaf_fraction:
            issues.append("no_leaf")
        if self.min_sharpness is not None and m["sharpness"] < self.min_sharpness:
            issues.append("blurry")
        return {"checked": True, "ok": not issues, "issues": issues, **{k: round(v, 3) for k, v in m.items()}}
