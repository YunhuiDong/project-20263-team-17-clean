#!/usr/bin/env python3
"""Plot frozen, actual NYC endpoint geometry; never alter analysis outputs."""
import json
from pathlib import Path

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
from matplotlib.patches import Patch, PathPatch, Rectangle
from matplotlib.path import Path as MplPath
import numpy as np
from pyproj import Transformer
from shapely.affinity import translate
from shapely.geometry import LineString, shape
from shapely.geometry.polygon import orient
from shapely.ops import transform

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output/nyc/figures'
ANALYSIS = ROOT / 'data-cache/nyc/full-export'
INK = '#233846'
MUTED = '#60717A'
ACCEPTED = '#BE6510'
RED = '#B64238'
BROWN = '#9E8158'
FILL = '#DDCBAA'


def polygon_patch(polygon):
    polygon = orient(polygon, sign=1)
    vertices = []; codes = []
    for ring in [polygon.exterior, *polygon.interiors]:
        points = list(ring.coords)
        vertices.extend(points)
        codes.extend([MplPath.MOVETO] + [MplPath.LINETO] * (len(points) - 2) + [MplPath.CLOSEPOLY])
    return PathPatch(MplPath(vertices, codes), facecolor=FILL, edgecolor=BROWN, linewidth=1.2, zorder=2)


