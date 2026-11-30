from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output" / "pdf" / "nomadic-paws-window-scratcher-safety-care-guide.pdf"
PHOTO = ROOT / "images" / "products" / "scratcher" / "window-cheeto-clean-1200.jpg"
LOGO = ROOT / "apple-touch-icon.png"
OUT.parent.mkdir(parents=True, exist_ok=True)

font_dir = Path("C:/Windows/Fonts")
pdfmetrics.registerFont(TTFont("NPSerif", str(font_dir / "georgia.ttf")))
pdfmetrics.registerFont(TTFont("NPSerifItalic", str(font_dir / "georgiai.ttf")))
pdfmetrics.registerFont(TTFont("NPSans", str(font_dir / "arial.ttf")))
pdfmetrics.registerFont(TTFont("NPSansBold", str(font_dir / "arialbd.ttf")))

CREAM = colors.HexColor("#FDFAF5")
SAND = colors.HexColor("#F4EEE1")
TERRACOTTA = colors.HexColor("#C1734B")
SAGE = colors.HexColor("#8B9A7C")
BARK = colors.HexColor("#3F352A")
SOFT = colors.HexColor("#6B5D4C")
LINE = colors.HexColor("#E7DCC7")
WHITE = colors.white

W, H = letter
M = 0.68 * inch


def paragraph(c, text, x, y_top, width, style):
    p = Paragraph(text, style)
    _, height = p.wrap(width, H)
    p.drawOn(c, x, y_top - height)
    return height


body = ParagraphStyle(
    "Body", fontName="NPSans", fontSize=9.1, leading=13.2,
    textColor=SOFT, alignment=TA_LEFT,
)
small = ParagraphStyle(
    "Small", fontName="NPSans", fontSize=7.6, leading=10.7,
    textColor=SOFT, alignment=TA_LEFT,
)
step_head = ParagraphStyle(
    "StepHead", fontName="NPSansBold", fontSize=9.4, leading=11.5,
    textColor=BARK, alignment=TA_LEFT,
)
step_body = ParagraphStyle(
    "StepBody", fontName="NPSans", fontSize=8.2, leading=11.5,
    textColor=SOFT, alignment=TA_LEFT,
)
center_note = ParagraphStyle(
    "CenterNote", fontName="NPSerifItalic", fontSize=10.5, leading=14.5,
    textColor=BARK, alignment=TA_CENTER,
)


def crop_image(c, image_path, x, y, width, height):
    image = ImageReader(str(image_path))
    iw, ih = image.getSize()
    scale = max(width / iw, height / ih)
    dw, dh = iw * scale, ih * scale
    c.saveState()
    path = c.beginPath()
    path.rect(x, y, width, height)
    c.clipPath(path, stroke=0, fill=0)
    c.drawImage(image, x + (width - dw) / 2, y + (height - dh) / 2,
                width=dw, height=dh, mask="auto")
    c.restoreState()


def footer(c, page):
    c.setStrokeColor(LINE)
    c.setLineWidth(0.6)
    c.line(M, 0.47 * inch, W - M, 0.47 * inch)
    c.setFont("NPSans", 7)
    c.setFillColor(SOFT)
    c.drawString(M, 0.28 * inch, "nomadicpaws.co")
    c.drawCentredString(W / 2, 0.28 * inch, "WINDOW-MOUNTED CAT SCRATCHER")
    c.drawRightString(W - M, 0.28 * inch, str(page))


