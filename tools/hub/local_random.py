"""
Random numbers drawn by position: a hash of (seed, keys...) (splitmix64), so a number
depends on where it is drawn, never on how many were drawn before it. Placing a site,
a road or a hole somewhere changes nothing elsewhere (woodland.py, streams.py,
island1_map.py's parks). Vectorised: keys may be numpy arrays (broadcast).
"""

import numpy as np

_GOLDEN = np.uint64(0x9E3779B97F4A7C15)
_M1 = np.uint64(0xBF58476D1CE4E5B9)
_M2 = np.uint64(0x94D049BB133111EB)


def _mix(z):
    """splitmix64's finaliser (uint64 arrays, wrapping)"""
    z = (z ^ (z >> np.uint64(30))) * _M1
    z = (z ^ (z >> np.uint64(27))) * _M2
    return z ^ (z >> np.uint64(31))


def local_uniform(seed, *keys, n=1):
    """n uniforms in [0, 1) per position (keys: ints or int arrays, broadcast together):
    shape keys' + (n,). The same (seed, keys) always give the same numbers"""
    with np.errstate(over="ignore"):
        z = _mix(np.asarray(seed, np.int64).astype(np.uint64) + _GOLDEN)
        for k in keys:
            k = np.asarray(np.round(k), np.int64).astype(np.uint64)
            z = _mix(z ^ (k + _GOLDEN))
        z = np.asarray(z)[..., None] + _GOLDEN * np.arange(1, n + 1, dtype=np.uint64)
        z = _mix(z)
    return (z >> np.uint64(11)).astype(np.float64) * (1.0 / (1 << 53))


def local_rng(seed, *keys):
    """A generator of its own for a position (ints): np.random.default_rng's"""
    return np.random.default_rng([int(seed)] + [int(k) & 0xFFFFFFFF for k in keys])


def scaled_int(u, lo, hi):
    """An integer in [lo, hi) from a uniform u (as rng.integers(lo, hi))"""
    return lo + np.minimum((np.asarray(u) * (hi - lo)).astype(np.int64), hi - lo - 1)
