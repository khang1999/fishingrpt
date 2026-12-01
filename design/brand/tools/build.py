"""Rebuilds the brand SVGs from the supplied raster logo.

    python -m venv /tmp/brandvenv && . /tmp/brandvenv/bin/activate
    pip install pillow numpy potracer cairosvg
    python design/brand/tools/build.py

The supplied SVG is an auto-trace with pixel-stepped polygons, so it is not used. This script
separates the PNG into its four brand colors, smooths each layer slightly (the raster has
faint edge noise), traces it to Bezier curves and writes the variants into design/brand/.
Run it only when the source logo changes; the SVGs it writes are committed.
"""

import json
from typing import Any
from pathlib import Path

import numpy as np
import potrace
from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent
BRAND = HERE.parent
SOURCE = BRAND / "source" / "fishing-report-original.png"

# Colors of the supplied logo
COLORS = {
    "navy": "#043155",  # fish, "FISHING"
    "teal": "#179ba1",  # middle wave
    "dteal": "#3e7c82",  # lowest wave, "REPORT"
    "lteal": "#7ab7b5",  # crescent
}
# The same layers recolored for dark surfaces. Navy would vanish on dark, so it becomes near-white.
REVERSED = {"navy": "#e6f2f2", "teal": "#179ba1", "dteal": "#6fb9bd", "lteal": "#7ab7b5"}

SPLIT_X = 640  # pixel column between the mark and the lettering
SCALE = 3  # trace at 3x for sub-pixel edges
PAD = 20


def _rgb(hex_color: str) -> tuple[int, ...]:
    return tuple(int(hex_color[i : i + 2], 16) for i in (1, 3, 5))


