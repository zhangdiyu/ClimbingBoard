#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
BT="$ANDROID_HOME/build-tools/${BUILD_TOOLS:-36.1.0}"
export PATH="$JAVA_HOME/bin:$BT:$PATH"
JAR="$ANDROID_HOME/platforms/android-36/android.jar"
B="$PWD/.build"
OUT="${1:-$PWD/out}"
mkdir -p "$B" "$OUT"
# New installs must be fully usable offline. Never silently ship sample-only builds.
if [[ ! -s "$B/catalog/manifest.json" || "${REFRESH_PACKS:-0}" == 1 ]]; then
  python3 -B tools/catalog_bundle.py --fetch
else
  python3 -B tools/catalog_bundle.py
fi
T=$(mktemp -d "$B/build.XXXXXX")
trap 'rm -rf "$T"' EXIT
mkdir -p "$T"/{classes,assets,dex,tests}
python3 - "$T/assets/index.html" <<'PY'
from pathlib import Path
import sys,re
a=Path('assets')
s=(a/'index.html').read_text()
def inline_script(m):
    code=(a/m.group(1)).read_text()
    if '</script' in code.lower():
        raise ValueError('Unsafe inline script close in '+m.group(1))
    return '<script>\n'+code+'\n</script>'
s=re.sub(r'<link rel="stylesheet" href="([\w-]+\.css)">',lambda m:'<style>'+(a/m.group(1)).read_text()+'</style>',s)
s=re.sub(r'<script src="([\w-]+\.js)"></script>',inline_script,s)
if '<script src=' in s or '<link rel="stylesheet"' in s:raise ValueError('Missing inline resource')
Path(sys.argv[1]).write_text(s)
PY
cp "$T/assets/index.html" "$OUT/ClimbingBoard-0.4.2-Preview.html"
if command -v node >/dev/null; then
  for f in assets/*.js; do node --check "$f"; done
  for test_file in tests/*Test.js; do node "$test_file"; done
  if test -f tests/ui.js; then node tests/ui.js; fi
fi
javac --release 8 -encoding UTF-8 -cp "$JAR" -d "$T/classes" src/cn/climbingboard/*.java
javac --release 8 -encoding UTF-8 -cp "$T/classes" -d "$T/tests" tests/*.java
java -cp "$T/classes:$T/tests" cn.climbingboard.MatcherTest
if test -f tests/AngleTest.java; then java -cp "$T/classes:$T/tests" cn.climbingboard.AngleTest; fi
java -cp "$T/classes:$T/tests" cn.climbingboard.LightTest
java -cp "$T/classes:$T/tests" cn.climbingboard.RoomTest
if [[ "${CI:-}" == true ]]; then java -cp "$T/classes:$T/tests" cn.climbingboard.RoomTest --loopback; fi
cp licenses/*.txt "$T/assets/"
aapt2 compile --dir res -o "$T/res.zip"
aapt2 link -o "$T/base.apk" -I "$JAR" --manifest AndroidManifest.xml -A "$T/assets" "$T/res.zip"
# Add the already gzipped streams after aapt2 so their paths stay literal
# and Android can stream them straight from the APK without recompression.
mkdir -p "$T/offline/assets"
cp -R "$B/catalog" "$T/offline/assets/catalog"
(cd "$T/offline"; zip -q -0 "$T/base.apk" assets/catalog/manifest.json assets/catalog/*.sqlite.gz)
d8 --min-api 26 --lib "$JAR" --output "$T/dex" "$T"/classes/cn/climbingboard/*.class
(cd "$T/dex"; zip -q -0 "$T/base.apk" classes.dex)
zipalign -f -p 4 "$T/base.apk" "$T/unsigned.apk"
# Personal test builds use a local key. Never include the keystore in a source archive.
if [[ ! -e "$B/debug.jks" ]]; then
  keytool -genkeypair -noprompt -keystore "$B/debug.jks" -alias debug -keyalg RSA -keysize 3072 -validity 3650 -storepass android -keypass android -dname 'CN=ClimbingBoard Local Test'
fi
APK="$OUT/ClimbingBoard-0.4.2.apk"
apksigner sign --ks "$B/debug.jks" --ks-pass pass:android --key-pass pass:android --v4-signing-enabled false --out "$APK" "$T/unsigned.apk"
apksigner verify --verbose --print-certs "$APK"
zipalign -c 4 "$APK"
python3 - "$APK" <<'PYVERIFY'
import hashlib, json, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as apk:
    packs=json.loads(apk.read('assets/catalog/manifest.json'))['entries']
    if len(packs)!=11:
        raise SystemExit('Wrong pack count')
    for item in packs:
        info=apk.getinfo('assets/catalog/'+item['asset'])
        sha=hashlib.sha256()
        with apk.open(info) as f:
            for chunk in iter(lambda:f.read(1024**2),b''):
                sha.update(chunk)
        if info.compress_type != zipfile.ZIP_STORED or sha.hexdigest()!=item['sha256']:
            raise SystemExit('Catalog changed during packaging')
    print('Verified all 11 embedded catalog streams in the signed APK.')
PYVERIFY
aapt2 dump badging "$APK" | sed -n '1,25p'
