# 50 talik varaqni (10×5) kesib, har bir obyektni shaffof PNG qiladi.
# Foydalanish: python3 tools/cut50.py <varaq-kaliti> <rasm.jpg> <chiqish-papka>
import sys, json, re, os, numpy as np, cv2
from scipy import ndimage as nd
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import importlib.util
spec = importlib.util.spec_from_file_location("cutobj", os.path.join(os.path.dirname(__file__), "cutobj_lib.py")); co = importlib.util.module_from_spec(spec); spec.loader.exec_module(co)
key, src, out = sys.argv[1:4]
names = json.load(open(os.path.join(os.path.dirname(__file__), "obj50.json")))[key]
im = np.asarray(Image.open(src).convert("RGB")); H, W, _ = im.shape
COLS, ROWS = (5, 5) if len(names) == 25 else (10, 5)  # portretlar 5×5, obyektlar 10×5
g = im.astype(np.int16); fg = (255 * 3 - g.sum(2) > 40) | ((g.max(2) - g.min(2)) > 18)
fg = nd.binary_opening(fg, iterations=1); fg = nd.binary_dilation(fg, iterations=3)
lb, n = nd.label(fg); objs = nd.find_objects(lb); cms = nd.center_of_mass(fg, lb, range(1, n + 1)); sz = nd.sum(fg, lb, range(1, n + 1))
cells = {}
# Ustun/qator markazlarini portretlarning o'zidan topamiz (rasm teng taqsimlanmagan bo'lishi mumkin)
big = [(cy, cx) for (cy, cx), s in zip(cms, sz) if s > np.percentile(sz, 90) * 0.25]
def centers(v, k, L):
    c = np.linspace(L / k / 2, L - L / k / 2, k)
    for _ in range(30):
        a = np.argmin(np.abs(np.array(v)[:, None] - c[None]), 1)
        c = np.array([np.mean([x for x, j in zip(v, a) if j == i]) if (a == i).any() else c[i] for i in range(k)])
    return c
XC = centers([b[1] for b in big], COLS, W); YC = centers([b[0] for b in big], ROWS, H)
CW, CH = W / COLS, H / ROWS
for i, (sl, (cy, cx), s) in enumerate(zip(objs, cms, sz)):
    if s < 60: continue
    y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
    if (x1 - x0) > 1.4 * CW or (y1 - y0) > 1.4 * CH:  # bir nechta katakka yoyilgan (nur/soya bilan qo'shilgan) — katak bo'yicha bo'lamiz
        for r in range(int(y0 // CH), min(ROWS, int((y1 - 1) // CH) + 1)):
            for c in range(int(x0 // CW), min(COLS, int((x1 - 1) // CW) + 1)):
                ys0, ys1, xs0, xs1 = int(r * CH), int((r + 1) * CH), int(c * CW), int((c + 1) * CW)
                sub = lb[ys0:ys1, xs0:xs1] == i + 1
                if sub.sum() < 400: continue
                yy, xx = np.nonzero(sub); n += 1; lb[ys0:ys1, xs0:xs1][sub] = n
                cells.setdefault((r, c), []).append((ys0 + yy.min(), ys0 + yy.max() + 1, xs0 + xx.min(), xs0 + xx.max() + 1, n))
        continue
    c = int(np.argmin(np.abs(XC - cx))); r = int(np.argmin(np.abs(YC - cy)))
    y0, y1, x0, x1 = sl[0].start, sl[0].stop, sl[1].start, sl[1].stop
    cells.setdefault((r, c), []).append((y0, y1, x0, x1, i + 1))
os.makedirs(out, exist_ok=True); res = []
for idx, nm in enumerate(names):
    r, c = divmod(idx, COLS); parts = cells.get((r, c), [])
    if not parts: print("BO'SH", idx, nm["uz"]); continue
    y0 = min(p[0] for p in parts); y1 = max(p[1] for p in parts); x0 = min(p[2] for p in parts); x1 = max(p[3] for p in parts)
    m = np.isin(lb[y0:y1, x0:x1], [p[4] for p in parts])
    crop = np.where(m[..., None], im[y0:y1, x0:x1], 255).astype(np.uint8)
    pad = 40; crop = cv2.copyMakeBorder(crop, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=(255, 255, 255))
    sc = 3 if max(crop.shape[:2]) < 450 else 2
    crop = cv2.resize(crop, None, fx=sc, fy=sc, interpolation=cv2.INTER_CUBIC)
    tmp = f"/tmp/c50_{key}_{idx}.png"; Image.fromarray(crop).save(tmp)
    oid = re.sub(r"[^a-z0-9]+", "-", nm["en"].lower()).strip("-")
    w, h = co.cut(tmp, f"{out}/{oid}.png")
    res.append({"id": oid, "uz": nm["uz"], "w": w, "h": h, "row": r, "col": c})  # kalitlar import_obj.py da
json.dump(res, open(f"{out}/{key}.json", "w"), ensure_ascii=False)
print(key, len(res))
