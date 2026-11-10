#!/usr/bin/env python3
"""Render NYC source facts, computed evidence, and student writing questions."""
import json
from html import escape
from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.utils import ImageReader
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image, Table, TableStyle, PageBreak
from PIL import Image as PillowImage

ROOT = Path(__file__).resolve().parents[3]
R = json.loads((ROOT / 'docs/nyc/review/results.json').read_text())
OUT = ROOT / 'output/pdf/foodprint-nyc-evidence.pdf'
OUT.parent.mkdir(parents=True, exist_ok=True)
INK, TEAL, MUTED, PALE = [colors.HexColor(x) for x in ['#193E34', '#147D72', '#60746B', '#EEF3EB']]
styles = getSampleStyleSheet()
for name, font, size, leading, color in [
    ('CoverNYC', 'Helvetica-Bold', 30, 35, INK), ('TitleNYC', 'Helvetica-Bold', 23, 28, INK),
    ('BodyNYC', 'Helvetica', 10.5, 15.5, INK), ('SmallNYC', 'Helvetica', 8.7, 12.5, MUTED),
    ('CaptionNYC', 'Helvetica', 8.7, 12, MUTED), ('EyebrowNYC', 'Helvetica-Bold', 9, 12, TEAL),
    ('PromptNYC', 'Helvetica-Oblique', 10, 15, TEAL)]:
    styles.add(ParagraphStyle(name=name, fontName=font, fontSize=size, leading=leading,
                              textColor=color, spaceAfter=10, splitLongWords=True))
story = []


def p(text, style='BodyNYC'):
    story.append(Paragraph(text, styles[style]))


def title(index, text):
    p(f'FOODPRINT / NEW YORK CITY / {index:02d}', 'EyebrowNYC')
    p(text, 'TitleNYC')


def image(name, max_height=310):
    path = ROOT / name if '/' in name else ROOT / 'output/nyc/screenshots' / f'{name}.png'
    width, height = ImageReader(str(path)).getSize()
    scale = min(499 / width, max_height / height)
    story.append(Image(str(path), width=width * scale, height=height * scale))
    story.append(Spacer(1, 7))


def table(rows, widths=None, size='SmallNYC', padding=7):
    cells = [[Paragraph(escape(str(value)), styles[size]) for value in row] for row in rows]
    t = Table(cells, colWidths=widths or [300, 199], hAlign='LEFT', repeatRows=1)
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), PALE), ('LINEBELOW', (0, 0), (-1, 0), .8, TEAL),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'), ('TOPPADDING', (0, 0), (-1, -1), padding),
        ('BOTTOMPADDING', (0, 0), (-1, -1), padding), ('LEFTPADDING', (0, 0), (-1, -1), 7),
        ('LINEBELOW', (0, 1), (-1, -1), .35, colors.HexColor('#DCE4DB'))]))
    story.extend([t, Spacer(1, 10)])


def percent(value):
    return f'{value * 100:.1f}%' if isinstance(value, (int, float)) else 'Not assessed'


def number(value):
    return f'{value:,}' if isinstance(value, (int, float)) else str(value or 'Not available')


def prompt(text):
    p(f'Writing question: {text}', 'PromptNYC')


def footer(canvas, doc):
    canvas.setStrokeColor(colors.HexColor('#DCE4DB'))
    canvas.line(48, 40, 547, 40)
    canvas.setFont('Helvetica', 7)
    canvas.setFillColor(MUTED)
    canvas.drawString(48, 27, 'Foodprint / NYC research evidence and writing framework')
    canvas.drawRightString(547, 27, str(doc.page))


sources = list(R.get('sources', R['meta'].get('sources', [])))
network_source = R['meta'].get('networkSource')
if network_source and not any(s.get('url') == network_source.get('url') for s in sources):
    sources.append(network_source)
boroughs = R.get('boroughRows', [])
case = R.get('selectedCase', {})
methods = R.get('methodSummary')
if not methods:
    raise ValueError('A current computed methodSummary is required for this revision.')
if len(boroughs) != 5:
    raise ValueError('Five actual frozen borough summaries are required.')
if not case or not R.get('selectedOriginId'):
    raise ValueError('A selected actual origin and route case are required.')

p('RESEARCH EVIDENCE AND WRITING FRAMEWORK', 'EyebrowNYC')
p('Foodprint<br/>Walking access across<br/>New York City', 'CoverNYC')
image('overview', 290)
p('Local implementation. Map data: OpenStreetMap contributors.', 'CaptionNYC')
table([['Frozen build facts', 'Count'],
       ['Census tract polygons / representative origins', f"{R['tractCount']:,} / {R['originCount']:,}"],
       ['Represented 2020 population / SNAP destinations', f"{R['representedPopulation']:,} / {R['storeCount']:,}"]])
