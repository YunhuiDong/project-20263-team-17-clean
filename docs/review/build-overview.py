#!/usr/bin/env python3
"""Generate the project discussion overview from verified LA build outputs."""
import json
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.utils import ImageReader
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image, Table, TableStyle, PageBreak

ROOT = Path(__file__).resolve().parents[2]
R = json.loads((ROOT / 'docs/review/results.json').read_text())
OUT = ROOT / 'output/pdf/foodprint-project-overview.pdf'
OUT.parent.mkdir(parents=True, exist_ok=True)
INK = colors.HexColor('#193E34')
TEAL = colors.HexColor('#147D72')
MUTED = colors.HexColor('#60746B')
PALE = colors.HexColor('#EEF3EB')
styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name='Cover', fontName='Helvetica-Bold', fontSize=30, leading=35, textColor=INK, spaceAfter=14))
styles.add(ParagraphStyle(name='TitleLA', fontName='Helvetica-Bold', fontSize=23, leading=28, textColor=INK, spaceAfter=14))
styles.add(ParagraphStyle(name='BodyLA', fontName='Helvetica', fontSize=11, leading=16, textColor=INK, spaceAfter=10))
styles.add(ParagraphStyle(name='SmallLA', fontName='Helvetica', fontSize=9, leading=13, textColor=MUTED, spaceAfter=8))
styles.add(ParagraphStyle(name='CaptionLA', fontName='Helvetica', fontSize=9, leading=12, textColor=MUTED, spaceBefore=7, spaceAfter=10))
styles.add(ParagraphStyle(name='EyebrowLA', fontName='Helvetica-Bold', fontSize=9, leading=12, textColor=TEAL, spaceAfter=10))
story = []


def p(text, style='BodyLA'):
    story.append(Paragraph(text, styles[style]))


def title(index, text):
    p(f'FOODPRINT / LOS ANGELES / {index:02d}', 'EyebrowLA')
    p(text, 'TitleLA')


def image(file, max_height=330):
    path = ROOT / file
    width, height = ImageReader(str(path)).getSize()
    scale = min(499 / width, max_height / height)
    story.append(Image(str(path), width=width*scale, height=height*scale))


def table(rows, widths=None):
    data = [[Paragraph(str(value), styles['SmallLA']) for value in row] for row in rows]
    t = Table(data, colWidths=widths or [300, 199], hAlign='LEFT', repeatRows=1)
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), PALE), ('LINEBELOW', (0, 0), (-1, 0), .8, TEAL),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'), ('TOPPADDING', (0, 0), (-1, -1), 8),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 8), ('LEFTPADDING', (0, 0), (-1, -1), 8),
        ('LINEBELOW', (0, 1), (-1, -1), .35, colors.HexColor('#DCE4DB')),
    ]))
    story.append(t)
    story.append(Spacer(1, 12))


def percent(value):
    return f'{value*100:.1f}%' if value is not None else 'Not available'


def footer(canvas, doc):
    canvas.setStrokeColor(colors.HexColor('#DCE4DB'))
    canvas.line(48, 40, 547, 40)
    canvas.setFont('Helvetica', 7)
    canvas.setFillColor(MUTED)
    canvas.drawString(48, 27, 'AI-assisted discussion material. Students must author the formal submission.')
    canvas.drawRightString(547, 27, str(doc.page))


p('PROJECT DISCUSSION OVERVIEW', 'EyebrowLA')
p('Foodprint<br/>Walking access across<br/>Los Angeles', 'Cover')
p('Tract-level food-retail accessibility, pedestrian route evidence, and alternatives.', 'BodyLA')
image('output/review/screenshots/overview.png', 335)
p('Implemented interface using the citywide LA dataset. Map data: OpenStreetMap contributors.', 'CaptionLA')
p(f"The study contains <b>{R['tractCount']:,} tract polygons</b>, <b>{R['originCount']:,} representative origins</b>, and <b>{R['storeCount']:,} SNAP-authorized destinations</b>. It covers the municipal City of Los Angeles, including the San Fernando Valley and Harbor area.")
p('This document explains the implementation and computational evidence. It is a working discussion artifact, rather than the student-authored course paper.', 'SmallLA')
story.append(PageBreak())

title(2, 'Research questions and workflow')
p('<b>Primary challenge:</b> reveal the mismatch between direct geographic proximity and modeled walking access. A nearby store can require an indirect route or offer few substitutes.')
p('<b>Reachability challenge:</b> keep tract-level travel-time colors and converging routes readable together. Linked selection and progressively loaded detail support inspection of the computations.')
image('docs/foodprint-flowchart.png', 500)
p('The workflow separates public inputs, graph and access construction, time assumptions, tract aggregation, computational checks, and interactive exploration.', 'CaptionLA')
story.append(PageBreak())

title(3, 'Sources, origins and tract aggregation')
table([
    ['Input / statistic', 'Current build'],
    ['Tract polygons / populated tracts', f"{R['tractCount']:,} / {R['populatedTractCount']:,}"],
    ['Representative origins', f"{R['originCount']:,}"],
    ['Conserved 2020 population weights', f"{R['representedPopulation']:,}"],
    ['Included SNAP retailers', f"{R['storeCount']:,}"],
    ['Population and boundary interpretation', '2020 geographic proxies, not current residents or observed trips'],
])
p('Official Census 2020 tract and populated-block records share one geography vintage. Block internal points define city membership. Up to five spatial representatives per populated tract conserve the assigned population weights; the representative is an actual block internal point, not a surveyed home entrance.')
p('The method calculates each representative origin\'s nearest time and nearby choices before producing a tract summary. Tracts without selected population remain visible as no-data areas. Missing routing access is retained explicitly, rather than removed from population denominators.')
p('The City BOE boundary has an older revision attribute. Border-block populations are assigned by internal-point membership, and clustered origin locations approximate within-tract variation. Display simplification affects polygon rendering, not the original population assignment.', 'SmallLA')
sources = list(R['sources'])
network_source = R.get('meta', {}).get('networkSource')
if network_source and not any(s.get('url') == network_source.get('url') for s in sources):
    sources.append(network_source)
