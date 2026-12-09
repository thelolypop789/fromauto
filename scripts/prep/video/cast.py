#!/usr/bin/env python3
"""ตัวละครแยกท่า (sprite) สำหรับแอนิเมชันใน promo.py — วาดด้วย Gemini บนพื้นเขียวล้วน แล้วเจาะพื้นหลังออกเป็น PNG โปร่งใส
เก็บใน assets/cast/<ชื่อ>.webp (commit ไว้ ใช้ซ้ำข้ามคลิป: หน้าตาตัวละครคงที่ ไม่ต้องจ่ายวาดใหม่)

  python3 -I cast.py                 # วาดท่าที่ยังไม่มี (ตาม POSES ด้านล่าง)
  python3 -I cast.py fai_cheer ...   # วาดใหม่เฉพาะท่า
  python3 -I cast.py --key fai_cheer # เจาะพื้นเขียวใหม่จากภาพดิบใน .cache/cast_raw (ไม่วาดใหม่)

ตัวละคร (ท่าแรกของแต่ละตัว = ต้นแบบหน้าตา ส่งเป็นภาพอ้างอิงให้ท่าอื่น):
  fai  = น้องไฟสีส้ม (ตัวเอก)      fah = แฝดสีฟ้า      prof = นักวิจัย (เสื้อกาวน์ แว่น)
"""
import base64, io, json, os, sys, urllib.request
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
FN = "https://diprxrkddsqmzzihjjwi.supabase.co/functions/v1/prep-media"
OUT = os.path.join(HERE, "assets", "cast")
RAW = os.path.join(HERE, ".cache", "cast_raw")
MASCOT = [os.path.join(REPO, "src/prep/mascot", f) for f in ("none-happy.webp", "none-think.webp")]

