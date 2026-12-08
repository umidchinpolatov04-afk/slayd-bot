# 3D model qo'shish: python3 -I tools/add3d.py <fayl.glb> <id> "<nom>" "<kalit1,kalit2>" [fan] [credit]
# GLB markazlanadi, zaxira PNG chiziladi (three.js), public/3d/ ga yoziladi va src/models3d.js ga qo'shiladi
import sys, json, struct, subprocess, os, io
from PIL import Image
src, mid, title, keys = sys.argv[1:5]; fan = sys.argv[5] if len(sys.argv) > 5 else ""; credit = sys.argv[6] if len(sys.argv) > 6 else ""
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R3D = '/tmp/r3d'  # three.js o'rnatilgan papka (npm i three@0.160.0)
def render(glb, out):
    r = subprocess.run(['python3', '-I', os.path.join(ROOT, 'tools/render3d.py'), glb, out, '0'], cwd=R3D, capture_output=True, text=True)
    return json.loads(r.stdout.strip().splitlines()[-1])
b = open(src, 'rb').read()
cl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + cl]); rest = b[20 + cl:]
info = render(src, '/tmp/_m.png')
c = info['center']; E = max(info['size'])
if max(abs(x) for x in c) > E * 0.02:  # markazga keltirish: yangi ildiz tugun
    sc = j['scenes'][j.get('scene', 0)]
    j['nodes'].append({'name': 'center', 'translation': [-x for x in c], 'children': sc['nodes']})
    sc['nodes'] = [len(j['nodes']) - 1]
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    b = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + len(rest)) + struct.pack('<I4s', len(js), b'JSON') + js + rest
YAW = float(os.environ.get('YAW', '0'))  # oldindan ko'rinadigan tomonni tanlash (gradus, Y o'qi atrofida)
if YAW:
    import math
    cl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + cl]); rest = b[20 + cl:]
    sc = j['scenes'][j.get('scene', 0)]; h = math.radians(YAW) / 2
    j['nodes'].append({'name': 'yaw', 'rotation': [0, math.sin(h), 0, math.cos(h)], 'children': sc['nodes']}); sc['nodes'] = [len(j['nodes']) - 1]
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    b = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + len(rest)) + struct.pack('<I4s', len(js), b'JSON') + js + rest
open(os.path.join(ROOT, f'public/3d/{mid}.glb'), 'wb').write(b)
open('/tmp/_c.glb', 'wb').write(b); info = render('/tmp/_c.glb', '/tmp/_m.png')
im = Image.open('/tmp/_m.png').convert('RGBA'); bb = im.getbbox(); im = im.crop(bb); im.thumbnail((900, 900))
im.save(os.path.join(ROOT, f'public/3d/{mid}.png'), optimize=True)
p = os.path.join(ROOT, 'src/models3d.js'); s = open(p).read() if os.path.exists(p) else ''
L = json.loads(s.split('= ', 1)[1].rsplit(';', 1)[0]) if s else []
L = [m for m in L if m['id'] != mid] + [{'id': mid, 'title': title, 'keys': [k.strip().lower() for k in keys.split(',') if k.strip()], 'fan': fan, 'E': round(max(info['size']), 4), 'w': im.width, 'h': im.height, 'credit': credit}]
open(p, 'w').write('// 3D modellar bazasi (tools/add3d.py yozadi): PowerPoint ichida aylanadigan obyektlar\nexport const MODELS3D = ' + json.dumps(L, ensure_ascii=False, indent=0) + ';\n')
print('ok', mid, info, im.size, len(b))
