"""Test the app's Java query against a single download of each public catalog.

Run from the project root with python3 tests/catalog_integration.py.
Use --offline for an entirely local check of the included public sample rows.
All data stays in temporary files or memory. Only checks and counts are printed.
"""
import argparse
import base64
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
from contextlib import closing

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.dont_write_bytecode = True
from tools.check_catalog import SUPPORTED, get_entry, read_manifest

# Run the exact production SQL builder. The Android framework is unnecessary.
PROBE = """
package cn.climbingboard;
import java.util.Base64;
import java.nio.charset.StandardCharsets;
public class Probe {
    static void emit(String text) {
        System.out.println(Base64.getEncoder().encodeToString(text.getBytes(StandardCharsets.UTF_8)));
    }
    public static void main(String[] a) {
        String[] values=a[3].split(",");
        int[] sets=new int[values.length];
        for(int i=0;i<sets.length;i++) sets[i]=Integer.parseInt(values[i]);
        SnapshotQuery q=new SnapshotQuery(a[0],Integer.parseInt(a[1]),Integer.parseInt(a[2]),
            sets,Integer.parseInt(a[4]),a[5],Integer.parseInt(a[6]),a[7],
            a[8].isEmpty()?null:Integer.valueOf(a[8]),a[9].isEmpty()?null:Integer.valueOf(a[9]));
        System.out.println(SnapshotQuery.PAGE);
        emit(q.sql);
        for(String arg:q.args) emit(arg);
    }
}
"""
LOAD_WALLS = """
global.window={};
require('./assets/catalog.js');
require('./assets/holds.js');
require('./assets/examples.js');
const configs=Object.entries(window.WALLS).map(([key,w])=>{
  const layout=window.CATALOG.layouts.find(l=>l.id===key);
  return {key, board:layout.brand==='moon'?'moonboard':layout.brand,
          layout:w.layoutId, size:w.sizeId, sets:w.sets, angles:layout.angles};
});
console.log(JSON.stringify({configs, examples:window.EXAMPLES}));
"""
PARSE_ROWS = r"""
const fs=require('node:fs');
global.window={};
require('./assets/holds.js');
const {offline,groups}=JSON.parse(fs.readFileSync(0,'utf8'));
// Independently check token boundaries and lookups. A recognized bad frame is
// allowed in a live catalog only when the production parser rejects it in full.
function inspect(frame,w,positions) {
    if(typeof frame!=='string' || !frame || frame.length>12000) return 'invalid-length';
    const tokens=frame.match(/p[1-9]\d*r[1-9]\d*/g);
    if(!tokens || tokens.join('')!==frame) return 'malformed-frame';
    const seen=new Set(), expected=[];
    for(const token of tokens) {
        const [id,code]=token.slice(1).split('r');
        const hold=positions.get(id), role=w.roles[code];
        if(!hold) return 'unmapped-placement';
        if(!role) return 'unknown-role';
        if(seen.has(id)) return 'duplicate-placement';
        seen.add(id);
        expected.push({id,role,led:hold.led});
    }
    return expected;
}
let passed=0,total=0;
for(const [key,frames] of Object.entries(groups)) {
    const w=window.WALLS[key];
    const positions=new Map(w.holds.map(h=>[h.id,h]));
    let valid=0;
    const rejected={};
    for(const frame of frames) {
        const expected=inspect(frame,w,positions);
        const actual=w.parse(frame);
        if(typeof expected==='string') {
            if(actual!==null) throw Error(key+' did not reject '+expected);
            rejected[expected]=(rejected[expected]||0)+1;
            continue;
        }
        if(!actual || actual.length!==expected.length || !actual.every((h,i)=>
            h.id===expected[i].id && h.led===expected[i].led && h.role===expected[i].role &&
            w.sets.includes(h.set) && Number.isInteger(h.led) && h.led>=0))
            throw Error(key+' failed to decode an independently verified frame');
        valid++;
    }
    passed+=valid;
    total+=frames.length;
    console.log(key+' decoded '+valid+'/'+frames.length+' rejected '+JSON.stringify(rejected));
    if(!frames.length || valid*100 < frames.length*(offline ? 100 : 95)) process.exitCode=1;
}
console.log('Valid '+passed+'/'+total+', fully rejected '+(total-passed));
"""

