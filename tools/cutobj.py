import sys, numpy as np, cv2
from scipy import ndimage as nd
from PIL import Image
def cut(src, dst, thr=22):
    im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32); H, W, _ = im.shape
    # fon modeli: chetdagi piksellardan 2-darajali sirt
    b = 12; ys, xs = np.mgrid[0:H, 0:W]
    m = np.zeros((H, W), bool); m[:b] = m[-b:] = True; m[:, :b] = m[:, -b:] = True
    X = np.stack([np.ones(m.sum()), xs[m]/W, ys[m]/H, (xs[m]/W)**2, (ys[m]/H)**2, xs[m]*ys[m]/W/H], 1)
    A = np.stack([np.ones(H*W), xs.ravel()/W, ys.ravel()/H, (xs.ravel()/W)**2, (ys.ravel()/H)**2, xs.ravel()*ys.ravel()/W/H], 1)
    bg = np.stack([(A @ np.linalg.lstsq(X, im[..., c][m], rcond=None)[0]).reshape(H, W) for c in range(3)], -1)
    lab = cv2.cvtColor(im.astype(np.uint8), cv2.COLOR_RGB2LAB).astype(np.float32); lbg = cv2.cvtColor(np.clip(bg, 0, 255).astype(np.uint8), cv2.COLOR_RGB2LAB).astype(np.float32)
    d = lab - lbg; dist = np.sqrt((d[..., 0] * 0.5) ** 2 + d[..., 1] ** 2 + d[..., 2] ** 2)  # yorug'lik (soya) kamroq hisoblanadi
    fg = dist > thr
    g = cv2.cvtColor(im.astype(np.uint8), cv2.COLOR_RGB2GRAY); g = cv2.GaussianBlur(g, (0, 0), 1.2)
    ed = cv2.Canny(g, 18, 45) > 0; ed = nd.binary_dilation(ed, iterations=3)
    fg = fg | ed; fg[:b] = fg[-b:] = False; fg[:, :b] = fg[:, -b:] = False
    fg = nd.binary_closing(fg, iterations=10); fg = nd.binary_fill_holes(fg); fg = nd.binary_opening(fg, iterations=4)
    # GrabCut bilan aniqlash
    k = 900 / max(H, W); sm = cv2.resize(im.astype(np.uint8), None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    fs = cv2.resize(fg.astype(np.uint8), (sm.shape[1], sm.shape[0]), interpolation=cv2.INTER_NEAREST) > 0
    gm = np.full(fs.shape, cv2.GC_PR_BGD, np.uint8); gm[fs] = cv2.GC_PR_FGD; gm[nd.binary_erosion(fs, iterations=12)] = cv2.GC_FGD
    gm[:4] = gm[-4:] = cv2.GC_BGD; gm[:, :4] = gm[:, -4:] = cv2.GC_BGD
    try:
        bgm = np.zeros((1, 65), np.float64); fgm = np.zeros((1, 65), np.float64)
        cv2.grabCut(cv2.cvtColor(sm, cv2.COLOR_RGB2BGR), gm, None, bgm, fgm, 5, cv2.GC_INIT_WITH_MASK)
        gc = (gm == cv2.GC_FGD) | (gm == cv2.GC_PR_FGD)
        fg = cv2.resize(gc.astype(np.uint8), (W, H), interpolation=cv2.INTER_LINEAR) > 0
    except Exception as e: print('gc', e)
    # ichki teshiklar: faqat kichiklarini to'ldiramiz (oyoqlar orasidagi fon qolsin)
    holes = nd.binary_fill_holes(fg) & ~fg; hl, hn = nd.label(holes); hs = nd.sum(holes, hl, range(1, hn + 1))
    fg = fg | np.isin(hl, [i + 1 for i, v in enumerate(hs) if v < fg.sum() * 0.01])
    # soya: fonga yaqin, kulrang, past to'yinganlik va obyekt chetida
    sat = (im.max(2) - im.min(2)); shadow = (dist < thr * 1.3) & (sat < 18) & (np.abs(im.mean(2) - bg.mean(2)) < 45)
    fg = fg & ~(shadow & ~nd.binary_erosion(fg, iterations=25))
    fg = nd.binary_opening(fg, iterations=2)
    lb, n = nd.label(fg); sz = nd.sum(fg, lb, range(1, n + 1))
    keep = np.isin(lb, [i + 1 for i, s in enumerate(sz) if s > max(sz) * 0.02]); fg = keep
    a = cv2.GaussianBlur(fg.astype(np.float32), (0, 0), 1.6); a = np.clip((a - 0.15) / 0.7, 0, 1)
    rgba = np.dstack([im.astype(np.uint8), (a * 255).astype(np.uint8)]); out = Image.fromarray(rgba, 'RGBA')
    out = out.crop(out.getbbox()); out.thumbnail((1100, 1100), Image.LANCZOS); out.save(dst, optimize=True); return out.size
ids = "skelet yurak miya koz tish hujayra-hayvon opka hujayra-osimlik dnk gul bakteriya virus raketa teleskop elektr-motor magnit lampochka".split()
files = sys.argv[1:]
for i, f in zip(ids, files): print(i, cut(f, f'out/{i}.png'))