p('Preparation note: Supporting facts, figures, and writing questions. This material is not the formal student-authored paper, slide narrative, or narration script. Names, individual contributions, and field measurements are not supplied.', 'SmallNYC')
prompt('What does walking access mean in this project, and which question will your own report answer?')
story.append(PageBreak())

title(2, 'Study scope and source record')
table([['Dataset decision', 'Recorded scope'],
       ['Geography', 'Bronx, Brooklyn, Manhattan, Queens, and Staten Island'],
       ['Tracts / populated tracts', f"{R['tractCount']:,} / {R['populatedTractCount']:,}"],
       ['Population', f"{R['representedPopulation']:,} assigned 2020 Census population weights"],
       ['Destination groups', 'Supermarket + Super Store; Convenience Store only'],
       ['Retailer scope limit', 'USDA Grocery Store and other categories excluded. The comparison does not represent all bodegas or all food retailers.'],
       ['Boundary buffer / distance projection', '3 km destination buffer; EPSG:32618 (UTM zone 18N)']], [190, 309])
for source in sources:
    name = escape(source.get('name', source.get('title', 'Source')))
    url = escape(source.get('url', source.get('dataUrl', '')))
    p(f'<b>{name}</b><br/>{url}', 'SmallNYC')
prompt('How could category exclusions, source dates, and destinations beyond the city border affect your interpretation?')
story.append(PageBreak())

title(3, 'Workflow, time model and aggregation')
table([['Stage', 'Input or calculation'],
       ['1. Public inputs', 'Matching 2020 Census geography and population; selected USDA retailer classes; OSM network; official NYC building/garage geometry.'],
       ['2. Weighted origins', 'Up to five actual block-point representatives per populated tract; assign all block population to clusters.'],
       ['3. Graph and access', 'Mapped walking permissions and barriers; geometry checks for new endpoint approaches; retain rejected links as evidence.'],
       ['4. Routes and times', 'Shortest-distance route plus accepted approaches; baseline speed and explicit signal-wait scenarios.'],
       ['5. Tract summaries', 'Weighted nearest times, within-budget access and alternatives; keep unknown, disconnected, and censored states separate.'],
       ['6. Linked exploration', 'Tract map, matched direct/network plot, paired borough comparison, destination catchments, and local route detail.']], [130, 369], padding=5)
p('Walking represents local food-store access. The 4.8 km/h baseline is a transparent speed assumption, not a NYC-calibrated prediction. The default 15-minute budget is an exploratory scenario; the 10/20/30-minute results test its sensitivity.', 'SmallNYC')
p('<b>Baseline time:</b> t(i,s) = L(i,s) / 80, with distance L in metres and time in minutes. L includes the mapped network path and accepted modeled endpoint approaches.')
p('<b>Signal scenario:</b> t(i,s,w) = L(i,s) / 80 + n(i,s) x w / 60, where n is the mapped signal count and w is 0, 15, or 30 seconds. The scenario keeps the base shortest-distance route.')
p('<b>Tract summary:</b> sum of assigned origin weights x nearest-origin time, divided by represented tract weight. A complete mean requires a value for every weighted origin. Access share sums weights with a qualifying route within the selected budget; unresolved weight stays in the denominator.')
p('Origins are actual populated-block internal points selected through spatial clustering. All block population is assigned to clusters. These geographic proxies are not surveyed home entrances or observed trips. Buildings constrain new endpoint approaches; existing mapped walking topology is retained. Relocated-origin timing starts at the access proxy; the original-to-proxy shift is not added as a traversable walk.', 'SmallNYC')
prompt('Why is the weighted mean of several origin-level estimates more informative than one route from a tract centroid? What variation still remains hidden?')
story.append(PageBreak())

title(4, 'Buildings and rejected access shortcuts')
building_figure = 'output/nyc/figures/building-access-evidence.png'
image(building_figure, 330)
p('The official building footprint intersects the actual rejected nearest-node candidate (red dashed). The accepted modeled endpoint approach is orange. Both start at the same unshifted population proxy. This is endpoint evidence rather than an attribution of the whole-route detour.', 'CaptionNYC')
case = {**case, 'directDistanceM': case.get('directDistanceM', case['directMinutes'] * 80 if isinstance(case.get('directMinutes'), (int, float)) else None)}
case_rows = [['Selected modeled route', 'Recorded value'],
             ['Tract / origin', f"{R.get('selectedTractId', '')} / {R.get('selectedOriginId', '')}"],
             ['Destination ID', R.get('selectedStoreId', '')],
             ['Whole-trip time / matched direct baseline', f"{case['minutes']:.3f} / {case['directMinutes']:.3f} min"],
             ['Modeled / matched direct distance', f"{case['distanceM']:.2f} / {case['directDistanceM']:.2f} m"]]
