#!/usr/bin/env bash
# تطبيق الموظفين للآيفون: نسخة ويب من نفس الكود تتفتح من byraslan.vercel.app/m وتتضاف للشاشة الرئيسية من Safari.
# شغّلها بعد أي تعديل في staff-app عشان النسخة دي تتحدّث: bash scripts/export-staff-web.sh
set -e
cd "$(dirname "$0")/../staff-app"
npm i --no-save --no-audit --no-fund --legacy-peer-deps react-native-web@~0.21.0 react-dom@19.1.0 @expo/metro-runtime@~6.1.2 >/dev/null
rm -rf /tmp/staffweb && npx expo export -p web --output-dir /tmp/staffweb >/dev/null
rm -rf ../public/m && mkdir -p ../public/m && cp -r /tmp/staffweb/. ../public/m/
cp assets/icon.png ../public/m/icon.png
cat > ../public/m/manifest.webmanifest <<'J'
{"name":"باي رسلان — الموظفين","short_name":"الموظفين","start_url":"/m/","scope":"/m/","display":"standalone","dir":"rtl","lang":"ar","background_color":"#0D0D0D","theme_color":"#0D0D0D","icons":[{"src":"/m/icon.png","sizes":"1024x1024","type":"image/png","purpose":"any"}]}
J
python3 - <<'P'
p='../public/m/index.html'; s=open(p).read()
s=s.replace('<html lang="ar">','<html lang="ar" dir="rtl">')
s=s.replace('<meta httpEquiv="X-UA-Compatible" content="IE=edge" />','')
s=s.replace('content="width=device-width, initial-scale=1, shrink-to-fit=no"','content="width=device-width, initial-scale=1, viewport-fit=cover"')
s=s.replace('</head>','<link rel="manifest" href="/m/manifest.webmanifest" /><link rel="apple-touch-icon" href="/m/icon.png" /><meta name="apple-mobile-web-app-capable" content="yes" /><meta name="mobile-web-app-capable" content="yes" /><meta name="apple-mobile-web-app-status-bar-style" content="black" /><meta name="apple-mobile-web-app-title" content="الموظفين" /></head>')
open(p,'w').write(s)
P
echo "public/m جاهز"
