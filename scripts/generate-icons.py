#!/usr/bin/env python3
"""Generate iOS, Android, and store icons from assets/images/icon.png."""

from __future__ import annotations

import os
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets/images/icon.png"
OUT = ROOT / "resources"


def save_resized(image: Image.Image, path: Path, size: int, opaque: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    resized = image.resize((size, size), Image.Resampling.LANCZOS)
    if opaque:
        background = Image.new("RGB", (size, size), (246, 244, 238))
        if resized.mode == "RGBA":
            background.paste(resized, mask=resized.split()[-1])
        else:
            background.paste(resized)
        background.save(path, "PNG")
    else:
        resized.save(path, "PNG")


def main() -> None:
    image = Image.open(SRC).convert("RGBA")
    OUT.mkdir(parents=True, exist_ok=True)

    save_resized(image, OUT / "icon.png", 1024, opaque=True)
    save_resized(image, OUT / "icon-only.png", 1024, opaque=True)
    save_resized(image, ROOT / "client/public/favicon.png", 192, opaque=True)
    save_resized(image, OUT / "play-store-512.png", 512, opaque=True)
    save_resized(image, OUT / "app-store-1024.png", 1024, opaque=True)

    ios_sizes = {
        "Icon-20.png": 20,
        "Icon-20@2x.png": 40,
        "Icon-20@3x.png": 60,
        "Icon-29.png": 29,
        "Icon-29@2x.png": 58,
        "Icon-29@3x.png": 87,
        "Icon-40.png": 40,
        "Icon-40@2x.png": 80,
        "Icon-40@3x.png": 120,
        "Icon-60@2x.png": 120,
        "Icon-60@3x.png": 180,
        "Icon-76.png": 76,
        "Icon-76@2x.png": 152,
        "Icon-83.5@2x.png": 167,
        "Icon-1024.png": 1024,
    }
    ios_dir = OUT / "ios"
    for name, size in ios_sizes.items():
        save_resized(image, ios_dir / name, size, opaque=True)

    android = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    for folder, size in android.items():
        save_resized(image, OUT / "android" / folder / "ic_launcher.png", size, opaque=True)
        save_resized(image, OUT / "android" / folder / "ic_launcher_round.png", size, opaque=True)
        save_resized(image, OUT / "android" / folder / "ic_launcher_foreground.png", int(size * 1.5), opaque=True)

    print(f"Generated icons from {SRC}")


if __name__ == "__main__":
    main()
