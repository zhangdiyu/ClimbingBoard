"""Read every bundled catalog in a signed APK and check all eligible single frames.

Run from the repository root with Python, Node, javac and java on the path.
Only aggregate counts leave the process. No network or Bluetooth is used.
"""
import argparse
import base64
from contextlib import closing
import gzip
import hashlib
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT / 'tests'))
import catalog_integration as catalog

# Exercise the production decoder, using an independent token and mapping check
# from the smaller integration suite. A line is one bounded JSON batch.
CHECK = """
global.window={};
require('./assets/holds.js');
const readline=require('node:readline');
""" + catalog.INSPECT_FRAME + """
const wall=window.WALLS[process.argv[1]], lookup=new Map(wall.holds.map(h=>[h.id,h]));
const reasons={};
let decoded=0,complete=0,total=0;
const input=readline.createInterface({input:process.stdin,terminal:false});
input.on('line',line=>{
  const batch=JSON.parse(line);
  let flags='';
  for(const frame of batch) {
    total++;
    const expected=inspect(frame,wall,lookup), holds=wall.parse(frame);
    if(typeof expected==='string'){
      if(holds!==null)throw Error('Accepted '+expected);
      reasons[expected]=(reasons[expected]||0)+1;
      flags+='0';
      continue;
    }
    if(!holds || holds.length!==expected.length || !holds.every((h,i)=>
        h.id===expected[i].id && h.led===expected[i].led && h.role===expected[i].role &&
        wall.sets.includes(h.set) && Number.isInteger(h.led) && h.led>=0))
      throw Error('Decoded points do not match mapped holds');
    decoded++;
    const ok=holds.some(h=>h.role==='start') && holds.some(h=>h.role==='finish');
    if(ok)complete++;
    flags+=ok?'2':'1';
  }
  console.log(flags);
});
input.on('close',()=>console.log(JSON.stringify({total,decoded,complete,reasons})));
"""


def eligible(folder, db, cfg):
    args = [cfg['board'], str(cfg['layout']), str(cfg['size']),
            ','.join(map(str,cfg['sets'])), '40', '', '0', 'popular',
            '', '', '', '', '', 'false', '', '']
    output = subprocess.check_output([catalog.executable('java'), '-cp', str(folder),
                                      'cn.climbingboard.Probe', *args],text=True)
    sql, *values = [base64.b64decode(line).decode() for line in output.splitlines()[1:]]
    assert values[0] == '40' and values[-1] == '0'
    # Match any supported angle, but inspect each route at most once per wall.
    assert 's.angle=? WHERE ' in sql and ' ORDER BY ' in sql
    conditions = sql.split('s.angle=? WHERE ',1)[1].split(' ORDER BY ',1)[0]
    angles = ','.join(str(int(angle)) for angle in cfg['angles'])
    sql = ('SELECT c.uuid,c.frames FROM board_climbs c WHERE ' + conditions +
           ' AND EXISTS (SELECT 1 FROM board_climb_stats s WHERE s.board_type=c.board_type'
           ' AND s.climb_uuid=c.uuid AND s.angle IN (' + angles + '))')
    return db.execute(sql, values[1:-1])


def check_layout(folder, db, cfg, seen):
    args = ['node','-e',CHECK,cfg['key']]
    with subprocess.Popen(args, cwd=ROOT, text=True, stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE) as node:
        cursor = eligible(folder,db,cfg)
        while True:
            rows = cursor.fetchmany(1024)
            if not rows:
                break
            node.stdin.write(json.dumps([r[1] for r in rows])+'\n')
            node.stdin.flush()
            flags = node.stdout.readline().strip()
            assert len(flags)==len(rows) and set(flags) <= set('012')
            for (uid,_),flag in zip(rows,flags):
                seen[uid] = max(flag, seen.get(uid,'0'))
        node.stdin.close()
        result = json.loads(node.stdout.readline())
        assert node.wait()==0 and result['total']>0
        if result['complete'] * 100 < result['total'] * 99:
            raise RuntimeError(f"{cfg['key']} has less than 99% usable frame coverage: {result}")
        print(cfg['key'],result,flush=True)
        return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk',type=Path)
    args = parser.parse_args()
    layouts = json.loads(subprocess.check_output(
        ['node','-e',catalog.LOAD_WALLS],cwd=ROOT,text=True))['configs']
    totals = dict(raw=0,eligible=0,decoded=0,complete=0,layout_pairs=0)
    with ZipFile(args.apk) as apk, tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        catalog.compile_probe(folder)
        html=apk.read('assets/index.html')
        for name in ['holds.js','catalog.js']:
            assert (ROOT/'assets'/name).read_bytes() in html
        entries = json.loads(apk.read('assets/catalog/manifest.json'))['entries']
        assert len(entries)==11 and len(layouts)==17
        checked=set()
        for entry in entries:
            digest=hashlib.sha256()
            path=folder/'data.sqlite'
            with apk.open('assets/catalog/'+entry['asset']) as stream:
                for block in iter(lambda:stream.read(1024*1024),b''):
                    digest.update(block)
            assert digest.hexdigest()==entry['sha256']
            with apk.open('assets/catalog/'+entry['asset']) as stream, gzip.GzipFile(fileobj=stream) as gz, path.open('wb') as out:
                for block in iter(lambda:gz.read(1024*1024),b''):
                    out.write(block)
            seen={}
            with closing(sqlite3.connect(path.as_uri()+'?mode=ro',uri=True)) as db:
                totals['raw']+=db.execute('SELECT count(*) FROM board_climbs').fetchone()[0]
                for cfg in layouts:
                    if (cfg['board'],cfg['layout'])!=(entry['boardType'],entry['layoutId']):
                        continue
                    assert cfg['key'] not in checked
                    checked.add(cfg['key'])
                    totals['layout_pairs']+=check_layout(folder,db,cfg,seen)['total']
            totals['eligible']+=len(seen)
            totals['decoded']+=sum(flag>'0' for flag in seen.values())
            totals['complete']+=sum(flag=='2' for flag in seen.values())
            path.unlink()
        assert len(checked)==len(layouts)
    print('Unique within each pack',totals)


if __name__=='__main__':
    main()
