"""Packs app/ into MinhaTV.wgt (unsigned): TizenBrew Installer signs it with your Samsung certificate on install.

    python3 build.py
"""
import os
import re
import zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(ROOT, 'app')
OUT = os.path.join(ROOT, 'MinhaTV.wgt')

with open(os.path.join(APP, 'config.xml'), encoding='utf-8') as f:
    version = re.search(r'<widget[^>]*version="([\d.]+)"', f.read()).group(1)

with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED) as z:
    for base, _, files in os.walk(APP):
        for name in sorted(files):
            path = os.path.join(base, name)
            z.write(path, os.path.relpath(path, APP).replace(os.sep, '/'))

print('Built %s (Minha TV %s, %d KB, not signed)' % (os.path.basename(OUT), version, os.path.getsize(OUT) // 1024))
