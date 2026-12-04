#!/usr/bin/env python3
"""ภาพฉากการ์ตูนสำหรับคลิปโปรโมท (promo.py) — น้องไฟ (มาสคอต) เป็นตัวละคร วาดโดย Gemini ผ่าน prep-media action "image"
ไม่มีตัวหนังสือในภาพ (ตัวหนังสือทั้งหมดใส่ทีหลังด้วยโค้ด ไม่ให้ AI สะกดเพี้ยน)

  python3 -I promo_art.py <storyboard.json> [ชื่อภาพ ...]   # วาดภาพที่ยังไม่มี หรือเฉพาะที่ระบุ
→ .cache/art/<ชื่อ>.png (1080×1920)
ฉากอยู่ใน storyboard: "art": {"<ชื่อ>": "<คำบรรยายฉากภาษาอังกฤษ>"}
"""
import base64, io, json, os, sys, urllib.request
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
FN = "https://diprxrkddsqmzzihjjwi.supabase.co/functions/v1/prep-media"
OUT = os.path.join(HERE, ".cache", "art")
REFS = [os.path.join(REPO, "src/prep/mascot", f) for f in ("none-happy.webp", "teacher-happy.webp")]

STYLE = (
    "Use the attached cute 3D flame mascot as the character design for EVERY character: a round red-orange flame with a "
    "pointed top, a cream-yellow face, small rosy cheeks, tiny arms and feet. Different characters may have different flame "
    "colors (orange, blue, purple, yellow) and small accessories, but keep this exact body and face style. "
    "Draw ONE vertical 9:16 scene in a clean, bold 2D cartoon style with thick outlines and flat colors, like a modern "
    "animated explainer video. The illustration MUST fill the whole frame edge to edge (full-bleed background, no white margins, no border, no vignette). Leave the lower third of the picture fairly simple (subtitles go there). "
    "Do NOT write any text, letters, numbers or words anywhere in the image (blank books, blank papers, blank screens, blank signs).\n\nSCENE: "
)


def refs():
    out = []
    for p in REFS:
        b = io.BytesIO(); Image.open(p).convert("RGBA").save(b, "PNG")
        out.append({"mime": "image/png", "data": base64.b64encode(b.getvalue()).decode()})
    return out


def draw(name, scene, rf, sec):
    body = json.dumps({"action": "image", "prompt": STYLE + scene, "images": rf, "aspect": "9:16"}).encode()
    req = urllib.request.Request(FN, data=body, headers={"x-media-secret": sec, "Content-Type": "application/json"})
    d = json.load(urllib.request.urlopen(req, timeout=240))
    img = Image.open(io.BytesIO(base64.b64decode(d["image"]))).convert("RGB")
    w, h = img.size; tw = min(w, int(h * 9 / 16)); th = int(tw * 16 / 9)
    img = img.crop(((w - tw) // 2, (h - th) // 2, (w - tw) // 2 + tw, (h - th) // 2 + th)).resize((1080, 1920), Image.LANCZOS)
    os.makedirs(OUT, exist_ok=True); img.save(os.path.join(OUT, name + ".png"))
    print(name, "ok", flush=True)


def main():
    sb = json.load(open(sys.argv[1], encoding="utf-8"))
    only = sys.argv[2:]
    todo = only or [k for k in sb["art"] if not os.path.exists(os.path.join(OUT, k + ".png"))]
    sec = open(os.path.join(HERE, ".cache", "media_secret")).read().strip(); rf = refs()
    for k in todo:
        for a in range(3):
            try: draw(k, sb["art"][k], rf, sec); break
            except Exception as e: print(k, "attempt", a + 1, "failed:", e, flush=True)


if __name__ == "__main__":
    main()
