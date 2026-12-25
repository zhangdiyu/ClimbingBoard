"""Reassemble the signed APK from its unchanged bytes and its exact public catalogs."""
from pathlib import Path
from zipfile import ZipFile
import hashlib
import json

prefix=Path('shipment')
recipe=json.loads((prefix/'parts.json').read_text())
with ZipFile('catalogs.zip') as catalog, (prefix/'package-segments.bin').open('rb') as other, Path('ClimbingBoard-0.4.0.apk').open('wb') as apk:
    for size, pack in recipe:
        apk.write(other.read(size))
        if pack:
            apk.write(catalog.read(pack))
    if other.read(1):
        raise ValueError('Extra bytes in segments')
file=Path('ClimbingBoard-0.4.0.apk')
if file.stat().st_size!=165767190 or hashlib.sha256(file.read_bytes()).hexdigest()!='09cfaeac1b18d4c31cae8795b2bd5a1ebf009bc4793bfd5935a4273eceb5ab17':
    raise ValueError('APK differs from the locally verified original')
with ZipFile(file) as z:
    if z.testzip() is not None:
        raise ValueError('corrupt APK')
print('APK identical to signed original. All archive entries passed verification.')