table(case_rows, [190, 309], padding=5)
p('Inside the Census city boundary, official NYC BUILDING polygons and multipolygons for buildings and garages constrain new endpoint approaches. Outside the city, closed OSM building ways supply obstacle context. Other official classes such as canopies and skybridges are excluded; OSM building relations are not reconstructed. Mapped ways retain their topology, including tunnels and covered paths. An entrance association or geometry-cleared approach does not establish that a public door is open.', 'SmallNYC')
prompt('Which supplied geometry caused the rejected link? Distinguish that evidence from a claim that one building caused the entire route detour.')
story.append(PageBreak())

title(5, 'Primary challenge: direct and network access')
image('comparison-plot', 310)
p('The default 0-30-minute display window expands typical short walks. Full range retains all complete paired estimates. Shown, outside-window, and incomplete counts remain separate; changing this display does not change the walking budget or the calculations. Each pair uses matched destinations and the same baseline speed.', 'CaptionNYC')
p(f"Selected tract: <b>{R.get('selectedTractName', R.get('selectedTractId', ''))}</b>. The following representative-origin estimates produce its weighted mean. Under added waits, the comparison ratio includes waiting rather than solely geometric circuity.", 'SmallNYC')
table([['Representative origin', 'Assigned weight', 'Nearest supermarket']]+[
    [x['id'], number(x['weight']), f"{x['minutes']:.1f} min" if x['minutes'] is not None else x['status']]
    for x in R.get('aggregationRows', [])], [235, 110, 154], padding=5)
prompt('Describe one reproducible selection using its actual measurements. What can its ratio show, and what cannot be inferred about physical causes?')
p('Reachability display: tract colors, selected catchments, sampled paths, and layer controls address the legibility of converging routes.', 'SmallNYC')
story.append(PageBreak())

title(6, 'Tract catchments and borough coverage')
catchment = ROOT / 'output/nyc/screenshots/catchment.png'
legend = ROOT / 'output/nyc/screenshots/catchment-legend.png'
# Crop the actual, verified interface legend for a readable inset; no data are redrawn.
with PillowImage.open(catchment) as screenshot:
    if screenshot.size != (700, 843):
        raise ValueError('Recheck the actual legend crop when replacing this screenshot.')
    screenshot.crop((12, 565, 280, 765)).save(legend)
figure = Table([[Image(str(catchment), width=215, height=215*843/700),
                 [Paragraph('Actual interface legend, enlarged', styles['CaptionNYC']),
                  Image(str(legend), width=244, height=244*200/268)]]], colWidths=[245, 254])
figure.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP'),
                           ('LEFTPADDING', (0, 0), (-1, -1), 0),
                           ('RIGHTPADDING', (0, 0), (-1, -1), 0)]))
story.extend([figure, Spacer(1, 7)])
p('Wegmans 111, 15-minute budget, zero added signal waiting. Selected-destination coverage has its own 0-100% legend. It describes represented population-proxy weight in each tract, rather than land area. The three displayed paths are representative samples; the catchment uses all computed origin weights.', 'CaptionNYC')
rows = [['Borough', 'Population weight', 'Supermarket', 'Convenience']]
for row in boroughs:
    rows.append([row['borough'], number(row['totalWeight']), percent(row['supermarket']['coverage']), percent(row['convenience']['coverage'])])
table(rows, [120, 135, 122, 122], padding=6)
p('Access shares above use a 15-minute base walking budget and zero added signal wait. They describe represented 2020 population weights and included SNAP categories. Any unknown access remains in the denominator.', 'SmallNYC')
prompt('Which borough differences persist when changing the budget or waiting assumption? Which differences could reflect the retailer categories and geographic proxies?')
story.append(PageBreak())

title(7, 'Budget and signal-wait sensitivity')
rows = [['Budget (min)', 'Wait per signal (sec)', 'Supermarket access', 'Convenience access']]
for row in R.get('sensitivity', []):
    rows.append([str(row['threshold']), str(row['waitSeconds']), percent(row['supermarket']['coverage']), percent(row['convenience']['coverage'])])
table(rows, [105, 130, 132, 132], padding=6)
p('Nearby choices and catchments use sparse origin-destination candidates complete through a 30-minute base budget. Baseline nearest summaries can be exact beyond that budget. After a closure or added waits, an unsupported new nearest value beyond 30 minutes is censored rather than labeled disconnected.', 'SmallNYC')
p('The closure control removes one included supermarket destination and recomputes remaining candidates. Stored path geometry must still match the selected origin and current destination; otherwise the interface states that matching geometry is unavailable.', 'SmallNYC')
prompt('How much do access shares change under these assumptions? Report those changes as model sensitivity, rather than measured local waiting behavior.')
story.append(PageBreak())

