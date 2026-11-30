#!/usr/bin/env python3
"""Build the AWS Lambda deployment package for the Fishing Report API.

Output: services/backend/.build/lambda/fishingrpt-api.zip

Zip layout (flat, as Lambda expects for the python3.12 runtime):
    fishingrpt/...          application package (from src/)
    <third-party packages>  Linux x86_64 wheels from pyproject.toml dependencies

Lambda provides boto3 in its runtime, so it is not bundled.
"""

from __future__ import annotations

import shutil
import subprocess
import sys
import tomllib
import zipfile
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
BUILD_DIR = BACKEND / ".build" / "lambda"
PACKAGE_DIR = BUILD_DIR / "package"
ZIP_PATH = BUILD_DIR / "fishingrpt-api.zip"

# Target runtime: AWS Lambda python3.12 on x86_64
PYTHON_VERSION = "3.12"
PLATFORM = "manylinux2014_x86_64"

# Direct upload limit for Lambda zip files
MAX_ZIP_BYTES = 50 * 1024 * 1024


def load_dependencies() -> list[str]:
    pyproject = tomllib.loads((BACKEND / "pyproject.toml").read_text())
    return list(pyproject["project"]["dependencies"])


def install_dependencies(deps: list[str]) -> None:
    """Install Linux x86_64 wheels for the target Lambda runtime into PACKAGE_DIR."""
    subprocess.run(
        [
            sys.executable,
            "-m",
            "pip",
            "install",
            "--quiet",
            "--disable-pip-version-check",
            "--target",
            str(PACKAGE_DIR),
            "--platform",
            PLATFORM,
            "--implementation",
            "cp",
            "--python-version",
            PYTHON_VERSION,
            "--only-binary=:all:",
            "--upgrade",
            *deps,
        ],
        check=True,
    )


def copy_application() -> None:
    shutil.copytree(
        BACKEND / "src" / "fishingrpt",
        PACKAGE_DIR / "fishingrpt",
        ignore=shutil.ignore_patterns("__pycache__", "*.pyc"),
    )


def strip_unneeded() -> None:
    # Console-script wrappers and their shebangs are not used inside Lambda
    shutil.rmtree(PACKAGE_DIR / "bin", ignore_errors=True)
    for cache in PACKAGE_DIR.rglob("__pycache__"):
        shutil.rmtree(cache, ignore_errors=True)


def write_zip() -> int:
    with zipfile.ZipFile(ZIP_PATH, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(PACKAGE_DIR.rglob("*")):
            if path.is_file():
                zf.write(path, path.relative_to(PACKAGE_DIR))
    return ZIP_PATH.stat().st_size


def main() -> int:
    if BUILD_DIR.exists():
        shutil.rmtree(BUILD_DIR)
    PACKAGE_DIR.mkdir(parents=True)

    deps = load_dependencies()
    print(f"Installing {len(deps)} dependency specs for {PLATFORM} / py{PYTHON_VERSION}...")
    install_dependencies(deps)

    copy_application()
    strip_unneeded()

    size = write_zip()
    size_mb = size / (1024 * 1024)
    print(f"Built {ZIP_PATH.relative_to(BACKEND)} ({size_mb:.1f} MB)")

    if size > MAX_ZIP_BYTES:
        print(f"ERROR: package exceeds the {MAX_ZIP_BYTES // (1024 * 1024)} MB direct-upload limit")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
