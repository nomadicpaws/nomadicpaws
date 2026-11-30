from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


OUT = Path("artifacts/Cheetos-Adventures-Christmas-Development-Plan.docx")

BARK = RGBColor(61, 49, 39)
TERRACOTTA = RGBColor(190, 96, 52)
SAGE = RGBColor(111, 132, 101)
SAND = RGBColor(245, 237, 220)
MUTED = RGBColor(112, 100, 84)
WHITE = RGBColor(255, 255, 255)


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_margins(cell, top=100, start=130, bottom=100, end=130):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for margin, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{margin}"))
        if node is None:
            node = OxmlElement(f"w:{margin}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_repeat_table_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def set_font(run, size=11, color=BARK, bold=False, italic=False, name="Aptos"):
    run.font.name = name
    run._element.get_or_add_rPr().rFonts.set(qn("w:ascii"), name)
    run._element.get_or_add_rPr().rFonts.set(qn("w:hAnsi"), name)
    run.font.size = Pt(size)
    run.font.color.rgb = color
    run.bold = bold
    run.italic = italic


def add_heading(doc, text, level=1):
    p = doc.add_paragraph(style=f"Heading {level}")
    p.paragraph_format.keep_with_next = True
    p.add_run(text)
    return p


def add_body(doc, text, bold_lead=None):
    p = doc.add_paragraph()
    if bold_lead and text.startswith(bold_lead):
        lead, rest = text[: len(bold_lead)], text[len(bold_lead) :]
        r = p.add_run(lead)
        set_font(r, bold=True)
        r = p.add_run(rest)
        set_font(r)
    else:
        r = p.add_run(text)
        set_font(r)
    return p


def add_bullet(doc, text, level=0):
    p = doc.add_paragraph(style="List Bullet" if level == 0 else "List Bullet 2")
    r = p.add_run(text)
    set_font(r)
    return p


def add_check(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Inches(0.18)
    p.paragraph_format.first_line_indent = Inches(-0.18)
    p.paragraph_format.space_after = Pt(5)
    r = p.add_run("[ ]  ")
    set_font(r, color=TERRACOTTA, bold=True)
    r = p.add_run(text)
    set_font(r)
    return p


def add_callout(doc, label, text, fill="F5EDDC"):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Inches(0.12)
    p.paragraph_format.right_indent = Inches(0.12)
    p.paragraph_format.space_before = Pt(7)
    p.paragraph_format.space_after = Pt(3)
    p_pr = p._p.get_or_add_pPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), fill)
    p_pr.append(shd)
    r = p.add_run(label.upper())
    set_font(r, size=9, color=TERRACOTTA, bold=True)
    r = p.add_run("\n" + text)
    set_font(r, size=11.5, color=BARK, bold=True)
    p.paragraph_format.space_after = Pt(10)


def add_timeline_table(doc):
    rows = [
        ("September", "Finish Studio and extract Register; gather references in low-energy sessions.", "Studio and Register dependable"),
        ("October", "Build the desktop/browser prototype and first native Android touch build.", "Core Adventure playable"),
        ("November", "Complete art, sound, saving, wildlife, achievement, and family playtests.", "Feature-complete beta"),
        ("Early December", "Run iPhone/iPad TestFlight milestones and fix real-device issues.", "Christmas candidate"),
        ("Christmas", "Deliver private iPad beta with private web backup.", "Gift is playable"),
        ("Jan-Feb 2027", "Broaden testing, prepare store materials, and submit worldwide release.", "Public launch"),
    ]
    table = doc.add_table(rows=1, cols=3)
    table.autofit = False
    widths = [Inches(1.15), Inches(3.9), Inches(1.45)]
    for i, width in enumerate(widths):
        table.columns[i].width = width
    hdr = table.rows[0]
    set_repeat_table_header(hdr)
    for i, title in enumerate(("Window", "Primary work", "Exit condition")):
        cell = hdr.cells[i]
        cell.width = widths[i]
        set_cell_shading(cell, "6F8465")
        set_cell_margins(cell)
        r = cell.paragraphs[0].add_run(title)
        set_font(r, size=10, color=WHITE, bold=True)
    for window, work, exit_condition in rows:
        cells = table.add_row().cells
        for i, value in enumerate((window, work, exit_condition)):
            cells[i].width = widths[i]
            set_cell_margins(cells[i])
            if len(table.rows) % 2 == 1:
                set_cell_shading(cells[i], "FBF7EF")
            r = cells[i].paragraphs[0].add_run(value)
            set_font(r, size=9.5, bold=(i == 0))
    return table


