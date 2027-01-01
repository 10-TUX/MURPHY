"""MURPHY — Zero-dependency in-memory sliding-window rate limiter."""

from __future__ import annotations

from collections import deque
import threading
import time


class SlidingWindowRateLimiter:
    """Thread-safe per-key sliding-window rate limiter with automatic pruning."""

    def __init__(self, window_seconds: int = 60) -> None:
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()
        self._ops = 0

    def allow(self, key: str, limit: int, *, now: float | None = None) -> tuple[bool, int]:
        """Return ``(allowed, retry_after_seconds)`` for ``key`` under ``limit``."""
        if limit <= 0:
            return (True, 0)

        ts = time.monotonic() if now is None else now
        cutoff = ts - self.window_seconds

        with self._lock:
            self._ops += 1
            if self._ops % 256 == 0:
                self._prune(cutoff)

            bucket = self._hits.get(key)
            if bucket is None:
                bucket = deque()
                self._hits[key] = bucket

            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= limit:
                retry_after = max(1, int(self.window_seconds - (ts - bucket[0])) + 1)
                return (False, retry_after)

            bucket.append(ts)
            return (True, 0)

    def _prune(self, cutoff: float) -> None:
        stale_keys = [
            k for k, q in self._hits.items() if not q or q[-1] <= cutoff
        ]
        for k in stale_keys:
            self._hits.pop(k, None)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()
            self._ops = 0