STYLE = (
    "Draw ONE character, full body, centered, facing the viewer, in a clean bold 2D cartoon style with thick dark outlines "
    "and flat colors (like a modern animated explainer video). The character design is the attached cute flame mascot: "
    "a round flame body with a pointed top, a cream-yellow face, small rosy cheeks, tiny arms and feet. "
    "Background: perfectly flat solid bright pure green (#00FF00, chroma-key green) filling the whole image, no texture, no gradient, no shadow, no floor, no other objects "
    "except what the character holds. Do not use any green color on the character. No text, letters or numbers.\n\nCHARACTER: "
)
BODY = {
    "fai": "an ORANGE-RED flame (same colors as the mascot), wearing nothing extra. ",
    "fah": "a SKY-BLUE flame (light blue body, same face style), wearing a small round pair of reading glasses. ",
    "kid": "a SMALL young YELLOW flame child (light yellow-orange body, much smaller and rounder than an adult, same face style), with a tiny hair tuft on top. ",
    "prof": "an older PURPLE flame scientist with a white lab coat, round glasses and a neat white mustache. ",
}
POSES = {   # ท่าแรกของแต่ละตัว = ต้นแบบ
    "fai_idle": "standing relaxed with a friendly smile, arms down.",
    "fai_phone": "holding a smartphone with both hands, looking at the screen happily and focused.",
    "fai_think": "holding a smartphone in one hand and scratching its head with the other, frowning hard, a big sweat drop on its face.",
    "fai_work": "wearing a yellow safety helmet and blue work overalls, holding a big wrench proudly in one hand, confident smile, ready to work in a factory.",
    "fai_hero": "dressed as an over-the-top superhero: a flowing red cape, a small black eye mask, hands on hips, chest puffed out, standing heroically with a confident grin.",
    "fai_sing": "singing very loudly and badly into a handheld microphone, eyes squeezed shut, mouth wide open, one arm flung out dramatically, a few music notes floating around.",
    "fai_stamp": "sitting behind nothing, wearing a neat white shirt and tie like a government clerk, slamming a big rubber stamp down with one hand, a tall tower of blank papers beside it, smug bored face.",
    "fai_bribe": "wearing a neat white shirt and tie like a government clerk, hiding a thick plain brown envelope stuffed with blank green paper notes behind its back with one hand, sly greedy grin, eyes glancing sideways suspiciously. No text or numbers anywhere.",
    "fai_sneak": "wearing a neat white shirt and tie like a government clerk, tiptoeing sneakily while hugging a plain open cardboard box overflowing with office supplies (pens, staplers, paper reams, a desk lamp), guilty nervous face, one sweat drop. No text or logos anywhere.",
    "fai_recall": "a closed book tucked under one arm, eyes shut tight, one finger pressed to its temple, concentrating hard to remember, a small sweat drop.",
    "fai_beach": "skipping work on vacation: wearing dark sunglasses and a bright flowery short-sleeve shirt, holding a coconut drink with a straw, a swim ring around its waist, carefree lazy grin.",
    "fai_cry": "wearing a neat white shirt and tie like a government clerk, crying loudly with big streams of tears, both hands clasped together begging, very sorry face.",
    "fai_cheer": "jumping with both arms raised high in celebration, eyes closed with a huge happy grin.",
    "fah_idle": "standing relaxed with a calm smile, arms down.",
    "fah_read": "holding a big open book (blank pages) with both hands, reading it seriously.",
    "fah_sleep": "standing but dozing off with eyes closed and mouth open, a big open book (blank pages) slipping from its hands.",
    "fah_shock": "shocked and panicking, eyes wide, mouth open, both hands on its cheeks, sweat drops flying.",
    "fah_wash": "wearing a small apron and yellow rubber gloves, scrubbing a white plate with a sponge, soap bubbles floating around, busy and focused.",
    "fah_boba": "happily drinking a big cup of bubble milk tea through a straw, eyes closed in bliss, little hearts floating around.",
    "fah_highlight": "proudly holding up an open book whose blank pages are completely covered in bright neon yellow, pink and green highlighter stripes, a big highlighter pen in the other hand, smug confident smile.",
    "fah_cheer": "jumping with both arms raised high in celebration, big happy smile.",
    "kid_cry": "standing alone and crying loudly, big tears streaming, mouth wide open, holding a small teddy bear.",
    "kid_happy": "smiling happily and waving one hand, holding a small teddy bear in the other.",
    "prof_point": "standing proudly and pointing one finger up as if explaining an important discovery, holding a clipboard in the other hand.",
}


def b64png(im):
    b = io.BytesIO(); im.save(b, "PNG"); return {"mime": "image/png", "data": base64.b64encode(b.getvalue()).decode()}


