"""Compatibility entry point for the common deploy.py typo."""
from pathlib import Path
import runpy

runpy.run_path(str(Path(__file__).with_name('deploy.py')), run_name='__main__')
