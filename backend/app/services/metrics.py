"""Simple usage counters for the admin page (in memory: they start at zero when the server starts).

Lasting numbers (scans, feedback, consultations) are counted from the database instead."""

from __future__ import annotations

import threading
from collections import Counter
from datetime import UTC, datetime


class Metrics:
    def __init__(self) -> None:
        self.started_at = datetime.now(UTC)
        self._counts: Counter[str] = Counter()
        self._lock = threading.Lock()

    def add(self, name: str, amount: int = 1) -> None:
        with self._lock:
            self._counts[name] += amount

    def snapshot(self) -> dict:
        with self._lock:
            counts = dict(sorted(self._counts.items()))
        return {"since": self.started_at.isoformat(timespec="seconds"), "counts": counts}
