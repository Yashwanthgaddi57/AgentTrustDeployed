"""Fixed-window rate limits for public and authentication endpoints.

Redis is used when it is reachable so limits are shared between workers. When
Redis is unavailable, an in-process fallback keeps the endpoints protected in
a single process. The fallback is intentionally conservative: a restart clears
the counters, but it never disables the limit.
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict

from agenttrust.core.exceptions import RateLimited
from agenttrust.core.redis_client import try_get_redis

_local: dict[str, list[float]] = defaultdict(list)
_lock = threading.Lock()


def reset_rate_limits() -> None:
    """Clear in-process counters. Used by tests."""
    with _lock:
        _local.clear()


def consume_rate_limit(
    key: str,
    *,
    limit: int,
    window_seconds: int,
    message: str = "Too many requests. Try again later.",
) -> None:
    """Count one event for ``key`` and raise ``RateLimited`` above ``limit``."""
    if limit <= 0:
        return
    bucket_key = f"rate:{key}"

    redis = try_get_redis()
    if redis is not None:
        try:
            count = redis.incr(bucket_key)
            if count == 1:
                redis.expire(bucket_key, window_seconds)
            if int(count) > limit:
                raise RateLimited(message)
            return
        except RateLimited:
            raise
        except Exception:  # pragma: no cover - fallback below
            pass

    now = time.time()
    cutoff = now - window_seconds
    with _lock:
        bucket = _local[bucket_key]
        while bucket and bucket[0] <= cutoff:
            bucket.pop(0)
        if len(bucket) >= limit:
            raise RateLimited(message)
        bucket.append(now)
