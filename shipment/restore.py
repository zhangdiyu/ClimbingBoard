"""Reassemble the signed APK from its unchanged bytes and its exact public catalogs."""
from pathlib import Path
from zipfile import ZipFile
import hashlib
import json

prefix=Path('shipment')
recipe=json.loads((prefix/'parts.json').read_text())
with ZipFile('catalogs.zip') as catalog, (prefix/'package-segments.bin').open('rb') as other, Path('ClimbingBoard-0.4.1.apk').open('wb') as apk:
    for size, pack in recipe:
        apk.write(other.read(size))
        if pack:
            apk.write(catalog.read(pack))
    if other.read(1):
        raise ValueError('Extra bytes in segments')
file=Path('ClimbingBoard-0.4.1.apk')
if file.stat().st_size!=165767190 or hashlib.sha256(file.read_bytes()).hexdigest()!='a4de1fd0ffd81b2ea4d9425e606923c45d06801cfffb02d5a5814a53e664b8df':
    raise ValueError('APK differs from the locally verified original')
with ZipFile(file) as z:
    if z.testzip() is not None:
        raise ValueError('corrupt APK')
print('APK identical to signed original. All archive entries passed verification.')
