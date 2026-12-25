#!/bin/bash
# Builds the app around the game: compiles the Java, writes the manifest, and puts both into an existing MonkeyGo APK (which
# brings the icons and resources). The result is the base for signing/build-apk.sh, which adds the page, the version and the key.
# usage: build-base.sh <old.apk> <out.apk> <android-all.jar> <r8.jar>    (run it in the folder that holds src/ and res/)
set -e
W=$(mktemp -d);mkdir -p $W/cls $W/dex $W/res/values $W/res/mipmap $W/R
cat > $W/res/values/v.xml <<'V'
<resources><color name="jungle">#0d2418</color><style name="Game" parent="@android:style/Theme.DeviceDefault.NoActionBar.Fullscreen"/><public type="color" name="jungle" id="0x7f010000"/><public type="mipmap" name="ic_launcher" id="0x7f030000"/><public type="style" name="Game" id="0x7f040000"/></resources>
V
cp res/icon.png $W/res/mipmap/ic_launcher.png
aapt2 compile --dir $W/res -o $W/res.zip
aapt2 link -I "$3" --manifest AndroidManifest.xml --java $W/R -o $W/m.apk $W/res.zip
javac -nowarn -source 8 -target 8 -cp "$3" -d $W/cls src/com/fizzle/monkeygo/*.java $(find $W/R -name '*.java') 2>/dev/null
java -cp "$4" com.android.tools.r8.D8 --release --min-api 24 --lib "$3" --output $W/dex $(find $W/cls -name '*.class')
python3 -I - "$1" "$2" $W/m.apk $W/dex/classes.dex <<'P'
import sys,zipfile
old,out,m,dex=sys.argv[1:]
z=zipfile.ZipFile(old);o=zipfile.ZipFile(out,'w')
for i in z.infolist():
    if i.filename.startswith('META-INF/'):continue
    d=zipfile.ZipFile(m).read('AndroidManifest.xml') if i.filename=='AndroidManifest.xml' else open(dex,'rb').read() if i.filename=='classes.dex' else z.read(i)
    n=zipfile.ZipInfo(i.filename,(1980,1,1,0,0,0));n.compress_type=i.compress_type;o.writestr(n,d)
o.close()
P
rm -rf $W
