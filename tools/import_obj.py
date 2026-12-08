# Kesilgan obyektlarni (tools/cut50.py natijasi) public/obj va src/objects.js ga qo'shadi.
# Foydalanish: python3 tools/import_obj.py <papka> <varaq-kaliti>:<fan|-> ...   (fan "-" = fansiz, masalan shaxslar)
import sys, json, re, shutil
from PIL import Image
import imagequant
import os
SKIP = set(filter(None, os.environ.get("SKIP", "").split(",")))
src = json.load(open("tools/obj50.json")); folder = sys.argv[1]
BAD = {"kalit", "key", "level", "cloud", "server", "spring", "stand", "bar", "cell", "ruler", "seal", "crown"}
txt = open("src/objects.js").read(); m = re.search(r"export const OBJECTS = (\[.*\]);", txt, re.S); cur = json.loads(m.group(1)); have = {o["id"]: o for o in cur}
for arg in sys.argv[2:]:
    key, fan = arg.split(":"); fan = None if fan == "-" else fan
    for o in src[key]:
        if re.sub(r"[^a-z0-9]+", "-", o["en"].lower()).strip("-") in SKIP: continue
        oid = re.sub(r"[^a-z0-9]+", "-", o["en"].lower()).strip("-")
        im = Image.open(f"{folder}/{oid}.png").convert("RGBA"); im.thumbnail((720, 720), Image.LANCZOS)
        imagequant.quantize_pil_image(im, dithering_level=0.8, max_colors=256, min_quality=0, max_quality=92).save(f"public/obj/{oid}.png", optimize=True)
        uz = o["uz"].lower().replace("ʻ", "'").replace("’", "'")
        keys = [x for x in dict.fromkeys(o.get("keys", []) + [uz, o["en"].lower()]) if x not in BAD and len(x) >= 2]
        e = {"id": oid, "title": o["uz"][:1].upper() + o["uz"][1:], "keys": keys, "fan": fan, "w": im.width, "h": im.height}
        if o.get("person"): e["person"] = True
        if oid in have and have[oid].get("fan") != fan: e["fan"] = None
        have[oid] = e
head = txt.split("export const OBJECTS")[0]
open("src/objects.js", "w").write(head + "export const OBJECTS = " + json.dumps(list(have.values()), ensure_ascii=False) + ";\n")
print(len(have))