def layers(image: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Per pixel: which brand color it is (0-3) and how much ink (0 white to 1 full color).

    Anti-aliased edges are tints of a color toward white, so each pixel is matched to the color
    whose color-to-white line it lies closest to, not to the nearest pure color (which would
    turn navy edges light teal).
    """
    white = np.array([255.0, 255.0, 255.0])
    residual, coverage = [], []
    for hex_color in COLORS.values():
        color = np.array(_rgb(hex_color), float)
        d = white - color
        t = np.clip(((white - image) @ d) / (d @ d), 0, 1)
        residual.append(np.linalg.norm(image - (white - t[..., None] * d), axis=2))
        coverage.append(t)
    return np.stack(residual).argmin(0), np.max(np.stack(coverage), 0)


def number(v: float) -> str:
    s = f"{v:.1f}".rstrip("0").rstrip(".")
    return "0" if s in ("", "-0") else s


def trace(layer: np.ndarray, x0: int, x1: int, blur: float) -> str:
    part = layer[:, x0:x1]
    img = Image.fromarray((part * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(blur))
    img = img.resize((part.shape[1] * SCALE, part.shape[0] * SCALE), Image.BICUBIC)
    # potracer treats False as ink
    bitmap = potrace.Bitmap(np.asarray(img).astype(float) / 255 <= 0.5)
    curves = bitmap.trace(
        turdsize=SCALE * SCALE * 20,
        turnpolicy=potrace.POTRACE_TURNPOLICY_MINORITY,
        alphamax=1.15,
        opticurve=True,
        opttolerance=2.0,
    )

    def pt(p: Any) -> str:
        return f"{number(p.x / SCALE + x0)} {number(p.y / SCALE)}"

    out: list[str] = []
    for curve in curves:
        out.append("M" + pt(curve.start_point))
        for seg in curve.segments:
            if seg.is_corner:
                out.append("L" + pt(seg.c) + "L" + pt(seg.end_point))
            else:
                out.append("C" + pt(seg.c1) + " " + pt(seg.c2) + " " + pt(seg.end_point))
        out.append("Z")
    return "".join(out)


def svg(viewbox: tuple[float, ...], body: str, label: str | None) -> str:
    x, y, w, h = (number(v) for v in viewbox)
    aria = f' role="img" aria-label="{label}"' if label else ' aria-hidden="true"'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {w} {h}"{aria}>{body}</svg>\n'


def main() -> None:
    image = np.asarray(Image.open(SOURCE).convert("RGB")).astype(float)
    label, ink = layers(image)
    height, width = ink.shape
    parts = {"mark": (0, SPLIT_X, 1.6), "text": (SPLIT_X, width, 0.8)}

    paths: dict[tuple[str, str], str] = {}
    bounds: dict[str, list[int]] = {}
    for part, (x0, x1, blur) in parts.items():
        ys, xs = np.where(ink[:, x0:x1] > 0.5)
        bounds[part] = [int(xs.min()) + x0, int(xs.max()) + x0, int(ys.min()), int(ys.max())]
        for i, name in enumerate(COLORS):
            layer = ink * (label == i)
            if (layer[:, x0:x1] > 0.5).sum() >= 200:
                paths[(part, name)] = trace(layer, x0, x1, blur)

    def draw(part: str, palette: dict[str, str] | str) -> str:
        return "".join(
            f'<path fill="{palette if isinstance(palette, str) else palette[name]}" d="{d}"/>'
            for (p, name), d in paths.items()
            if p == part
        )

    mx0, mx1, my0, my1 = bounds["mark"]
    tx1 = bounds["text"][1]
    mark_box = (mx0 - PAD, my0 - PAD, mx1 - mx0 + 2 * PAD, my1 - my0 + 2 * PAD)
    full_box = (mx0 - PAD, my0 - PAD, tx1 - mx0 + 2 * PAD, my1 - my0 + 2 * PAD)

    label_text = "Fishing Report"
    files = {
        "mark.svg": svg(mark_box, draw("mark", COLORS), label_text),
        "mark-reversed.svg": svg(mark_box, draw("mark", REVERSED), label_text),
        # One color, taken from the surrounding text color
        "mark-mono.svg": svg(mark_box, draw("mark", "currentColor"), label_text),
        "logo-horizontal.svg": svg(full_box, draw("mark", COLORS) + draw("text", COLORS), label_text),
        "logo-horizontal-reversed.svg": svg(
            full_box, draw("mark", REVERSED) + draw("text", REVERSED), label_text
        ),
        "icon.svg": icon(paths, mark_box, bounds),
    }
    for name, content in files.items():
        (BRAND / name).write_text(content)
        print(f"{name}: {len(content) / 1024:.1f} KB")
    write_module(paths, mark_box, full_box, bounds)


def write_module(
    paths: dict[tuple[str, str], str],
    mark_box: tuple[float, ...],
    full_box: tuple[float, ...],
    bounds: dict[str, list[int]],
) -> None:
    """The same shapes as TypeScript, so the site and the image generator draw the real logo."""
    layers_ts = {
        part: {name: d for (p, name), d in paths.items() if p == part} for part in ("mark", "text")
    }
    box = lambda b: "[" + ", ".join(number(v) for v in b) + "]"  # noqa: E731
    out = [
        "// Generated by design/brand/tools/build.py from the supplied logo. Do not edit.",
        "",
        "export type LogoLayer = keyof typeof LOGO_COLORS;",
        "",
        "/** Logo colors; the site recolors them per theme (see --logo-* in globals.css). */",
        "export const LOGO_COLORS = " + json.dumps(COLORS, indent=2) + " as const;",
        "",
        "/** SVG viewBox as [x, y, width, height]. */",
        f"export const MARK_BOX = {box(mark_box)} as const;",
        f"export const LOGO_BOX = {box(full_box)} as const;",
        "/** Extent of the artwork in logo units: [left, right, top, bottom]. */",
        f"export const MARK_BOUNDS = {box(bounds['mark'])} as const;",
        "",
        "export const MARK_LAYERS: Record<LogoLayer, string> = " + json.dumps(layers_ts["mark"], indent=2) + ";",
        "",
        "export const TEXT_LAYERS: Partial<Record<LogoLayer, string>> = "
        + json.dumps(layers_ts["text"], indent=2)
        + ";",
        "",
    ]
    target = BRAND.parent.parent / "apps" / "web" / "components" / "brand" / "logo-paths.ts"
    target.write_text("\n".join(out))
    print(f"{target.relative_to(BRAND.parent.parent)}")


def icon(paths: dict[tuple[str, str], str], mark_box: tuple[float, ...], bounds: dict[str, list[int]]) -> str:
    """App icon: the fish and two waves, reversed, on a navy tile.

    The crescent is dropped and the mark cropped to the fish and waves, so it can be larger and
    still read at 32 px; below that no version of this logo is more than a colored shape.
    """
    x0, x1, _, y1 = bounds["mark"]
    fish_top = 215  # top of the fish's dorsal fin in the source image
    crop_w, crop_h = x1 - x0, y1 - fish_top
    size = 100
    scale = 80 / crop_w
    tx = (size - crop_w * scale) / 2 - x0 * scale
    ty = (size - crop_h * scale) / 2 - fish_top * scale
    tile = {"navy": "#e6f2f2", "teal": "#21b0b6", "dteal": "#7ab7b5"}
    body = f'<rect width="{size}" height="{size}" rx="22" fill="#043155"/>'
    body += f'<g transform="translate({number(tx)} {number(ty)}) scale({scale:.4f})">'
    body += "".join(
        f'<path fill="{tile[name]}" d="{d}"/>' for (part, name), d in paths.items() if part == "mark" and name in tile
    )
    body += "</g>"
    return svg((0, 0, size, size), body, "Fishing Report")


if __name__ == "__main__":
    main()
