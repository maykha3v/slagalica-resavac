"""Keeps training polite: at most 4 cores, lowest priority, so the computer stays usable."""
import os, sys
RADNIKA = 4
for k in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'): os.environ[k] = str(RADNIKA)
def tiho():
    if sys.platform == 'win32':
        import ctypes
        k = ctypes.windll.kernel32
        k.GetCurrentProcess.restype = ctypes.c_void_p
        k.SetPriorityClass.argtypes = [ctypes.c_void_p, ctypes.c_uint]
        k.SetPriorityClass(k.GetCurrentProcess(), 0x40)
    else: os.nice(19)
tiho()