def page_one(c):
    c.setFillColor(CREAM)
    c.rect(0, 0, W, H, fill=1, stroke=0)

    hero_h = 2.45 * inch
    crop_image(c, PHOTO, 0, H - hero_h, W, hero_h)
    c.setFillColor(colors.Color(0.10, 0.08, 0.06, alpha=0.27))
    c.rect(0, H - hero_h, W, hero_h, fill=1, stroke=0)
    c.setFillColor(WHITE)
    c.setFont("NPSansBold", 7.5)
    c.drawString(M, H - 0.43 * inch, "NOMADIC PAWS  |  PRODUCT CARE")
    c.setFont("NPSerif", 29)
    c.drawString(M, H - 1.02 * inch, "Window Scratcher")
    c.drawString(M, H - 1.43 * inch, "Safety & Care Guide")
    c.setFont("NPSerifItalic", 12)
    c.drawString(M, H - 1.78 * inch, "A secure perch begins with a careful installation.")

    y = H - hero_h - 0.38 * inch
    c.setFillColor(SAGE)
    c.setFont("NPSansBold", 7.4)
    c.drawString(M, y, "READ BEFORE INSTALLATION")
    y -= 0.24 * inch
    c.setFillColor(BARK)
    c.setFont("NPSerif", 20)
    c.drawString(M, y, "Designed for cats. Never for human support.")
    y -= 0.19 * inch
    h = paragraph(
        c,
        "This window-mounted scratcher is intended only as a feline scratcher and perch when installed on suitable clean, smooth glass. It is not a step, seat, handle, climbing aid, child support, or stability device. Never place human weight on the product.",
        M, y, W - 2 * M, body,
    )
    y -= h + 0.22 * inch

    c.setFillColor(TERRACOTTA)
    c.roundRect(M, y - 0.64 * inch, W - 2 * M, 0.64 * inch, 10, fill=1, stroke=0)
    c.setFillColor(WHITE)
    c.setFont("NPSansBold", 10)
    c.drawString(M + 0.22 * inch, y - 0.25 * inch, "THE NON-NEGOTIABLE RULE")
    c.setFont("NPSans", 8.7)
    c.drawString(M + 0.22 * inch, y - 0.46 * inch, "Suction-mounted products can release unexpectedly. Keep people off - every time.")
    y -= 0.94 * inch

    c.setFillColor(BARK)
    c.setFont("NPSerif", 17)
    c.drawString(M, y, "Before your cat uses it")
    y -= 0.22 * inch

    steps = [
        ("01", "Prepare the surface", "Clean and fully dry the glass and every suction cup. Dirt, oils, moisture, texture, and residue reduce suction."),
        ("02", "Install, press, and test", "Install every cup as directed. Press firmly, then test the mounted scratcher gently by hand before allowing feline use."),
        ("03", "Choose a forgiving location", "Keep the landing area clear of people, breakables, sharp objects, heat sources, and other hazards."),
    ]
    col_w = (W - 2 * M - 0.32 * inch) / 3
    for i, (number, title, text) in enumerate(steps):
        x = M + i * (col_w + 0.16 * inch)
        c.setStrokeColor(LINE)
        c.setLineWidth(0.75)
        c.roundRect(x, y - 1.62 * inch, col_w, 1.52 * inch, 9, fill=0, stroke=1)
        c.setFillColor(SAGE if i != 1 else TERRACOTTA)
        c.setFont("NPSerif", 21)
        c.drawString(x + 0.16 * inch, y - 0.40 * inch, number)
        paragraph(c, title, x + 0.16 * inch, y - 0.57 * inch, col_w - 0.32 * inch, step_head)
        paragraph(c, text, x + 0.16 * inch, y - 0.91 * inch, col_w - 0.32 * inch, step_body)

    footer(c, 1)


