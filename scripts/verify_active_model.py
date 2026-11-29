"""Check the deployed model through the APP's own code path (``make verify-model``).

Why: the research numbers come from the training code. A farmer's photo goes through different code: the
upload checks (``load_clean_image``), the server's resize/crop and the server's thresholds. If the two paths
disagreed (a preprocessing bug), the app would behave worse than reported. This script sends every lab and
real-world TEST photo through the server code exactly as an upload would and compares the results with
``results/field_model/comparison.json``.

Writes ``results/field_model/app_pipeline_check.json``. Test photos are only evaluated, never used to tune.
"""

from __future__ import annotations

import gzip
import io
import json
import sys
import time
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
sys.path.insert(0, str(ROOT / "ml" / "src"))

import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from sklearn.metrics import f1_score  # noqa: E402

from app.services.images import load_clean_image  # noqa: E402
from app.services.inference import InferenceService  # noqa: E402
from cropdoc import paths  # noqa: E402
from cropdoc.data.manifest import absolute  # noqa: E402

MAX_BYTES = 50 * 1024 * 1024  # research photos can be larger than the app's 5 MB upload limit
MAX_PIXELS = 80_000_000


def read_split(name: str) -> pd.DataFrame:
    with gzip.open(paths.SPLITS / f"{name}.csv.gz", "rb") as fh:
        frame = pd.read_csv(io.BytesIO(fh.read()))
    return frame[frame.split == "test"].reset_index(drop=True)


def evaluate(service: InferenceService, frame: pd.DataFrame) -> dict:
    preds, statuses, skipped = [], Counter(), 0
    labels = []
    for row in frame.itertuples():
        try:
            image = load_clean_image(Path(absolute(row.path)).read_bytes(), MAX_BYTES, MAX_PIXELS)
        except Exception:  # noqa: BLE001 - an unreadable file is counted, not hidden
            skipped += 1
            continue
        result = service.predict(image)
        preds.append(result["class_id"])
        labels.append(row.class_id)
        statuses[result["status"]] += 1
    preds_a, labels_a = np.array(preds), np.array(labels)
    present = sorted(set(labels))
    n = len(labels)
    return {
        "n": n,
        "skipped_unreadable": skipped,
        "accuracy": float((preds_a == labels_a).mean()) if n else None,
        "macro_f1": float(f1_score(labels_a, preds_a, labels=present, average="macro", zero_division=0))
        if n
        else None,
        "status_share": {status: count / n for status, count in sorted(statuses.items())},
    }


def main() -> int:
    started = time.time()
    service = InferenceService.load(ROOT / "models" / "active")
    if not service.loaded:
        raise SystemExit(f"model not loaded: {service.reason}")
    comparison = json.loads((ROOT / "results/field_model/comparison.json").read_text(encoding="utf-8"))
    reported = comparison["v2"] if service.version == comparison["candidate_version"] else None
    out = {
        "question": "Does the app's own code path (upload checks, server preprocessing, thresholds) reproduce "
        "the reported test results of the deployed model?",
        "model_version": service.version,
        "lab_test": evaluate(service, read_split("group_aware")),
        "field_test": evaluate(service, read_split("plantdoc_group_aware")),
    }
    if reported:
        for domain in ("lab_test", "field_test"):
            out[domain]["reported_accuracy"] = reported[domain]["accuracy"]
            out[domain]["reported_macro_f1"] = reported[domain]["macro_f1"]
            out[domain]["accuracy_difference_points"] = 100 * (
                out[domain]["accuracy"] - reported[domain]["accuracy"]
            )
            net = reported[domain]["safety_net"]
            out[domain]["reported_status_share"] = {
                "confident": net["confident"]["share"],
                "low_confidence": net["low_confidence"]["share"],
                "not_a_leaf_or_unsupported_crop": net["unsupported"]["share"],
            }
    out["minutes"] = (time.time() - started) / 60
    target = ROOT / "results/field_model/app_pipeline_check.json"
    target.write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(out, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
