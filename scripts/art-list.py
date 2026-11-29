# assets/art にある絵の一覧を js/art-list.js に書き出す（絵を足したら実行する）
#   python scripts/art-list.py
import os
import json

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
art = sorted(f[:-4] for f in os.listdir(os.path.join(root, 'assets', 'art')) if f.endswith('.jpg'))
js = '// scripts/art-list.py が作る。絵ができているカードの id\nexport const ART_IDS = ' + json.dumps(art) + ';\n'
open(os.path.join(root, 'js', 'art-list.js'), 'w', encoding='utf-8').write(js)
print(len(art), '枚')