def executable(name):
    home = os.environ.get('JAVA_HOME')
    return str(Path(home) / 'bin' / name) if home else name


def compile_probe(folder):
    source = ROOT / 'src/cn/climbingboard/SnapshotQuery.java'
    probe = folder / 'Probe.java'
    probe.write_text(PROBE, encoding='utf-8')
    subprocess.run([executable('javac'), '-encoding', 'UTF-8', '-d', str(folder),
                    str(source), str(probe)], check=True)


def query(folder, db, config, *, text='', offset=0, sort='popular', angle=40,
          grade=None, layout=None, sets=None):
    # Never pass a downloaded route name to the command line.
    grade_arg = str(grade) if grade is not None else ''
    cmd = [executable('java'), '-cp', str(folder), 'cn.climbingboard.Probe',
           config['board'], str(layout or config['layout']), str(config['size']),
           ','.join(map(str, sets or config['sets'])), str(angle),
           '__QUERY__' if text else '', str(offset), sort, grade_arg, grade_arg]
    lines = subprocess.check_output(cmd, text=True).splitlines()
    limit = int(lines[0])
    sql, *args = [base64.b64decode(line).decode('utf-8') for line in lines[1:]]
    args = [text if arg == '__QUERY__' else arg for arg in args]
    rows = db.execute(sql, args).fetchall()
    assert 0 < limit <= 100 and len(rows) <= limit + 1
    return rows, limit


def check_wall(folder, db, cfg, decoded):
    rows, limit = query(folder, db, cfg)
    assert rows, cfg['key'] + ' returned no compatible climbs'
    assert len({r[0] for r in rows}) == len(rows)
    counts = [r[6] or 0 for r in rows]
    assert counts == sorted(counts, reverse=True)
    for uid, name, _, frame, _, _, _ in rows:
        sizes, needed, visible, hidden, draft, count, board, layout = db.execute(
            'SELECT compatible_size_ids,required_set_ids,is_listed,is_hidden,'
            'is_draft,frames_count,board_type,layout_id FROM board_climbs WHERE uuid=?',
            (uid,)).fetchone()
        assert board == cfg['board'] and layout == cfg['layout']
        assert visible == 1 and not hidden and not draft and count == 1
        assert name and frame
        if board != 'moonboard':
            assert cfg['size'] in json.loads(sizes)
        if needed:
            assert set(json.loads(needed)) <= set(cfg['sets'])
        assert db.execute('SELECT 1 FROM board_climb_stats WHERE board_type=? '
                          'AND climb_uuid=? AND angle=40', (board, uid)).fetchone()
    decoded[cfg['key']] = [r[3] for r in rows[:limit]]
    if len(rows) > limit:
        more, _ = query(folder, db, cfg, offset=limit)
        assert more and more[0][0] == rows[limit][0]
        assert not {r[0] for r in rows[:limit]}.intersection(r[0] for r in more)
    # Search and both grade bounds use the app's prepared SQL.
    r = next(r for r in rows[:limit] if r[4] is not None and r[1].strip())
    grade = int(r[4] + .5)
    matches, _ = query(folder, db, cfg, text=r[1].strip(), grade=grade)
    assert r[0] in {m[0] for m in matches}
    needle = r[1].strip().casefold()
    assert all(int(m[4]+.5) == grade and
               (needle in m[1].casefold() or needle in (m[2] or '').casefold()) for m in matches)
    other, _ = query(folder, db, cfg, layout=cfg['layout']+10000)
    assert not other
    ratings, _ = query(folder, db, cfg, sort='rating')
    ratings = [p[5] or 0 for p in ratings]
    assert ratings and ratings == sorted(ratings, reverse=True)
    newest, _ = query(folder, db, cfg, sort='new')
    assert newest
    if 25 in cfg['angles']:
        alt, _ = query(folder, db, cfg, angle=25)
        # A catalog may not have graded problems at the second angle.
        for item in alt:
            assert db.execute('SELECT 1 FROM board_climb_stats WHERE board_type=? '
                              'AND climb_uuid=? AND angle=25', (cfg['board'], item[0])).fetchone()


