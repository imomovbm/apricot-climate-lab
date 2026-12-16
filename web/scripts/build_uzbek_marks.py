"""Build the small "ACL Uzbek Marks" fonts used for the Uzbek apostrophes.

IBM Plex Sans draws U+02BB (the turned comma in the Uzbek letters o<U+02BB> and g<U+02BB>) and
U+02BC (the tutuq belgisi) as spacing modifier letters 0.6 em wide, so a word such as
"O<U+02BB>zbekiston" shows a visible gap after the O. This script copies
Plex's left and right single quotation mark glyphs (0.27 em) into a tiny font that maps only
U+02BB and U+02BC to them. The app lists this font before IBM Plex Sans with a matching
unicode-range, so every other character still comes from Plex.

The output is a Modified Version under the SIL Open Font License 1.1 and therefore carries
its own name. Run from the repository root after `npm ci` in web/:

    uv run --no-project --with fonttools==4.69.1 --with brotli==1.2.1 \
        python -I web/scripts/build_uzbek_marks.py
"""

from __future__ import annotations

from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

WEB = Path(__file__).resolve().parents[1]
SOURCE = WEB / "node_modules/@fontsource/ibm-plex-sans/files"
OUT = WEB / "src/assets/fonts"
FAMILY = "ACL Uzbek Marks"
WEIGHTS = (400, 500, 600)
MAPPING = {0x02BB: 0x2018, 0x02BC: 0x2019}


def build(weight: int) -> Path:
    font = TTFont(SOURCE / f"ibm-plex-sans-latin-{weight}-normal.woff2")
    best = font.getBestCmap()
    glyphs = {target: best[source] for target, source in MAPPING.items()}

    options = subset.Options()
    options.layout_features = []
    options.name_IDs = ["*"]
    options.notdef_outline = True
    options.flavor = "woff2"
    subsetter = subset.Subsetter(options)
    subsetter.populate(glyphs=sorted(set(glyphs.values())))
    subsetter.subset(font)

    for table in font["cmap"].tables:
        if table.isUnicode():
            table.cmap = dict(glyphs)
    font["cmap"].tables = [t for t in font["cmap"].tables if t.isUnicode()]

    style = {400: "Regular", 500: "Medium", 600: "SemiBold"}[weight]
    names = font["name"]
    for record in list(names.names):
        if record.nameID in (1, 3, 4, 6, 16, 17):
            names.removeNames(nameID=record.nameID)
    names.setName(FAMILY, 1, 3, 1, 0x409)
    names.setName("Regular", 2, 3, 1, 0x409)
    names.setName(f"{FAMILY} {style}", 3, 3, 1, 0x409)
    names.setName(f"{FAMILY} {style}", 4, 3, 1, 0x409)
    names.setName(f"ACLUzbekMarks-{style}", 6, 3, 1, 0x409)
    names.setName(FAMILY, 16, 3, 1, 0x409)
    names.setName(style, 17, 3, 1, 0x409)
    names.setName(
        "Modified from IBM Plex Sans (SIL OFL 1.1): U+02BB and U+02BC drawn with the "
        "single quotation mark glyphs.",
        10,
        3,
        1,
        0x409,
    )

    out = OUT / f"acl-uzbek-marks-{weight}.woff2"
    font.flavor = "woff2"
    font.save(out)
    return out


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for weight in WEIGHTS:
        path = build(weight)
        print(path.relative_to(WEB), path.stat().st_size, "bytes")
    licence = (WEB / "node_modules/@fontsource/ibm-plex-sans/LICENSE").read_text()
    (OUT / "OFL.txt").write_text(licence)


if __name__ == "__main__":
    main()
