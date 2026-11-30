from pathlib import Path
from collections import deque
from PIL import Image, ImageChops, ImageDraw
import numpy as np


ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "artifacts" / "font-library"
OUT = ART / "calligraphr-template"


def evenly_spaced_boxes(count, left, right, top, bottom):
    width = (right - left) / count
    return [
        (round(left + i * width), top, round(left + (i + 1) * width), bottom)
        for i in range(count)
    ]


def boxes_from_centers(centers, left, right, top, bottom):
    boundaries = [left]
    boundaries.extend(round((a + b) / 2) for a, b in zip(centers, centers[1:]))
    boundaries.append(right)
    return [
        (boundaries[i], top, boundaries[i + 1], bottom)
        for i in range(len(centers))
    ]


def threshold_glyph(image, box):
    crop = image.crop(box).convert("RGB")
    pixels = crop.load()
    for y in range(crop.height):
        for x in range(crop.width):
            r, g, b = pixels[x, y]
            # The concept sheets use dark chocolate-brown lettering on cream.
            ink = r < 115 and g < 100 and b < 90
            pixels[x, y] = (0, 0, 0) if ink else (255, 255, 255)
    bbox = ImageChops.invert(crop.convert("L")).getbbox()
    if not bbox:
        raise ValueError(f"No glyph detected in {box}")
    return crop.crop(bbox)


def extract_row_glyphs(image, chars, centers, top, bottom, preserve_all=False):
    """Separate a row by connected ink, assigning each piece to its nearest glyph center."""
    row = np.asarray(image.convert("RGB"))[top:bottom, :, :]
    mask = (row[:, :, 0] < 115) & (row[:, :, 1] < 100) & (row[:, :, 2] < 90)
    visited = np.zeros(mask.shape, dtype=bool)
    components = []
    height, width = mask.shape
    for y, x in zip(*np.nonzero(mask & ~visited)):
        if visited[y, x]:
            continue
        queue = deque([(int(y), int(x))])
        visited[y, x] = True
        points = []
        while queue:
            cy, cx = queue.popleft()
            points.append((cy, cx))
            for ny in range(max(0, cy - 1), min(height, cy + 2)):
                for nx in range(max(0, cx - 1), min(width, cx + 2)):
                    if mask[ny, nx] and not visited[ny, nx]:
                        visited[ny, nx] = True
                        queue.append((ny, nx))
        if len(points) >= 18:
            components.append(points)

    assigned = {char: [] for char in chars}
    for points in components:
        center_x = sum(x for _, x in points) / len(points)
        index = min(range(len(centers)), key=lambda i: abs(center_x - centers[i]))
        # Ignore decorative/header ink that is implausibly far from every glyph center.
        if abs(center_x - centers[index]) < 105:
            assigned[chars[index]].append(points)

    glyphs = {}
    for char, component_group in assigned.items():
        if not component_group:
            raise ValueError(f"No connected ink assigned to {char}")
        if preserve_all or char in {"i", "j"}:
            points = [point for component in component_group for point in component]
        else:
            points = max(component_group, key=len)
        min_y = min(y for y, _ in points)
        max_y = max(y for y, _ in points)
        min_x = min(x for _, x in points)
        max_x = max(x for _, x in points)
        glyph = Image.new("L", (max_x - min_x + 1, max_y - min_y + 1), 255)
        gp = glyph.load()
        for y, x in points:
            gp[x - min_x, y - min_y] = 0
        glyphs[char] = glyph.convert("RGB")
    return glyphs


def collect_letters():
    glyphs = {}
    upper = Image.open(ART / "cheeto-kitty-uppercase-v1.png")
    lower = Image.open(ART / "cheeto-kitty-lowercase-v1.png")
    nums = Image.open(ART / "cheeto-kitty-numbers-punctuation-v1.png")

    upper_rows = [
        ("ABCDEFGHIJ", [113, 270, 421, 560, 698, 842, 997, 1144, 1290, 1450], 265, 470),
        ("KLMNOPQRS", [105, 260, 440, 612, 780, 930, 1085, 1245, 1430], 505, 715),
        ("TUVWXYZ", [180, 385, 570, 765, 965, 1160, 1375], 745, 965),
    ]
    lower_rows = [
        ("abcdefghij", [110, 275, 420, 565, 700, 850, 1015, 1160, 1300, 1445], 255, 475),
        ("klmnopqrs", [110, 260, 440, 610, 780, 930, 1090, 1245, 1425], 500, 725),
        ("tuvwxyz", [190, 385, 570, 760, 960, 1160, 1370], 750, 975),
    ]
    for image, rows in ((upper, upper_rows), (lower, lower_rows)):
        for chars, centers, top, bottom in rows:
            glyphs.update(extract_row_glyphs(image, chars, centers, top, bottom))

    glyphs.update(extract_row_glyphs(nums, "0123456789", [105, 245, 390, 540, 690, 845, 990, 1135, 1285, 1430], 255, 470))

    glyphs.update(extract_row_glyphs(nums, ".,:;!?\'\"", [170, 287, 420, 573, 736, 920, 1105, 1293], 485, 715, preserve_all=True))
    punctuation = {
        "(": (40, 730, 112, 920),
        ")": (105, 730, 178, 920),
        "-": (345, 775, 407, 860),
        "&": (728, 730, 848, 920),
        "@": (850, 730, 970, 920),
    }
    for char, box in punctuation.items():
        glyphs[char] = threshold_glyph(nums, box)
    return glyphs