def page_two(c):
    c.setFillColor(CREAM)
    c.rect(0, 0, W, H, fill=1, stroke=0)
    c.setFillColor(SAGE)
    c.rect(0, H - 0.14 * inch, W, 0.14 * inch, fill=1, stroke=0)

    c.drawImage(str(LOGO), M, H - 1.18 * inch, width=0.73 * inch, height=0.73 * inch, mask="auto")
    c.setFillColor(SAGE)
    c.setFont("NPSansBold", 7.4)
    c.drawString(M + 0.93 * inch, H - 0.55 * inch, "NOMADIC PAWS  |  KEEP FOR REFERENCE")
    c.setFillColor(BARK)
    c.setFont("NPSerif", 24)
    c.drawString(M + 0.93 * inch, H - 0.90 * inch, "A quick check before every perch")
    c.setStrokeColor(LINE)
    c.line(M, H - 1.38 * inch, W - M, H - 1.38 * inch)

    y = H - 1.78 * inch
    c.setFillColor(BARK)
    c.setFont("NPSerif", 18)
    c.drawString(M, y, "The 15-second check")
    y -= 0.26 * inch
    h = paragraph(
        c,
        "Before each use, inspect every suction cup and connection. Apply a gentle pull by hand. If any part lifts, slides, rotates, loosens, or feels unstable, remove your cat and reinstall the unit before use.",
        M, y, W - 2 * M, body,
    )
    y -= h + 0.30 * inch

    c.setFillColor(SAND)
    c.roundRect(M, y - 1.48 * inch, W - 2 * M, 1.48 * inch, 12, fill=1, stroke=0)
    c.setFillColor(TERRACOTTA)
    c.setFont("NPSansBold", 8)
    c.drawString(M + 0.24 * inch, y - 0.29 * inch, "STOP USE AND REINSTALL IF")
    stop_items = [
        "a suction cup lifts, slides, or loses suction",
        "the wood, hardware, rope, or connections show damage",
        "the unit shifts, tilts, or feels unstable",
        "the glass or mounting surface is wet, dirty, textured, or damaged",
    ]
    left_x = M + 0.24 * inch
    right_x = W / 2 + 0.05 * inch
    for i, item in enumerate(stop_items):
        x = left_x if i < 2 else right_x
        row = i if i < 2 else i - 2
        c.setFillColor(TERRACOTTA)
        c.circle(x + 3, y - (0.61 + row * 0.38) * inch, 2.4, fill=1, stroke=0)
        paragraph(c, item, x + 0.13 * inch, y - (0.50 + row * 0.38) * inch,
                  2.55 * inch, step_body)
    y -= 1.84 * inch

    c.setFillColor(BARK)
    c.setFont("NPSerif", 18)
    c.drawString(M, y, "Care that protects the hold")
    y -= 0.30 * inch
    care = [
        ("Clean", "Use a clean, lint-free cloth on the glass and suction cups. Avoid leaving oils or residue on the contact surfaces."),
        ("Dry", "Allow every mounting surface to dry completely before installation or re-seating."),
        ("Inspect", "Check the structure, rope, fasteners, and suction cups routinely. Replace damaged or worn components before reuse."),
        ("Remove", "To remove or reposition the unit, release each suction cup individually by gently lifting its edge. Never pull on the scratcher itself to break the seal."),
        ("Supervise", "Supervise children around the product. This is pet furniture, not play equipment."),
    ]
    for i, (title, text) in enumerate(care):
        row_y = y - i * 0.56 * inch
        c.setFillColor(SAGE)
        c.setFont("NPSansBold", 7.5)
        c.drawString(M, row_y, f"0{i + 1}")
        paragraph(c, title, M + 0.42 * inch, row_y + 0.08 * inch, 1.0 * inch, step_head)
        paragraph(c, text, M + 1.42 * inch, row_y + 0.08 * inch, W - 2 * M - 1.42 * inch, step_body)
        if i < len(care) - 1:
            c.setStrokeColor(LINE)
            c.line(M + 0.42 * inch, row_y - 0.37 * inch, W - M, row_y - 0.37 * inch)

    note_y = 1.34 * inch
    c.setStrokeColor(TERRACOTTA)
    c.setLineWidth(1.1)
    c.line(M + 0.75 * inch, note_y + 0.44 * inch, W - M - 0.75 * inch, note_y + 0.44 * inch)
    paragraph(c, "A secure installation is part of the product - not a one-time task.",
              M + 0.75 * inch, note_y + 0.27 * inch, W - 2 * M - 1.5 * inch, center_note)
    c.setFont("NPSans", 7.2)
    c.setFillColor(SOFT)
    c.drawCentredString(W / 2, note_y - 0.19 * inch,
                        "For feline use only. Retain this guide and follow the complete assembly instructions supplied with the product.")

    footer(c, 2)


def main():
    c = canvas.Canvas(str(OUT), pagesize=letter)
    c.setTitle("Nomadic Paws Window Scratcher Safety & Care Guide")
    c.setAuthor("Nomadic Paws")
    page_one(c)
    c.showPage()
    page_two(c)
    c.save()
    print(OUT)


if __name__ == "__main__":
    main()
