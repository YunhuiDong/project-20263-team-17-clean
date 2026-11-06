#!/usr/bin/env python3
"""Preserve the original, unchanged native chart after a first-party deck edit.

The importer retains chart cell references but drops the attached XLSX. This
repair copies the source chart and its workbook unchanged; it creates no data,
formula, chart layout, or source lineage. All deck edits use Artifact Tool.
"""
import argparse
import hashlib
import json
import posixpath
from pathlib import Path
import zipfile
from xml.etree import ElementTree as ET

REL = 'http://schemas.openxmlformats.org/package/2006/relationships'
C = 'http://schemas.openxmlformats.org/drawingml/2006/chart'
R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
CT = 'http://schemas.openxmlformats.org/package/2006/content-types'
ET.register_namespace('', CT)


def chart_part(parts):
    slide = ET.fromstring(parts['ppt/slides/slide5.xml'])
    chart = list(slide.iter('{' + C + '}chart'))
    assert len(chart) == 1, 'Slide 5 must retain one native chart.'
    target_id = chart[0].get('{' + R + '}id')
    relationships = ET.fromstring(parts['ppt/slides/_rels/slide5.xml.rels'])
    relation = next(item for item in relationships if item.get('Id') == target_id)
    assert relation.get('TargetMode') != 'External'
    return posixpath.normpath(posixpath.join('ppt/slides', relation.get('Target'))).lstrip('/')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('candidate', type=Path)
    parser.add_argument('--receipt', type=Path, required=True)
    args = parser.parse_args()
    with zipfile.ZipFile(args.source) as z:
        assert z.testzip() is None
        source = {name: z.read(name) for name in z.namelist()}
    with zipfile.ZipFile(args.candidate) as z:
        assert z.testzip() is None
        candidate = {name: z.read(name) for name in z.namelist()}
    original_chart = chart_part(source)
    assert original_chart == chart_part(candidate), 'Restore only the same existing native chart slot.'
    chart_rels = posixpath.join(posixpath.dirname(original_chart), '_rels', posixpath.basename(original_chart) + '.rels')
    copied = {original_chart, chart_rels}
    for relation in ET.fromstring(source[chart_rels]):
        assert relation.get('TargetMode') != 'External'
        target = posixpath.normpath(posixpath.join(posixpath.dirname(original_chart), relation.get('Target'))).lstrip('/')
        assert target.startswith(('ppt/embeddings/', 'ppt/charts/', 'ppt/slides/charts/'))
        copied.add(target)
    assert any(name.endswith('.xlsx') for name in copied), 'An original workbook is required.'
    for name in copied:
        candidate[name] = source[name]
    content_types = ET.fromstring(candidate['[Content_Types].xml'])
    original_types = ET.fromstring(source['[Content_Types].xml'])
    existing = {(node.tag, node.get('Extension') or node.get('PartName')) for node in content_types}
    for node in original_types:
        identifier = (node.tag, node.get('Extension') or node.get('PartName'))
        applies = (node.tag == '{' + CT + '}Default' and any(name.endswith('.' + node.get('Extension', '')) for name in copied)) or node.get('PartName', '').lstrip('/') in copied
        if applies and identifier not in existing:
            content_types.append(node)
            existing.add(identifier)
    candidate['[Content_Types].xml'] = ET.tostring(content_types, encoding='utf-8', xml_declaration=True)
    temporary = args.candidate.with_suffix('.repaired.pptx')
    with zipfile.ZipFile(temporary, 'w', zipfile.ZIP_DEFLATED) as z:
        for name, data in candidate.items():
            z.writestr(name, data)
    with zipfile.ZipFile(temporary) as z:
        assert z.testzip() is None
        for name in copied:
            assert z.read(name) == source[name]
    temporary.replace(args.candidate)
    report = {'repair': 'Original unchanged chart and source workbook preserved byte-for-byte',
              'ownerSlide': 5, 'copiedPartsSha256': {name: hashlib.sha256(source[name]).hexdigest() for name in sorted(copied)},
              'newDataOrFormulasCreated': False}
    args.receipt.write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps(report))


if __name__ == '__main__':
    main()
