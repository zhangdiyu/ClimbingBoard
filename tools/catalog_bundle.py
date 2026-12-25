"""Prepare the 11 official public Boardsesh export files used by the offline build.

A build may run with networking disabled when .build/catalog already exists.
The public manifest is always resolved for --fetch. A partial download never
replaces a complete bundle. Do not commit the dataset or personal signing keys.
"""
import argparse
from contextlib import closing
import gzip
import hashlib
import json
from pathlib import Path
import shutil
import sqlite3
import tempfile
import time

from check_catalog import SUPPORTED, get_entry, read_manifest

WANTED = [(brand, number) for brand, ids in SUPPORTED.items() for number in ids]


def check(ok, msg):
    if not ok:
        raise ValueError(msg)


def entries(manifest):
    check(manifest.get('formatVersion') == 2, 'Unsupported snapshot version')
    result = {}
    for e in manifest['entries']:
        k = (e['boardType'], e['layoutId'])
        if k not in WANTED:
            continue
        check(k not in result and e.get('privacyVersion') == 1, f'Unexpected manifest for {k}')
        check(0 < e['bytes'] < 512 * 1024**2 and 0 < e['uncompressedBytes'] <= 1024**3,
              f'Unexpected snapshot size for {k}')
        result[k] = e
    check(set(result) == set(WANTED), 'Incomplete list of boards')
    return result


def digest(path):
    sha = hashlib.sha256()
    with path.open('rb') as f:
        for block in iter(lambda: f.read(1024**2), b''):
            sha.update(block)
    return sha.hexdigest()


def inspect(path, entry):
    check(path.stat().st_size == entry['uncompressedBytes'], 'Wrong decoded length')
    with closing(sqlite3.connect(path.resolve().as_uri() + '?mode=ro&immutable=1', uri=True)) as db:
        db.execute('PRAGMA trusted_schema=OFF')
        check(db.execute('PRAGMA quick_check').fetchone() == ('ok',), 'SQLite integrity error')
        for table in ('board_climbs', 'board_climb_stats'):
            n = db.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0]
            check(n == entry['tables'][table]['rowCount'] and n > 0, 'Snapshot row count mismatch')
        valid = db.execute('SELECT 1 FROM board_climbs c JOIN board_climb_stats s '
                           'ON c.board_type=s.board_type AND c.uuid=s.climb_uuid '
                           'WHERE c.board_type=? AND c.layout_id=? AND c.is_listed=1 AND c.frames_count=1 '
                           'AND coalesce(c.is_draft,0)=0 AND coalesce(c.is_hidden,0)=0 LIMIT 1',
                           (entry['boardType'], entry['layoutId'])).fetchone()
        check(valid, 'Catalog does not contain any compatible problems')


def name(key):
    return f'{key[0]}-{key[1]}.sqlite.gz'


def verify(folder, deep=False):
    manifest = json.loads((folder / 'manifest.json').read_bytes())
    index = entries(manifest)
    check(len(manifest['entries']) == len(WANTED), 'Unexpected extra entries')
    check({p.name for p in folder.iterdir()} == {'manifest.json'} | {name(k) for k in WANTED},
          'Unexpected or missing files in catalog')
    total = raw = count = 0
    for key in WANTED:
        e = index[key]
        asset = folder / name(key)
        check(asset.name == e['asset'] and not asset.is_symlink() and asset.stat().st_size == e['assetBytes']
              and digest(asset) == e['sha256'], 'Missing or damaged ' + asset.name)
        if deep:
            with tempfile.TemporaryDirectory() as tmp:
                decoded = Path(tmp) / 'decoded'
                with gzip.open(asset, 'rb') as data, decoded.open('wb') as disk:
                    shutil.copyfileobj(data, disk, 1024**2)
                inspect(decoded, e)
        total += e['assetBytes']
        raw += e['uncompressedBytes']
        count += e['tables']['board_climbs']['rowCount']
        print(asset.name, e['builtAt'], e['assetBytes'], e['tables']['board_climbs']['rowCount'], flush=True)
    print(f'Bundle complete: {len(index)} packs, {total} compressed, {raw} decoded, {count} records')


def fetch(folder):
    manifest = read_manifest()
    source = entries(manifest)
    folder.parent.mkdir(exist_ok=True, parents=True)
    previous = {}
    if (folder / 'manifest.json').is_file():
        previous = entries(json.loads((folder / 'manifest.json').read_bytes()))
    with tempfile.TemporaryDirectory(dir=folder.parent) as stage:
        out = Path(stage) / 'new'
        out.mkdir()
        packed = []
        for key in WANTED:
            e = dict(source[key])
            asset = out / name(key)
            prior = previous.get(key)
            cached = folder / asset.name
            if prior and cached.exists() and prior.get('builtAt') == e['builtAt'] and prior.get('url') == e['url'] and digest(cached) == prior.get('sha256'):
                shutil.copyfile(cached, asset)
            else:
                for attempt in range(3):
                    try:
                        with tempfile.TemporaryDirectory(dir=stage) as tmp:
                            decoded = get_entry(e, Path(tmp))
                            inspect(decoded, e)
                            if decoded.name == 'decoded':
                                shutil.copyfile(Path(tmp)/'input', asset)
                            else:
                                with decoded.open('rb') as src, gzip.GzipFile(str(asset), 'wb', compresslevel=6, mtime=0) as dst:
                                    shutil.copyfileobj(src, dst, 1024**2)
                        break
                    except (OSError, EOFError, AssertionError):
                        if attempt == 2:
                            raise
                        time.sleep(2 ** attempt)
            e.update(asset=asset.name, assetBytes=asset.stat().st_size, sha256=digest(asset))
            packed.append(e)
        manifest['entries'] = packed
        (out / 'manifest.json').write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n', encoding='utf8')
        verify(out)
        old = Path(stage) / 'previous'
        if folder.exists():
            folder.rename(old)
        try:
            out.rename(folder)
        except OSError:
            if old.exists():
                old.rename(folder)
            raise


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--folder', type=Path, default=Path('.build/catalog'))
    parser.add_argument('--fetch', action='store_true', help='Resolve manifest and update changed packs')
    parser.add_argument('--deep', action='store_true', help='Repeat SQLite checks after unzipping')
    a = parser.parse_args()
    if a.fetch:
        fetch(a.folder)
    if not a.fetch or a.deep:
        verify(a.folder, a.deep)