def sample_db(db, samples, brand, layout):
    db.executescript("""
    CREATE TABLE board_climbs (
      uuid TEXT PRIMARY KEY, board_type TEXT, layout_id INTEGER, name TEXT,
      setter_username TEXT, frames TEXT, compatible_size_ids TEXT, required_set_ids TEXT,
      is_listed INTEGER DEFAULT 1, is_hidden INTEGER DEFAULT 0, is_draft INTEGER DEFAULT 0,
      frames_count INTEGER DEFAULT 1, published_at TEXT, created_at TEXT
    ) WITHOUT ROWID;
    CREATE TABLE board_climb_stats (
      board_type TEXT, climb_uuid TEXT, angle INTEGER, display_difficulty REAL,
      quality_average REAL, ascensionist_count INTEGER, difficulty_average REAL,
      benchmark_difficulty REAL, PRIMARY KEY(board_type,climb_uuid,angle)
    ) WITHOUT ROWID;
    """)
    for s in samples:
        db.execute('INSERT INTO board_climbs(uuid,board_type,layout_id,name,setter_username,'
                   'frames,compatible_size_ids,required_set_ids) VALUES (?,?,?,?,?,?,?,?)',
                   (s['id'], brand, layout, s['name'], s['setter'], s['frames'], s['sizes'], s['sets']))
        db.execute('INSERT INTO board_climb_stats VALUES (?,?,?,?,?,?,NULL,NULL)',
                   (brand,s['id'],s['angle'],s['grade'],s['rating'],s['ascents']))


def offline_edges(folder, db, cfg):
    # Synthetic mutations are local tests only, never part of the Android assets.
    for bad in ('is_draft=1','is_listed=0','is_hidden=1','frames_count=2',
                "required_set_ids='[99999]'"):
        db.execute('SAVEPOINT changed')
        db.execute('UPDATE board_climbs SET '+bad)
        assert not query(folder, db, cfg)[0]
        db.execute('ROLLBACK TO changed')
        db.execute('RELEASE changed')
    db.execute('SAVEPOINT changed')
    db.execute("UPDATE board_climbs SET compatible_size_ids='[99999]'")
    assert bool(query(folder,db,cfg)[0]) == (cfg['board']=='moonboard')
    db.execute('ROLLBACK TO changed')
    db.execute('RELEASE changed')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--offline', action='store_true')
    offline = parser.parse_args().offline
    assets = json.loads(subprocess.check_output(['node','-e',LOAD_WALLS],cwd=ROOT,text=True))
    configs = assets['configs']
    wanted = {(b,n) for b,ids in SUPPORTED.items() for n in ids}
    assert {(c['board'],c['layout']) for c in configs} == wanted
    assert len(wanted) == 11 and len(configs) == 17
    entries = {} if offline else {(e['boardType'],e['layoutId']):e for e in read_manifest()['entries']}
    decoded = {}
    with tempfile.TemporaryDirectory() as temp:
        folder = Path(temp)
        compile_probe(folder)
        for brand, layout in sorted(wanted):
            with tempfile.TemporaryDirectory(dir=folder) as data:
                uri = ':memory:'
                if not offline:
                    entry = entries[brand,layout]
                    path = get_entry(entry, Path(data))
                    uri = path.as_uri()+'?mode=ro&immutable=1'
                with closing(sqlite3.connect(uri,uri=True)) as db:
                    db.execute('PRAGMA trusted_schema=OFF')
                    if offline:
                        sample_db(db, assets['examples'][f'{brand}:{layout}'],brand,layout)
                    else:
                        assert db.execute('PRAGMA quick_check').fetchone()[0]=='ok'
                        for table in ('board_climbs','board_climb_stats'):
                            count = db.execute('SELECT count(*) FROM '+table).fetchone()[0]
                            assert count == entry['tables'][table]['rowCount']
                    for cfg in configs:
                        if (cfg['board'], cfg['layout']) != (brand,layout):
                            continue
                        print('Checking',brand,layout,cfg['key'],flush=True)
                        check_wall(folder,db,cfg,decoded)
                        if offline:
                            offline_edges(folder,db,cfg)
    subprocess.run(['node','-e',PARSE_ROWS],cwd=ROOT,input=json.dumps({'offline':offline,'groups':decoded}),
                   text=True,check=True)
    print('Verified 11 catalogs and 17 wall configurations', '(local samples)' if offline else '(public snapshots)')


if __name__ == '__main__':
    main()
