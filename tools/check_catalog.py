"""Validate public Boardsesh SQLite snapshots against the app's local catalog contract."""
from pathlib import Path
import urllib.request, json, gzip, sqlite3, shutil, tempfile
from contextlib import closing
from urllib.parse import urlparse
import argparse

PREFIX='https://snapshots.boardsesh.com/board-snapshots/v1-gzip/'
SUPPORTED={'kilter':[1,8], 'tension':[9,10,11], 'moonboard':[2,3,4,5,6,7]}

def download(url):
    if not url.startswith(PREFIX) or urlparse(url).hostname!='snapshots.boardsesh.com':
        raise ValueError('Unexpected snapshot address')
    request = urllib.request.Request(url,headers={'Accept-Encoding':'gzip','User-Agent':'ClimbingBoard/0.2 (catalog check)'})
    return urllib.request.urlopen(request, timeout=75)

def read_manifest():
    with download(PREFIX+'manifest.json') as r:
        raw=r.read()
    if raw[:2]==b'\x1f\x8b':
        raw=gzip.decompress(raw)
    m=json.loads(raw)
    assert m['formatVersion']==2
    return m

def get_entry(e, folder):
    assert e['privacyVersion']==1
    raw=folder/'input'
    with download(e['url']) as r, raw.open('wb') as out:
        shutil.copyfileobj(r,out)
    with raw.open('rb') as stream:
        gz=stream.read(2)==b'\x1f\x8b'
    if gz:
        assert raw.stat().st_size==e['bytes']
        with gzip.open(raw) as src, (folder/'decoded').open('wb') as out:shutil.copyfileobj(src,out)
        raw=folder/'decoded'
    assert raw.stat().st_size==e.get('uncompressedBytes',raw.stat().st_size)
    return raw

def examine(db, e, count):
    db.execute("PRAGMA trusted_schema=OFF")
    assert db.execute('PRAGMA quick_check').fetchone()[0]=='ok'
    table=db.execute('SELECT count(*) FROM board_climbs').fetchone()[0]
    assert table==e['tables']['board_climbs']['rowCount']
    print(e['boardType'],e['layoutId'],e['builtAt'],table,flush=True)
    query="""SELECT c.uuid AS id, c.name, c.setter_username AS setter,c.frames, s.display_difficulty AS grade,
       s.ascensionist_count AS ascents, s.quality_average AS rating, c.compatible_size_ids AS sizes,
       c.required_set_ids AS sets, s.angle FROM board_climbs c JOIN board_climb_stats s
       ON c.uuid=s.climb_uuid AND s.board_type=c.board_type
       WHERE c.board_type=? AND c.layout_id=? AND s.angle=40 AND c.frames_count=1
       AND coalesce(c.is_draft,0)=0 AND c.is_listed=1 AND coalesce(c.is_hidden,0)=0 AND c.setter_username IS NOT NULL
       ORDER BY s.ascensionist_count DESC, c.uuid LIMIT ?"""
    cur=db.execute(query,(e['boardType'],e['layoutId'],count))
    res=[dict(zip([d[0] for d in cur.description],r)) for r in cur]
    if not res:raise ValueError("No compatible public single-frame problems")
    for row in res:print('Public sample',json.dumps(row,ensure_ascii=False,separators=(',',':')))
    return res

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--all-layouts',action='store_true')
    parser.add_argument('--samples',type=int,default=3,choices=range(1,13))
    parser.add_argument('--output',type=Path,help='Optional test fixture, with setter attribution')
    args=parser.parse_args()
    data=read_manifest()
    print('Public snapshot manifest',data['generatedAt'])
    wanted=SUPPORTED if args.all_layouts else {'kilter':[8], 'tension':[9],'moonboard':[6]}
    result={}
    for brand,ids in wanted.items():
        for layout in ids:
            e=next(x for x in data['entries'] if x['boardType']==brand and x['layoutId']==layout)
            with tempfile.TemporaryDirectory() as folder:
                path=get_entry(e,Path(folder))
                with closing(sqlite3.connect(path.as_uri()+'?mode=ro&immutable=1',uri=True)) as db:
                    rows=examine(db,e,args.samples)
                    result[f'{brand}:{layout}']=rows
    if args.output:args.output.write_text(json.dumps(result,ensure_ascii=False),encoding='utf8')
if __name__=='__main__':main()
