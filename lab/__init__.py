"""Apricot Climate Lab: data pipeline and methods lab.

One BLAS/OpenMP thread per process. The matrices here are small (about 100 rows), so threads
only add overhead, oversubscribe the CPU when the permutation test runs workers in parallel, and
can change the last bits of results through a different summation order. Set before numpy is
imported anywhere in the package; an explicit environment value still wins.
"""

import os as _os

for _var in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    _os.environ.setdefault(_var, "1")