for source in sources:
    p(f"<b>{source.get('name','Source')}</b><br/>{source.get('url','')}", 'SmallLA')
story.append(PageBreak())

title(4, 'Buildings, network access and time')
image('output/review/screenshots/route-detail.png', 345)
p('Local route detail shows available building footprints and distinguished endpoint approaches. An inferred approach is not a field-verified public entrance.', 'CaptionLA')
p('The walking graph respects mapped way and node access restrictions. Newly introduced endpoint approaches are checked against available closed building ways and linear walls. Mapped entrances are preferred; otherwise an inferred perimeter approach or disclosed population-proxy relocation may be used. Unresolved access remains unknown.')
p('<b>Baseline time:</b> route distance, including modeled approaches, divided by 80 metres per minute. The optional control adds 0, 15 or 30 seconds per mapped signal on the chosen route. These are sensitivity assumptions, not locally measured waits, and do not reroute for the fastest time.')
p('Building multipolygon relations, complete side-specific sidewalks, signal phases, current door opening, individual mobility and field trip times are not comprehensively established. Graser (2016), Anciaes and Jones (2016), and Virkler (1998) support the modeling components, not an unmeasured claim of local predictive accuracy.', 'SmallLA')
story.append(PageBreak())

title(5, 'Primary challenge: proximity and network access')
image('output/review/screenshots/comparison.png', 330)
p('The linked comparison matches the direct reference and network route to the same destination. Selecting a mark opens its tract and route context.', 'CaptionLA')
p(f"A reproducible example is <b>{R.get('selectedTractName','the selected tract')}</b>, origin <b>{R.get('selectedOriginId','')}</b>. Its route and access assumptions can be inspected in the website. Detour ratios alone do not establish which building or barrier caused a difference.")
table([['Representative origin', 'Assigned weight', 'Nearest supermarket']]+[[x['id'],f"{x['weight']:,}",f"{x['minutes']:.1f} min" if x['minutes'] is not None else x['status']] for x in R['aggregationRows']], [235,110,154])
p('Nearby-choice counts and the single-store-unavailable scenario expose a separate dimension of access. Counts describe included SNAP destinations, rather than prices, nutritional quality, capacity or stock.', 'SmallLA')
story.append(PageBreak())

title(6, 'Reachability: citywide patterns and budgets')
image('output/review/screenshots/city-map.png', 300)
p('The map displays census tracts. Destination selection adds its modeled catchment; only representative routes are drawn to control overplotting.', 'CaptionLA')
rows=[['Base walking budget', 'Supermarket access', 'Convenience access']]
for row in R['sensitivity']:
    if row['waitSeconds']==0:
        rows.append([f"{row['threshold']} minutes",percent(row['supermarket']['coverage']),percent(row['convenience']['coverage'])])
table(rows,[180,160,159])
p('Access shares use represented 2020 population proxy weights. Any unresolved access remains in the denominator, making reported access a lower bound where unknown weight exists. Sparse alternative and catchment computations cover the 30-minute baseline budget; censored results do not mean that no route exists.', 'SmallLA')
story.append(PageBreak())

title(7, 'Validation, limitations and course handoff')
table([['Check', 'Result']]+R['validationRows'])
b=R.get('benchmark',{})
if b.get('succeeded'):
    p(f"A bounded comparison returned {b['succeeded']} reference routes. The mean absolute difference in modeled time was {b['meanAbsoluteDifferenceMinutes']:.2f} minutes. This is an engine-to-engine difference, not a measured walking-time error. Both engines use OpenStreetMap and can share mapping errors.")
else:
    p('The reference-router comparison did not produce usable responses. Computational checks remain available, but no reference or field accuracy claim is made.')
p('The model does not establish complete public entry, wheelchair suitability, present-day population, actual trip choices, food affordability or nutrition. SNAP categories cover a subset of food retail. Waiting scenarios and the 4.8 km/h baseline need local observation and sensitivity review.')
p('<b>Student completion:</b> supply names and USC emails, independently write the submitted paper and slide narrative, record the student-narrated demonstration, complete genuine individual contribution statements, and add actual route/entrance observations. A field-observation CSV is included without fabricated measurements.')
p('Research basis: Graser (2016); Anciaes and Jones (2016); Virkler (1998); Miotti and Hellweg (2026); Apparicio et al. (2007, 2017). Verified BibTeX and source links are in the repository research folder.', 'SmallLA')
p('Public demonstration: https://dsci-554.github.io/project-20263-team-17/<br/>Code: https://github.com/DSCI-554/project-20263-team-17', 'SmallLA')

doc = SimpleDocTemplate(str(OUT), pagesize=A4, rightMargin=48, leftMargin=48,
                        topMargin=46, bottomMargin=56, title='Foodprint - Los Angeles project discussion', author='Foodprint working material')
doc.build(story, onFirstPage=footer, onLaterPages=footer)
print(OUT)