def build():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(0.8)
    section.bottom_margin = Inches(0.75)
    section.left_margin = Inches(1)
    section.right_margin = Inches(1)
    section.header_distance = Inches(0.4)
    section.footer_distance = Inches(0.4)

    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Aptos"
    normal._element.rPr.rFonts.set(qn("w:ascii"), "Aptos")
    normal._element.rPr.rFonts.set(qn("w:hAnsi"), "Aptos")
    normal.font.size = Pt(11)
    normal.font.color.rgb = BARK
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.2

    heading_specs = {
        "Heading 1": (18, TERRACOTTA, 18, 8),
        "Heading 2": (14, SAGE, 14, 6),
        "Heading 3": (12, BARK, 10, 4),
    }
    for name, (size, color, before, after) in heading_specs.items():
        style = styles[name]
        style.font.name = "Aptos Display"
        style._element.rPr.rFonts.set(qn("w:ascii"), "Aptos Display")
        style._element.rPr.rFonts.set(qn("w:hAnsi"), "Aptos Display")
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = color
        style.paragraph_format.space_before = Pt(before)
        style.paragraph_format.space_after = Pt(after)

    for list_style in ("List Bullet", "List Bullet 2"):
        style = styles[list_style]
        style.font.name = "Aptos"
        style.font.size = Pt(11)
        style.font.color.rgb = BARK
        style.paragraph_format.space_after = Pt(4)
        style.paragraph_format.line_spacing = 1.2

    # Quiet running furniture.
    header = section.header.paragraphs[0]
    header.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    r = header.add_run("NOMADIC PAWS  /  INTERNAL WORKING PLAN")
    set_font(r, size=8.5, color=MUTED, bold=True)
    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = footer.add_run("Cheeto's Adventures  |  Christmas 2026")
    set_font(r, size=8.5, color=MUTED)

    # Editorial cover.
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(54)
    p.paragraph_format.space_after = Pt(8)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("A NOMADIC PAWS GAME PLAN")
    set_font(r, size=10, color=TERRACOTTA, bold=True)
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(8)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("Cheeto's Adventures")
    set_font(r, size=30, color=BARK, bold=True, name="Aptos Display")
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(22)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("Christmas Build, Artwork & Testing Plan")
    set_font(r, size=16, color=SAGE, bold=True)
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(34)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("One polished starter Adventure by Christmas; worldwide release after real playtesting.")
    set_font(r, size=11.5, color=MUTED, italic=True)

    add_callout(
        doc,
        "Christmas promise",
        "A complete private iPad beta of \"The Fence Only a Cat Could Use,\" with a private browser version ready as the no-drama backup.",
    )
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(24)
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("Prepared August 2026  •  Internal planning document")
    set_font(r, size=9.5, color=MUTED)

    doc.add_page_break()

    add_heading(doc, "1. Project guardrails", 1)
    add_body(doc, "Studio and Register come first. Game work begins as a protected creative lane once the publishing and mobile-sales workflows are dependable.")
    add_check(doc, "Treat the expanded file “Cheetos-Adventures-Game-Concept (1).md” as the canonical concept document.")
    add_check(doc, "Keep the Christmas build to one Adventure and one environment.")
    add_check(doc, "Target a family-friendly general audience; do not market it as a children-only app.")
    add_check(doc, "Collect no accounts, chat, location, advertising identifiers, or behavioral analytics.")
    add_check(doc, "Save locally first; add private iCloud synchronization without making internet access mandatory.")
    add_check(doc, "Preserve a private browser build as the Christmas fallback and Android access path.")

    add_heading(doc, "Christmas scope: build this", 2)
    for item in (
        "Cheeto movement and low-stakes desert exploration.",
        "A desert trail, cactus garden, fence, road, driveway, and home-side destination.",
        "Cheeto slips beneath the fence, followed by the objective: “Get Human Through Fence.”",
        "A simple route-around/pathfinding puzzle.",
        "Pezzy-style treat energy.",
        "Two or three respectful wildlife discoveries.",
        "The “Human, Leave It!” achievement.",
        "A real photo and short “This Really Happened!” ending.",
        "Sound, pause/resume, reliable local saving, and child-readable controls.",
        "Responsive phone and tablet layouts.",
    ):
        add_check(doc, item)

    add_heading(doc, "Not before Christmas", 2)
    for item in (
        "Multiple Adventures or additional environments",
        "Roamstead world map",
        "Backpack Portal system",
        "Solar Charge system beyond a tiny prototype",
        "Full Field Guide",
        "CEO mini-games",
        "Photo Challenge system",
        "Treat-type variety",
        "Accounts, multiplayer, chat, purchases, ads, or leaderboards",
    ):
        add_bullet(doc, item)

    add_heading(doc, "2. Calendar and protected work lanes", 1)
    add_timeline_table(doc)

    add_heading(doc, "Suggested weekly rhythm", 2)
    add_body(doc, "This is a gentle structure, not a deadline machine. Blocks can be short; consistency matters more than duration.")
    add_check(doc, "Until Studio/Register are stable: two focused Studio/Register blocks each week.")
    add_check(doc, "September: one low-energy artwork/reference-gathering block each week.")
    add_check(doc, "October-November: two game-building blocks plus one artwork/review block each week.")
    add_check(doc, "December: one testing/fix block and one polish/review block each week.")
    add_check(doc, "Keep a five-minute capture habit for ideas, but do not expand Christmas scope from the parking lot.")

    add_heading(doc, "3. Studio and Register completion gate", 1)
    add_heading(doc, "Nomadic Paws Studio", 2)
    for item in (
        "Complete Cloudflare media storage and verify photo/video uploads.",
        "Verify Katie, Trinitie, and CatNana sign-in, remembered sessions, and role-specific screens.",
        "Complete Trail Journal drafting, photos, hero generation, review, links, title/date URL changes, and publishing.",
        "Verify Pinterest image generation, RSS behavior, CSV scheduling, and board selection.",
        "Verify Instagram handoff, media-library access, video overlays, saving, and exports.",
        "Test keyboard behavior, accessibility, tablet/phone layouts, errors, and recovery.",
    ):
        add_check(doc, item)

    add_heading(doc, "Nomadic Paws Register", 2)
    for item in (
        "Extract Register into its own focused app without discarding existing work.",
        "Pair and reconnect the Stripe reader reliably.",
        "Load the correct treat/product catalog and inventory.",
        "Build a cart, adjust quantities, apply tax/discounts, and capture delivery or pickup details.",
        "Run a real low-value payment and verify receipt and Stripe record.",
        "Test canceled payments, reader disconnects, weak cellular service, and retry behavior.",
        "Verify website/event inventory synchronization.",
    ):
        add_check(doc, item)

    add_heading(doc, "4. Artwork and reference gathering", 1)
    add_callout(doc, "Low-energy rule", "Gather references first. Finished game art does not need to exist before the prototype proves the Adventure is fun.", fill="EEF3EB")

    art_sections = {
        "Cheeto character reference": (
            "Clear front, side, three-quarter, and back views",
            "Walking, running, sitting, crouching, sniffing, stretching, and sliding under something",
            "Happy, focused, suspicious, tired, triumphant, and unimpressed expressions",
            "Turquoise harness, backpack, coat markings, tail, paws, and scale references",
        ),
        "Human reference": (
            "Simple silhouette and clothing palette rather than a photo-real portrait",
            "Walking, following, stopping at the fence, rerouting, and affectionate frustration poses",
            "Height/scale reference beside Cheeto",
        ),
        "Desert environment": (
            "Trail surface, washes, rocks, sand, scrub, shadows, and sunrise/sunset color references",
            "Cactus garden and safe wildlife-viewing distances",
            "Fence structure, the cat-sized gap, road route, driveway, and home-side destination",
            "Reference photos of the real location with private details marked not-for-public-use",
        ),
        "Wildlife and props": (
            "Choose only two or three starter wildlife discoveries",
            "Pezzy treat package/shape reference, treat icon, turquoise harness, and backpack",
            "Field Guide card treatment and camera/observation icon",
            "Achievement badge reference for “Human, Leave It!”",
        ),
        "Real-story ending": (
            "Select one hero-quality real Cheeto photo from the original Adventure",
            "Prepare the short all-ages “This Really Happened!” text",
            "Confirm the Trail Journal destination and gentle call-to-read wording",
        ),
        "Audio mood board": (
            "Desert wind, paws on gravel, birds, soft wildlife cues, treat sound, and achievement chime",
            "Warm musical direction that feels adventurous without becoming frantic",
            "Record authentic Cheeto sounds only when available; do not make gathering them a blocker",
        ),
    }
    for title, items in art_sections.items():
        add_heading(doc, title, 2)
        for item in items:
            add_check(doc, item)

    add_heading(doc, "5. Development task list", 1)
    phases = {
        "Phase A — Prototype locally": (
            "Choose Godot and establish one shared project for desktop, browser, Android, iOS, and iPadOS exports.",
            "Block out the environment with placeholder shapes.",
            "Implement Cheeto movement, camera, collision, interactions, and reset/pause.",
            "Prototype the fence reveal and route-around objective.",
            "Confirm the core loop is understandable without reading.",
        ),
        "Phase B — Native Android touch laboratory": (
            "Configure Android export locally on Windows.",
            "Create touch controls with large, comfortable targets.",
            "Give Brother frequent native Android builds for gamer-focused testing.",
            "Capture feedback on movement, puzzle clarity, exploits, pacing, and performance.",
            "Keep Android saves local; do not add accounts merely for testing.",
        ),
        "Phase C — Complete the starter Adventure": (
            "Replace blockout art with the selected visual direction.",
            "Add treats, wildlife observations, achievement, sound, and ending unlock.",
            "Add local saves, recovery after interruption, and a clear restart option.",
            "Create responsive layouts for phones and tablets.",
            "Verify the full Adventure has a beginning, satisfying turn, and clear ending.",
        ),
        "Phase D — Apple milestone builds": (
            "Create a universal iPhone/iPad build.",
            "Test touch, safe areas, rotation policy, audio, haptics, performance, and text scale.",
            "Add optional private iCloud save synchronization with local fallback.",
            "Test install, upgrade, offline play, reinstall/restore, and interrupted sessions.",
            "Deliver the Christmas TestFlight beta and browser backup.",
        ),
        "Phase E — Worldwide release": (
            "Run wider family-friendly playtesting after Christmas.",
            "Complete privacy policy, support page, age rating, rights confirmation, and App Store disclosures.",
            "Prepare icon, screenshots, preview, description, keywords, review notes, and territory availability.",
            "Avoid “for kids” metadata; position it as a warm adventure for curious players of all ages.",
            "Submit, respond to App Review, and target January-February 2027 with March as a comfortable fallback.",
        ),
    }
    for title, items in phases.items():
        add_heading(doc, title, 2)
        for item in items:
            add_check(doc, item)

    add_heading(doc, "6. Testing and build-budget rules", 1)
    add_heading(doc, "Testing ladder", 2)
    for item in (
        "Desktop/editor: unlimited mechanics, level, keyboard/controller, and automated-save testing.",
        "Browser: rapid phone/tablet layout checks and the private Christmas fallback.",
        "Native Android: frequent touch-control and mobile-performance tests without Expo iOS credits.",
        "TestFlight: consolidated iPhone/iPad milestones only.",
    ):
        add_bullet(doc, item)

    add_heading(doc, "Build discipline", 2)
    for item in (
        "Confirm Expo's current allowance before planning each month; free builds do not roll over.",
        "Do not create an Apple build for a single text, color, or spacing fix.",
        "Batch feedback from Katie, Brother, family, and the Christmas tester.",
        "Run local checks and complete an Android touch pass before each Apple milestone.",
        "Reserve at least three iOS builds each month for failures or urgent corrections.",
        "Upgrade Expo only when the remaining native tasks genuinely exceed the monthly allowance and waiting would delay the project.",
    ):
        add_check(doc, item)

    add_heading(doc, "7. Playtest notes to capture", 1)
    for item in (
        "What did the player try before understanding the objective?",
        "Did movement feel delightful or merely functional?",
        "Could the player understand the fence joke without explanation?",
        "Where did the player get lost, bored, or unexpectedly excited?",
        "Which wildlife discovery did they care about most?",
        "Did treats feel helpful, compulsory, confusing, or too frequent?",
        "Did the player discover a shortcut or exploit worth preserving?",
        "Could they stop, return later, and trust their save?",
        "What moment did they immediately want to show someone else?",
    ):
        add_check(doc, item)

    add_callout(
        doc,
        "Definition of Christmas done",
        "The intended player can install or open the game on a tablet, complete the entire fence Adventure without coaching, leave and return without losing progress, and reach a polished real-story ending that feels like a gift—not a technical demo.",
        fill="EEF3EB",
    )

    doc.core_properties.title = "Cheeto's Adventures — Christmas Development Plan"
    doc.core_properties.subject = "Nomadic Paws game development, artwork, testing, and release checklist"
    doc.core_properties.author = "Nomadic Paws Co LLC"
    doc.core_properties.keywords = "Cheeto, game, Christmas, artwork, TestFlight, Android, iPad"
    doc.save(OUT)
    print(OUT.resolve())


if __name__ == "__main__":
    build()
