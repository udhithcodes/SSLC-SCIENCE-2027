import threading
import time
from typing import Any, Dict, Optional

_lock = threading.Lock()
_store: Dict[str, tuple[float, Any]] = {}


def cache_get(key: str, max_age_seconds: float = 60.0) -> Optional[Any]:
    now = time.monotonic()
    with _lock:
        entry = _store.get(key)
        if not entry:
            return None
        ts, val = entry
        if now - ts > max_age_seconds:
            _store.pop(key, None)
            return None
        return val


def cache_set(key: str, val: Any) -> None:
    with _lock:
        _store[key] = (time.monotonic(), val)


def cache_invalidate(prefix: Optional[str] = None) -> None:
    with _lock:
        if prefix is None:
            _store.clear()
        else:
            for k in list(_store.keys()):
                if k.startswith(prefix):
                    _store.pop(k, None)
