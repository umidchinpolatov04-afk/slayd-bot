# Obyekt ichida qolib ketgan tekis oq fon bo'laklarini (oyoqlar orasi, halqalar) shaffof qiladi
import sys, numpy as np, cv2
from scipy import ndimage as nd
from PIL import Image
def fix(path, out):
    im = np.asarray(Image.open(path).convert("RGBA")).astype(np.float32); rgb, a = im[..., :3], im[..., 3]
    g = rgb.mean(2); mu = cv2.blur(g, (7, 7)); sd = np.sqrt(np.maximum(cv2.blur(g * g, (7, 7)) - mu * mu, 0))
    flat = (rgb.min(2) >= 251) & (sd < 1.0) & (a > 0)
    flat = nd.binary_opening(flat, iterations=2)
    lb, n = nd.label(flat); tot = (a > 0).sum()
    if n:
        sz = nd.sum(flat, lb, range(1, n + 1))
        mn = rgb.min(2); ok = []
        for i, s in enumerate(sz):
            if s <= max(250, tot * 0.002): continue
            reg = lb == i + 1; ring = nd.binary_dilation(reg, iterations=14) & ~reg & (a > 0)
            if ring.sum() and (mn[ring] < 150).mean() > 0.035: ok.append(i + 1)  # atrofida qoramtir kontur bor — haqiqiy fon teshigi (oq obyekt yaltirog'ida kontur bo'lmaydi)
        kill = np.isin(lb, ok)
        kill = nd.binary_dilation(kill, iterations=2) & (rgb.min(2) >= 228)
        k2 = cv2.GaussianBlur(kill.astype(np.float32), (0, 0), 1.2)
        a = a * (1 - np.clip(k2 * 1.6, 0, 1))
    o = np.dstack([rgb, a]).astype(np.uint8); Image.fromarray(o, "RGBA").save(out, optimize=True)
for p in sys.argv[2:]: fix(p, f"{sys.argv[1]}/{p.split('/')[-1]}")
