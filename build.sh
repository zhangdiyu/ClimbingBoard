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
T=$(mktemp -d "$B/build.XXXXXX")
trap 'rm -rf "$T"' EXIT
mkdir -p "$T"/{classes,assets,dex,tests}
python3 - "$T/assets/index.html" <<'PY'
from pathlib import Path
import sys
a=Path('assets')
s=(a/'index.html').read_text()
s=s.replace('<link rel="stylesheet" href="style.css">','<style>'+(a/'style.css').read_text()+'</style>')
s=s.replace('<link rel="stylesheet" href="routes.css">','<style>'+(a/'routes.css').read_text()+'</style>')
for name in ('catalog','holds','examples','app','log','routes'):
    s=s.replace('<script src="'+name+'.js"></script>','<script>\n'+(a/(name+'.js')).read_text()+'\n</script>')
Path(sys.argv[1]).write_text(s)
PY
cp "$T/assets/index.html" "$OUT/ClimbingBoard-0.2.0-Preview.html"
if command -v node >/dev/null; then
  for f in assets/*.js; do node --check "$f"; done
  node tests/HoldsTest.js
  node tests/RouteTest.js
  node tests/LogbookTest.js
  if test -f tests/ui.js; then node tests/ui.js; fi
fi
javac --release 8 -encoding UTF-8 -cp "$JAR" -d "$T/classes" src/cn/climbingboard/*.java
javac --release 8 -encoding UTF-8 -cp "$T/classes" -d "$T/tests" tests/*.java
java -cp "$T/classes:$T/tests" cn.climbingboard.MatcherTest
if test -f tests/AngleTest.java; then java -cp "$T/classes:$T/tests" cn.climbingboard.AngleTest; fi
java -cp "$T/classes:$T/tests" cn.climbingboard.LightTest
cp licenses/*.txt "$T/assets/"
aapt2 compile --dir res -o "$T/res.zip"
aapt2 link -o "$T/base.apk" -I "$JAR" --manifest AndroidManifest.xml -A "$T/assets" "$T/res.zip"
d8 --min-api 26 --lib "$JAR" --output "$T/dex" "$T"/classes/cn/climbingboard/*.class
(cd "$T/dex"; zip -q -0 "$T/base.apk" classes.dex)
zipalign -f -p 4 "$T/base.apk" "$T/unsigned.apk"
# Personal test builds use a local key. Never include the keystore in a source archive.
if [[ ! -e "$B/debug.jks" ]]; then
  keytool -genkeypair -noprompt -keystore "$B/debug.jks" -alias debug -keyalg RSA -keysize 3072 -validity 3650 -storepass android -keypass android -dname 'CN=ClimbingBoard Local Test'
fi
APK="$OUT/ClimbingBoard-0.2.0.apk"
apksigner sign --ks "$B/debug.jks" --ks-pass pass:android --key-pass pass:android --v4-signing-enabled false --out "$APK" "$T/unsigned.apk"
apksigner verify --verbose --print-certs "$APK"
zipalign -c 4 "$APK"
aapt2 dump badging "$APK" | sed -n '1,25p'
