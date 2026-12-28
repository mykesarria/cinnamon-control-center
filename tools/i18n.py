#!/usr/bin/env python3
"""Small deterministic PO -> MO compiler, standard-library only.
Supports multiline entries, contexts and plural forms; skips fuzzy entries.
GNU msgfmt can also compile these standard gettext catalogs.
"""
from __future__ import annotations
import ast
import json
import re
import struct
from pathlib import Path


def read_po(path: Path) -> dict[str, str]:
    result: dict[str, str] = {}
    entry: dict[str, str] = {}
    field = ''
    fuzzy = False

    def finish() -> None:
        nonlocal entry, field, fuzzy
        if 'msgid' in entry and not fuzzy:
            key = entry.get('msgctxt', '')
            key = (key + '\x04' if key else '') + entry['msgid']
            if 'msgid_plural' in entry:
                key += '\x00' + entry['msgid_plural']
                values = [entry[k] for k in sorted(entry) if k.startswith('msgstr[')]
                value = '\x00'.join(values)
            else:
                value = entry.get('msgstr', '')
            if key in result:
                raise ValueError(f'Duplicate message in {path}: {key!r}')
            if value or key == '':
                result[key] = value
        entry, field, fuzzy = {}, '', False

    for number, raw in enumerate(path.read_text(encoding='utf-8').splitlines() + [''], 1):
        line = raw.strip()
        if not line:
            finish()
        elif line.startswith('#'):
            if line.startswith('#,') and 'fuzzy' in line:
                fuzzy = True
        elif line.startswith('"'):
            if not field:
                raise ValueError(f'{path}:{number}: string without field')
            entry[field] += ast.literal_eval(line)
        else:
            match = re.fullmatch(r'(msgctxt|msgid_plural|msgid|msgstr(?:\[\d+\])?)\s+(".*")', line)
            if not match:
                raise ValueError(f'{path}:{number}: unsupported PO syntax')
            new_field = match.group(1)
            if new_field == 'msgid' and 'msgid' in entry:
                finish()
            field = new_field
            entry[field] = ast.literal_eval(match.group(2))
    return result


def compile_mo(catalog: dict[str, str]) -> bytes:
    pairs = sorted((key.encode('utf-8'), value.encode('utf-8')) for key, value in catalog.items())
    count = len(pairs)
    originals_start = 28 + count * 16
    originals = b''.join(key + b'\x00' for key, _ in pairs)
    translated_start = originals_start + len(originals)
    translations = b''.join(value + b'\x00' for _, value in pairs)
    table_orig, table_trans = bytearray(), bytearray()
    off_orig, off_trans = originals_start, translated_start
    for key, value in pairs:
        table_orig.extend(struct.pack('<2I', len(key), off_orig))
        table_trans.extend(struct.pack('<2I', len(value), off_trans))
        off_orig += len(key) + 1
        off_trans += len(value) + 1
    return struct.pack('<7I', 0x950412DE, 0, count, 28, 28 + count * 8, 0, 0) + table_orig + table_trans + originals + translations


def extract(root: Path) -> dict[str, str | None]:
    messages: dict[str, str | None] = {}
    literal = r"'(?:[^'\\]|\\.)*'"
    for path in sorted([*(root / 'src').rglob('*.ts'), *(root / 'package').rglob('*.py')]):
        text = path.read_text()
        for match in re.finditer(r'\b_\((' + literal + r')\)', text):
            messages[ast.literal_eval(match.group(1))] = None
        for match in re.finditer(r'\bplural\((' + literal + r'),\s*(' + literal + r')', text):
            messages[ast.literal_eval(match.group(1))] = ast.literal_eval(match.group(2))
    metadata = json.loads((root / 'package/metadata.json').read_text())
    messages[metadata['name']] = None
    messages[metadata['description']] = None
    settings = json.loads((root / 'package/settings-schema.json').read_text())
    def settings_messages(item):
        if not isinstance(item, dict):
            return
        for field in ('description', 'tooltip', 'title', 'units'):
            if field in item:
                messages[item[field]] = None
        for key in item.get('options', {}):
            messages[key] = None
        for value in item.values():
            settings_messages(value)
    settings_messages(settings)
    return messages


def validate(root: Path, catalog: dict[str, str]) -> None:
    for singular, plural in extract(root).items():
        key = singular + ('\x00' + plural if plural is not None else '')
        if not catalog.get(key):
            raise ValueError(f'Missing translation: {singular}')
        values = catalog[key].split('\x00')
        if plural is not None and len(values) != 2:
            raise ValueError(f'Two plural translations required: {singular}')
        for value in values:
            if sorted(re.findall(r'%[ds]', value)) != sorted(re.findall(r'%[ds]', singular)):
                raise ValueError(f'Translation placeholder mismatch: {singular}')


if __name__ == '__main__':
    root = Path(__file__).resolve().parents[1]
    print(json.dumps(extract(root), indent=2, ensure_ascii=False))