PAGE_1_ROWS = [
    "!\"&'()",
    ",- .012".replace(" ", ""),
    "3456789:",
    ";?@ABCDE",
    "FGHIJKLM",
    "NOPQRSTU",
    "VWXYZabc",
    "defghijk",
]
PAGE_2_ROWS = ["lmnopq", "rstuvw", "xyz"]


def target_cells(page_number):
    # Coordinates are in the downloaded 1667x2367 PNG, not the resized preview.
    x = [33, 233, 432, 633, 832, 1033, 1232, 1433, 1634]
    if page_number == 1:
        row_tops = [128, 390, 648, 908, 1169, 1429, 1690, 1950]
        rows = PAGE_1_ROWS
    else:
        row_tops = [128, 390, 648]
        rows = PAGE_2_ROWS
    cells = {}
    for row_text, top in zip(rows, row_tops):
        for column, char in enumerate(row_text):
            cells[char] = (x[column], top + 42, x[column + 1], top + 260)
    return cells


def fit_glyph(glyph, box, char=None):
    left, top, right, bottom = box
    max_w = right - left - 34
    max_h = min(128, bottom - top - 28)
    punctuation_limits = {
        ".": (30, 30), ",": (38, 58), ":": (34, 82), ";": (38, 92),
        "!": (42, 122), "?": (72, 122), "'": (24, 48), '"': (62, 48),
        "-": (76, 24), "(": (48, 125), ")": (48, 125),
    }
    if char in punctuation_limits:
        max_w, max_h = punctuation_limits[char]
    scale = min(max_w / glyph.width, max_h / glyph.height)
    size = (max(1, round(glyph.width * scale)), max(1, round(glyph.height * scale)))
    return glyph.resize(size, Image.Resampling.LANCZOS)


def compose_page(page_number, glyphs):
    template = Image.open(OUT / f"Calligraphr-Template_{page_number}.png").convert("RGB")
    draw = ImageDraw.Draw(template)
    for char, box in target_cells(page_number).items():
        fitted = fit_glyph(glyphs[char], box, char)
        left, top, right, bottom = box
        x = left + (right - left - fitted.width) // 2
        if char in {"'", '"'}:
            y = top + 14
        elif char in {":", "-"}:
            y = top + (bottom - top - fitted.height) // 2
        else:
            # Align to a common visual baseline near the bottom helper line.
            y = bottom - fitted.height - 16
        template.paste(fitted, (x, y))
    path = OUT / f"Cheeto-Kitty-Filled-Template_{page_number}.png"
    template.save(path, optimize=True)
    return path


def make_proof(glyphs):
    chars = "!\"&'(),-.0123456789:;?@ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
    thumb_w, thumb_h = 140, 170
    proof = Image.new("RGB", (10 * thumb_w, 8 * thumb_h), "white")
    draw = ImageDraw.Draw(proof)
    for i, char in enumerate(chars):
        x = (i % 10) * thumb_w
        y = (i // 10) * thumb_h
        draw.rectangle((x, y, x + thumb_w - 1, y + thumb_h - 1), outline=(205, 196, 180))
        draw.text((x + 6, y + 5), char, fill="gray")
        fitted = fit_glyph(glyphs[char], (x, y + 22, x + thumb_w, y + thumb_h), char)
        px = x + (thumb_w - fitted.width) // 2
        py = y + thumb_h - fitted.height - 8
        proof.paste(fitted, (px, py))
    path = OUT / "Cheeto-Kitty-Glyph-Proof.png"
    proof.save(path, optimize=True)
    return path


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    all_glyphs = collect_letters()
    expected = set("!\"&'(),-.0123456789:;?@ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz")
    missing = expected - set(all_glyphs)
    if missing:
        raise SystemExit(f"Missing glyphs: {sorted(missing)}")
    outputs = [make_proof(all_glyphs), compose_page(1, all_glyphs), compose_page(2, all_glyphs)]
    for output in outputs:
        print(output)
