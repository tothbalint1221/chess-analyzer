import functools
import threading
from typing import TypeVar

T = TypeVar("T", bound=type)


def synchronized(cls: T) -> T:
    """Runs every public method of the class under one lock per object.

    Request handlers run in a thread pool, and the review worker has its own thread. An object that
    keeps state in this process (the memory and JSON stores, the training sessions) would otherwise
    let one thread change a dict while another reads it or writes it to disk. The lock is reentrant,
    so a method may call another one, or the one it overrides. PostgreSQL needs no lock here: each
    call takes its own connection from the pool."""
    for name, member in list(vars(cls).items()):
        if not name.startswith("_") and callable(member):
            setattr(cls, name, _locked(member))
    original_init = cls.__init__

    @functools.wraps(original_init)
    def __init__(self, *args, **kwargs) -> None:
        if not hasattr(self, "_lock"):
            self._lock = threading.RLock()
        original_init(self, *args, **kwargs)

    cls.__init__ = __init__
    return cls


def _locked(method):
    @functools.wraps(method)
    def call(self, *args, **kwargs):
        with self._lock:
            return method(self, *args, **kwargs)

    return call