def main():
    result = json.loads((ROOT / 'docs/nyc/review/results.json').read_text())
    case = result['selectedCase']; origin = case['origin']
    assert origin['id'] == '36047019100-1' and origin['proxyShiftM'] == 0
    assert origin['naiveConnectorConflict'] and 'building-interior' in origin['naiveConnectorObstacles']
    # Figures use the original analysis geometry and source attributes, before
    # the browser export encodes paths and strips unused footprint properties.
    detail = json.loads((ANALYSIS / 'tracts' / f"{origin['tractId']}.json").read_text())
    route = next(r for r in detail['routes'] if r['originId'] == origin['id'] and r['storeId'] == case['store']['id'])
    rejected = LineString(origin['naiveConnectorPath'])
    accepted = LineString(route['originConnector'])
    footprints = [f for f in detail['buildings']['features']
                  if f['properties']['source'] == 'NYC BUILDING'
                  and rejected.intersects(shape(f['geometry']).buffer(-1e-8))]
    assert footprints, 'The figure requires the real municipal obstacle, not illustrative geometry.'
    xy = Transformer.from_crs(4326, 32618, always_xy=True).transform
    x0, y0 = xy(*origin['originalCoordinates'])
    def local(geometry):
        return translate(transform(xy, geometry), xoff=-x0, yoff=-y0)
    rejected = local(rejected); accepted = local(accepted)
    buildings = [local(shape(f['geometry'])) for f in footprints]
    assert abs(rejected.length - origin['naiveConnectorDistanceM']) < .01
    assert abs(accepted.length - origin['connectorDistanceM']) < .002
    original = np.array(accepted.coords[0]); retained = np.array(accepted.coords[-1]); naive = np.array(rejected.coords[-1])
    assert np.linalg.norm(original) < 1e-7
    plt.rcParams.update({'font.family': 'DejaVu Sans', 'font.size': 10,
                         'axes.labelcolor': INK, 'text.color': INK,
                         'xtick.color': MUTED, 'ytick.color': MUTED,
                         'svg.fonttype': 'none'})
    fig = plt.figure(figsize=(12, 22/3), dpi=150, facecolor='white')
    fig.text(.055, .951, 'A building-intersecting shortcut is rejected', fontsize=19, weight='bold')
    fig.text(.055, .916, 'Brooklyn · Census tract 191 · Origin 36047019100-1', fontsize=11.5, color=MUTED)
    fig.text(.945, .916, 'EPSG:32618 · local metres · equal aspect', ha='right', fontsize=9.5, color=MUTED)
    ax = fig.add_axes([.055, .27, .355, .56])
    zoom = fig.add_axes([.465, .50, .48, .33])

    for panel, bounds, panel_title in [
        (ax, (-45, 40, -27, 135), 'A   Full connector geometry'),
        (zoom, (-40, 15, -24, 9), 'B   Actual intersected footprint, enlarged')]:
        for geometry in buildings:
            polygons = list(geometry.geoms) if geometry.geom_type == 'MultiPolygon' else [geometry]
            for polygon in polygons:
                panel.add_patch(polygon_patch(polygon))
        panel.plot(*accepted.xy, color=ACCEPTED, linewidth=3, zorder=4, solid_capstyle='round')
        panel.plot(*rejected.xy, color=RED, linewidth=2.8, linestyle=(0, (4, 2.8)), zorder=5)
        panel.scatter(*original, s=65, c=INK, edgecolors='white', linewidths=1, zorder=8)
        panel.scatter(*retained, s=62, marker='s', c=ACCEPTED, edgecolors='white', linewidths=1, zorder=8)
        panel.scatter(*naive, s=77, marker='x', color=RED, linewidths=2, zorder=8)
        for label, position, offset in [('O', original, (8, 6)), ('A', retained, (8, 4)), ('N', naive, (-12, -13))]:
            if bounds[0] < position[0] < bounds[1] and bounds[2] < position[1] < bounds[3]:
                panel.annotate(label, position, xytext=offset, textcoords='offset points', fontsize=10.5,
                               weight='bold', color=INK, zorder=10)
        panel.set(xlim=bounds[:2], ylim=bounds[2:], xlabel='East of proxy (m)', ylabel='North of proxy (m)')
        panel.set_aspect('equal', adjustable='box')
        panel.set_title(panel_title, loc='left', fontsize=12, weight='bold', pad=13)
        panel.set_axisbelow(True)
        panel.grid(color='#E4EAED', linewidth=.7)
        panel.tick_params(labelsize=9, length=3, color='#B0BCC3')
        for spine in panel.spines.values():
            spine.set_color('#BDC9CF')
    ax.set_xticks([-40, -20, 0, 20, 40]); ax.set_yticks(range(-20, 141, 20))
    zoom.set_xticks([-40, -30, -20, -10, 0, 10]); zoom.set_yticks([-20, -10, 0])
    ax.add_patch(Rectangle((-40, -24), 55, 33, facecolor='none', edgecolor='#7B93A2',
                           linewidth=1, linestyle=(0, (2, 3)), zorder=3))

    box = fig.add_axes([.475, .195, .46, .24]); box.axis('off')
    box.text(0, 1, 'Endpoint approach comparison', fontsize=12, weight='bold', va='top')
    rows = [
        ('Rejected nearest-node segment', '15.85 m', RED),
        ('Accepted geometry-cleared approach', '119.466 m', ACCEPTED),
        ('Approach-length correction', '+103.616 m', INK),
        ('Population-proxy relocation', '0 m', INK)]
    for index, (label, value, color) in enumerate(rows):
        y = .78 - index * .205
        box.text(0, y, label, fontsize=11, va='center', color=INK)
        box.text(1, y, value, fontsize=13, weight='bold', va='center', ha='right', color=color)
        if index < 3:
            box.plot([0, 1], [y - .10, y - .10], color='#E0E7EA', linewidth=.75)
    box.set(xlim=(0, 1), ylim=(0, 1))
    handles = [
        Patch(facecolor=FILL, edgecolor=BROWN, label='Official NYC footprint'),
        Line2D([], [], color=RED, linewidth=2.8, linestyle='--', label='Rejected segment'),
        Line2D([], [], color=ACCEPTED, linewidth=3, label='Accepted approach'),
        Line2D([], [], marker='o', color='none', markerfacecolor=INK, label='O  Original proxy'),
        Line2D([], [], marker='s', color='none', markerfacecolor=ACCEPTED, label='A  Retained graph node'),
        Line2D([], [], marker='x', color='none', markeredgecolor=RED, markeredgewidth=2, label='N  Naive nearest node')]
    fig.legend(handles=handles, loc='lower center', bbox_to_anchor=(.5, .112), ncol=3,
               frameon=False, fontsize=10, columnspacing=2.2, handlelength=2.4, labelspacing=.85)
    fig.text(.055, .081, 'Both segments start at the same population proxy. The correction concerns endpoint access, not the whole-route detour.',
             fontsize=9.5, color=INK)
    fig.text(.055, .057, 'Geometry-cleared access is a model hypothesis; this figure does not establish a surveyed public entrance or observed walking time.',
             fontsize=9, color=MUTED)
    ids = ', '.join(str(f['properties']['footprintId']).replace('nyc-', '') for f in footprints)
    fig.text(.055, .023, f'Sources: NYC OTI BUILDING, DOITT_ID {ids} (retrieved 5 Nov 2026); OSM network (3 Nov 2026); Census 2020 proxy.',
             fontsize=8.3, color=MUTED)
    OUT.mkdir(parents=True, exist_ok=True)
    for extension in ('png', 'svg'):
        fig.savefig(OUT / f'building-access-evidence.{extension}', dpi=150, facecolor='white')
    plt.close(fig)
    print('Saved', OUT / 'building-access-evidence.png')
    print('Actual footprint IDs:', ids)
    print('Projected lengths:', rejected.length, accepted.length)


if __name__ == '__main__':
    main()
