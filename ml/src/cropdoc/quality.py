"""Photo quality measurement for calibration (identical to backend/app/services/quality.py::measure).

Training code must not import backend code, so the small function is duplicated here; a test in
ml/tests checks that both give the same numbers.
"""

from __future__ import annotations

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