def key_green(im):
    """เจาะพื้นหลัง: Gemini มักให้พื้นเขียวหม่น/มีลาย ไม่ใช่ #00FF00 — อ่านสีพื้นจากขอบภาพ แล้วเจาะเฉพาะบริเวณที่คล้ายสีพื้น
    และต่อถึงขอบภาพ (flood fill) ส่วนข้างในตัวละครไม่โดน; ขอบไล่นุ่มตามระยะห่างสี; รวมเงาบนพื้นที่เป็นสีพื้นเข้มขึ้น"""
    from PIL import ImageDraw
    a = np.asarray(im.convert("RGB"), np.float32); h, w, _ = a.shape
    border = np.concatenate([a[:8].reshape(-1, 3), a[-8:].reshape(-1, 3), a[:, :8].reshape(-1, 3), a[:, -8:].reshape(-1, 3)])
    bg = np.median(border, 0)
    diff = a - bg
    # เงาบนพื้น = สีพื้นที่มืดลง: ตัดส่วนความสว่างออกก่อนวัดระยะ (เทียบสัดส่วนสี)
    lum = a.sum(2, keepdims=True) + 1; chroma = a / lum * bg.sum()
    dist = np.minimum(np.linalg.norm(diff, axis=2), np.linalg.norm(chroma - bg, axis=2) * 1.6)
    like = (dist < 55).astype(np.uint8) * 255
    m = Image.fromarray(like, "L").copy()   # copy: ภาพที่อ้างหน่วยความจำของ numpy ไม่รับ floodfill
    seeds = [(x, y) for x in range(0, w, 12) for y in (0, h - 1)] + [(x, y) for y in range(0, h, 12) for x in (0, w - 1)]
    for seed in seeds:   # ทุกจุดบนขอบที่ยังคล้ายพื้น (มุมภาพมักมี vignette สีเพี้ยน)
        if m.getpixel(seed) == 255: ImageDraw.floodfill(m, seed, 128)
    bgmask = np.asarray(m) == 128
    band = np.asarray(Image.fromarray(bgmask.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(7))) > 0   # ~3 px รอบพื้น
    alpha = np.where(bgmask, 0.0, np.where(band, np.clip((dist - 25) / 50, 0, 1), 1.0))
    out = Image.fromarray(np.dstack([a, alpha * 255]).astype(np.uint8), "RGBA")
    out.putalpha(out.split()[3].filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.6)))
    # เก็บเฉพาะก้อนตัวละคร (ก้อนที่ต่อกับกลางภาพ) — เศษมุมภาพ/จุดหลงที่ไม่ได้ต่อกับตัวทิ้งไป
    solid = out.split()[3].point(lambda v: 255 if v > 20 else 0).copy()
    sa = np.asarray(solid); ys, xs = np.nonzero(sa)
    if len(xs):
        k = np.argmin((xs - w / 2) ** 2 + (ys - h / 2) ** 2)
        ImageDraw.floodfill(solid, (int(xs[k]), int(ys[k])), 128)
        keep = Image.fromarray(((np.asarray(solid) == 128) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))
        out.putalpha(Image.fromarray((np.asarray(out.split()[3], np.float32) * (np.asarray(keep) > 0)).astype(np.uint8)))
    bb = out.split()[3].point(lambda v: 255 if v > 20 else 0).getbbox()
    return out.crop(bb) if bb else out


def save(name, raw):
    os.makedirs(OUT, exist_ok=True)
    sp = key_green(raw)
    if sp.height > 900: sp = sp.resize((int(sp.width * 900 / sp.height), 900), Image.LANCZOS)
    sp.save(os.path.join(OUT, name + ".webp"), "WEBP", quality=90, method=6)
    print(name, "ok", sp.size, flush=True)


def draw(name, sec):
    who = name.split("_")[0]
    refs = [b64png(Image.open(p).convert("RGBA")) for p in MASCOT[:1]]
    first = next(k for k in POSES if k.startswith(who + "_"))
    if name != first and os.path.exists(os.path.join(RAW, first + ".png")):   # ให้หน้าตาเหมือนท่าแรก
        refs.append(b64png(Image.open(os.path.join(RAW, first + ".png")).convert("RGB")))
        extra = " Keep EXACTLY the same character (colors, face, accessories) as in the last attached picture."
    else:
        extra = ""
    body = json.dumps({"action": "image", "prompt": STYLE + BODY[who] + POSES[name] + extra, "images": refs, "aspect": "3:4"}).encode()
    req = urllib.request.Request(FN, data=body, headers={"x-media-secret": sec, "Content-Type": "application/json"})
    d = json.load(urllib.request.urlopen(req, timeout=240))
    raw = Image.open(io.BytesIO(base64.b64decode(d["image"]))).convert("RGB")
    os.makedirs(RAW, exist_ok=True); raw.save(os.path.join(RAW, name + ".png"))
    save(name, raw)


def main():
    args = sys.argv[1:]
    if args[:1] == ["--key"]:
        for k in args[1:]: save(k, Image.open(os.path.join(RAW, k + ".png")).convert("RGB"))
        return
    sec = open(os.path.join(HERE, ".cache", "media_secret")).read().strip()
    todo = args or [k for k in POSES if not os.path.exists(os.path.join(OUT, k + ".webp"))]
    for k in todo:
        for a in range(3):
            try: draw(k, sec); break
            except Exception as e: print(k, "attempt", a + 1, "failed:", e, flush=True)


if __name__ == "__main__":
    main()