title(8, 'Validation evidence and practical limits')
table([['Check', 'Result']]+R.get('validationRows', []), [260, 239], padding=4)
status = methods['storeStatusCounts']
table([['Endpoint uncertainty', 'Frozen-record statistic'],
       ['Relocated origin representatives', f"{number(methods['relocatedOriginCount'])} / {number(methods['originCount'])} ({100*methods['relocatedOriginFraction']:.1f}%)"],
       ['Shift among relocated origins only', f"Median {methods['relocatedShiftMedianM']:.2f} m; p95 {methods['relocatedShiftP95M']:.2f} m; max {methods['relocatedShiftMaxM']:.2f} m"],
       ['Relocated by more than 100 m', number(methods['shiftedOver100MCount'])],
       ['Inferred building-edge store approaches', f"{number(status.get('inferred-building-edge', 0))} / {number(methods['storeCount'])}"],
       ['Mapped entrance associations', f"{number(status.get('mapped-entrance', 0))}; public entry unverified"],
       ['Unresolved store access', number(status.get('unresolved-access', 0))]], [260, 239], padding=4)
p('Counts and shift quantiles above describe unweighted records. The shift distribution excludes zero shifts. Times start at the access proxy and exclude the original-to-proxy shift. Successful geometry checks do not verify public entrances.', 'SmallNYC')
b = R.get('benchmark', {})
if b.get('succeeded') and b.get('meanAbsoluteDifferenceMinutes') is not None:
    p(f"The independent routing-engine comparison returned {b['succeeded']} reference routes, with {b['meanAbsoluteDifferenceMinutes']:.3f} minutes mean absolute modeled-time difference. Shared OSM inputs can produce shared errors. This is a plausibility check, not field-time or entrance validation.", 'SmallNYC')
else:
    p('No successful independent-engine comparison is included in this frozen evidence record. No reference-engine or field accuracy claim follows from the internal consistency checks.')
unknown = R['summary']['supermarket'].get('unknownWeight', 0)
p(f"<b>Unresolved origin access:</b> {number(unknown)} assigned population weight. Disconnected origin/group records: {number(methods['disconnectedOriginsByGroup']['supermarket'])} supermarket and {number(methods['disconnectedOriginsByGroup']['convenience'])} convenience. Unknown, disconnected, and budget-censored states remain distinct. Unresolved destinations have unassessed catchments rather than verified zero coverage.", 'SmallNYC')
p('The data do not establish current population, universally open public entrances, complete sidewalks, wheelchair suitability, local signal phases, observed trips, affordability, nutrition, or store stock. Ferry service and non-walking travel must follow the explicit routing policy, rather than assumed straight-line connectivity across water.', 'SmallNYC')
prompt('Which checks establish computational consistency? Which additional local observations would be needed to evaluate real travel-time error and public entrance access?')
story.append(PageBreak())

title(9, 'Research reading and writing questions')
references = [
    ('Graser (2016)', 'Open spaces and pedestrian graph construction', '10.1553/giscience2016_01_s217'),
    ('Anciaes and Jones (2016)', 'Street layout and barriers to walking', '10.3141/2586-05'),
    ('Virkler (1998)', 'Pedestrian route travel time and intersection waiting', '10.3141/1636-06'),
    ('Miotti and Hellweg (2026)', 'Representative door-to-door travel-time estimation', '10.1007/s11116-025-10705-7'),
    ('Apparicio et al. (2007)', 'Supermarket accessibility and neighborhood aggregation', '10.1186/1476-072X-6-4'),
    ('Apparicio et al. (2017)', 'Distance measures and aggregation-error issues', '10.1186/s12942-017-0105-9')]
for author, topic, doi in references:
    p(f'<b>{author}</b>: {topic}<br/>https://doi.org/{doi}', 'SmallNYC')
p('Reading each paper is separate from citing its bibliographic entry. Use a source to explain a specific modeling choice, distinction, or limitation that you can accurately connect to its content.', 'SmallNYC')
table([['Part of your own writing', 'Question to answer'],
       ['Question and task', 'What decision or geographic comparison should the visualization support?'],
       ['Method', 'Which inputs, access rules, weights, and uncertainty states produce the displayed measures?'],
       ['Results', 'Which measured pattern is supported by an actual tract selection, borough table, or sensitivity scenario?'],
       ['Discussion', 'Which result changes under plausible assumptions, and which claims still require local observations?']], [160, 339], padding=6)
p('Local reproducibility inputs: docs/nyc/validation source and validation reports, docs/nyc/review/results.json, and the selected case identifiers shown in this packet. This supporting packet is distinct from the current manuscript and submission links.', 'SmallNYC')

doc = SimpleDocTemplate(str(OUT), pagesize=A4, rightMargin=48, leftMargin=48,
                        topMargin=46, bottomMargin=56, title='Foodprint - NYC research evidence and writing framework',
                        author='Foodprint research support')
doc.build(story, onFirstPage=footer, onLaterPages=footer)
print(OUT)
