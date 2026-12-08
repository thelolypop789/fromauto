#!/usr/bin/env python3
"""คลิปโปรโมทแนว "เล่าเรื่อง → ฉากใกล้ตัว → แอปเป็นทางแก้" (แนวตั้ง 1080×1920, เสียง Gemini TTS)
ต่างจาก note.py (คลิปสรุปพื้นครีม): ฉากการ์ตูนเต็มจอ (promo_art.py) + ซับตัวใหญ่ทีละคำ + กราฟเคลื่อนไหว + จอแอปจริงในกรอบมือถือ

  python3 -I promo_art.py storyboards/<id>.json            # วาดฉาก (ครั้งแรก)
  python3 -I promo.py storyboards/<id>.json out/s.png --still 12.5
  python3 -I promo.py storyboards/<id>.json out/<id>.mp4

ชนิดฉาก (type): art {art, zoom:[a,b], banner?, tag?:[เล็ก, ใหญ่], bubble?:{at,text,x,y}, brand?:{at,text}}
                curve {mode: forget|spaced, pill?:{at,text}} · phone {art, shot: ชื่อภาพใน public/prep/welcome/img, focus?:[x0,y0,x1,y1], steps?:{at,items}}
"say" = ประโยคพากย์, "caps" = ข้อความซับแทนประโยคนั้น (null = ใช้ say)
"""
import argparse, json, math, os, subprocess, sys
from functools import lru_cache
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import story
from lib import W, H, REPO, CREAM, GOLD, INK, MAROON, GREEN, RED, text_img, text_w, pill, prog, ease_out, ease_in_out, back_out, _tokens, burst

FPS = 30
CAP_Y = 1400          # กลางซับ: เหนือปุ่มของ TikTok (ล่าง ~1550+)
NAVY = (0x16, 0x1B, 0x3A)

# ---------------------------------------------------------------- assets
@lru_cache(None)
def art(name): return Image.open(os.path.join(HERE, ".cache", "art", name + ".png")).convert("RGB")

@lru_cache(None)
def art_dim(name):  # ฉากหลังของจอมือถือ: เบลอ + มืดลง
    im = art(name).filter(ImageFilter.GaussianBlur(14))
    return Image.blend(im, Image.new("RGB", im.size, (20, 10, 20)), 0.45)

@lru_cache(None)
def phone(shot, sw=560):
    s = Image.open(os.path.join(REPO, "public/prep/welcome/img", shot + ".webp")).convert("RGB")
    sh = int(s.height * sw / s.width); s = s.resize((sw, sh), Image.LANCZOS)
    b = 18; im = Image.new("RGBA", (sw + 2 * b, sh + 2 * b), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, im.width - 1, im.height - 1], radius=64, fill=(18, 18, 24, 255))
    m = Image.new("L", s.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, sw - 1, sh - 1], radius=48, fill=255)
    im.paste(s, (b, b), m)
    return im, b

def shadow(im, blur=18, op=110):
    a = im.split()[3].point(lambda v: v * op // 255)
    sh = Image.new("RGBA", im.size, (0, 0, 0, 0)); sh.putalpha(a)
    pad = blur * 3; out = Image.new("RGBA", (im.width + 2 * pad, im.height + 2 * pad), (0, 0, 0, 0))
    out.alpha_composite(sh, (pad, pad + 16)); out = out.filter(ImageFilter.GaussianBlur(blur))
    out.alpha_composite(im, (pad, pad)); return out, pad

def put(c, im, cx, cy, s=1.0, alpha=1.0, rot=0.0):
    if s <= 0.01 or alpha <= 0.01: return
    if s != 1: im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.BILINEAR)
    if rot: im = im.rotate(rot, Image.BICUBIC, expand=True)
    if alpha < 1: a = im.split()[3].point(lambda v: int(v * alpha)); im = im.copy(); im.putalpha(a)
    c.alpha_composite(im, (int(cx - im.width / 2), int(cy - im.height / 2)))

def pop_s(t, t0, d=0.35): return back_out(prog(t, t0, d)) if t >= t0 else 0.0

# ---------------------------------------------------------------- overlays
@lru_cache(None)
def banner_img(txt):
    lines = txt.split("\n"); ims = [text_img(l, 66, 800, (255, 255, 255)) for l in lines]
    bw = max(i.width for i in ims) + 90; bh = 92 * len(ims) + 50
    im = Image.new("RGBA", (bw, bh), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 8, bw - 1, bh - 1], radius=30, fill=(0x7A, 0x10, 0x1E, 255))
    d.rounded_rectangle([0, 0, bw - 1, bh - 9], radius=30, fill=(0xD8, 0x2A, 0x2A, 255))
    y = 16
    for i in ims: im.alpha_composite(i, ((bw - i.width) // 2, y)); y += 92
    return shadow(im)[0]

@lru_cache(None)
def bubble_img(txt):
    ti = text_img(txt, 58, 800, INK); bw, bh = ti.width + 80, ti.height + 30
    im = Image.new("RGBA", (bw, bh + 40), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, bw - 1, bh - 1], radius=44, fill=(255, 255, 255, 255), outline=(30, 30, 30, 255), width=6)
    d.polygon([(bw * 0.3, bh - 6), (bw * 0.3 + 50, bh - 6), (bw * 0.3 + 6, bh + 36)], fill=(255, 255, 255, 255), outline=(30, 30, 30, 255))
    d.line([(bw * 0.3 + 4, bh - 3), (bw * 0.3 + 46, bh - 3)], fill=(255, 255, 255, 255), width=8)
    im.alpha_composite(ti, (40, 12)); return im

@lru_cache(None)
def brand_img(txt):
    ti = text_img(txt, 54, 800, (255, 255, 255)); bw, bh = ti.width + 90, 120
    im = Image.new("RGBA", (bw, bh + 10), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 10, bw - 1, bh + 9], radius=60, fill=(0x5A, 0x0C, 0x18, 255))
    d.rounded_rectangle([0, 0, bw - 1, bh - 1], radius=60, fill=(*MAROON, 255), outline=(*GOLD, 255), width=5)
    im.alpha_composite(ti, ((bw - ti.width) // 2, (bh - ti.height) // 2 + 2)); return shadow(im)[0]

# ---------------------------------------------------------------- captions (ตัวใหญ่ ขึ้นทีละกลุ่มคำ)
CAP_SIZE, CAP_MAX = 92, 900

def cap_groups(txt):
    toks = [t for t in _tokens(txt)]; out, cur = [], ""
    for tk in toks:
        nxt = (cur + tk)
        if cur.strip() and (text_w(nxt.strip(), CAP_SIZE, 800) > CAP_MAX or (len(cur.strip()) >= 7 and tk.isspace())):
            out.append(cur.strip()); cur = tk.lstrip()
        else: cur = nxt
    if cur.strip(): out.append(cur.strip())
    # รวมกลุ่มสั้นมาก (1–2 ตัว) เข้ากับกลุ่มก่อนหน้าถ้ายังพอดีบรรทัด
    m = []
    for g in out:
        j = (m[-1] + " " + g) if m and (m[-1] + " " + g) in txt else (m[-1] + g if m else g)
        if m and len(g) <= 3 and text_w(j, CAP_SIZE, 800) <= CAP_MAX: m[-1] = j
        else: m.append(g)
    return m

def make_caps(sb, times):
    caps = []
    for si, sc in enumerate(sb["scenes"]):
        for pi, say in enumerate(sc["say"]):
            txt = (sc.get("caps") or [None] * 99)[pi] or say
            a, b = times[(si, pi)]; gs = cap_groups(txt); L = sum(len(g) for g in gs); t = a
            if not gs: continue   # caps = " " → ไม่มีซับช่วงนี้ (เช่น ช่วงนับถอยหลังควิซ)
            hl = tuple(sb.get("hl", [])) + tuple(sc.get("hl", []))
            for g in gs:
                d = (b - a) * len(g) / L; caps.append((t, t + d, g, hl)); t += d
            caps[-1] = (caps[-1][0], b + 0.18, caps[-1][2], hl)
    return caps

HL = (255, 214, 64)   # สีคำสำคัญในซับ

@lru_cache(512)
def cap_img(g, hl=()):
    """ซับ; คำใน hl (storyboard/ฉาก "hl": [...]) เป็นสีเหลือง"""
    segs, i = [], 0
    while i < len(g):
        hits = [(g.find(w, i), w) for w in hl if w and g.find(w, i) >= 0]
        if not hits: segs.append((g[i:], False)); break
        j, w = min(hits, key=lambda h: (h[0], -len(h[1])))
        if j > i: segs.append((g[i:j], False))
        segs.append((w, True)); i = j + len(w)
    if len(segs) == 1 and not segs[0][1]: return text_img(g, CAP_SIZE, 800, (255, 255, 255), 9, (20, 12, 24))
    ims = [text_img(s, CAP_SIZE, 800, HL if k else (255, 255, 255), 9, (20, 12, 24)) for s, k in segs]
    pad = 2 * 9 + 8; out = Image.new("RGBA", (sum(m.width - pad for m in ims) + pad, max(m.height for m in ims)), (0, 0, 0, 0)); x = 0
    for m in ims: out.alpha_composite(m, (x, 0)); x += m.width - pad
    return out

def draw_cap(c, caps, t):
    cur = [x for x in caps if x[0] - 0.03 <= t < x[1]]
    if not cur: return
    a, b, g, hl = cur[-1]; s = 0.82 + 0.18 * back_out(prog(t, a, 0.16))
    put(c, cap_img(g, hl), W / 2, CAP_Y, s)

# ---------------------------------------------------------------- curve scenes
GX0, GX1, GY0, GY1 = 170, 960, 520, 1150    # พื้นที่กราฟ (บน = ความจำ 100%)
# จุดจากการทดลองของเอ็บบิงเฮาส์ (savings %, 1885): 20 นาที 58, 1 ชม. 44, 9 ชม. 36, 1 วัน 34, 2 วัน 28, 6 วัน 25, 31 วัน 21
EBB = [(0, 100), (1 / 3, 58), (1, 44), (9, 36), (24, 34), (48, 28), (144, 25), (744, 21)]   # (ชั่วโมง, %)

def gx_log(h): return GX0 + (GX1 - GX0) * math.log10(1 + h * 3) / math.log10(1 + 744 * 3)
def gy(p): return GY1 - (GY1 - GY0) * p / 100

@lru_cache(None)
def curve_bg():
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    t = np.clip(np.hypot(x - W * 0.5, y - H * 0.4) / (W * 1.2), 0, 1)[..., None]
    c0, c1 = np.array([0x2A, 0x24, 0x5A], np.float32), np.array([0x0E, 0x0C, 0x22], np.float32)
    im = Image.fromarray((c0 + (c1 - c0) * t).astype(np.uint8), "RGB").convert("RGBA")
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([60, 330, W - 60, 1270], radius=48, fill=(255, 250, 240, 255), outline=(30, 24, 60, 255), width=8)
    for p in (25, 50, 75, 100):
        d.line([(GX0, gy(p)), (GX1, gy(p))], fill=(230, 222, 210, 255), width=3)
        im.alpha_composite(text_img(f"{p}%", 30, 700, (150, 140, 130)), (GX0 - 95, int(gy(p) - 30)))
    d.line([(GX0, GY0 - 20), (GX0, GY1), (GX1 + 10, GY1)], fill=(40, 30, 50, 255), width=6)
    im.alpha_composite(text_img("ความจำ", 40, 800, INK), (100, 380))
    return im

def poly_upto(pts, f):
    """ส่วนของเส้น pts ตั้งแต่ต้นถึงสัดส่วน f ของความยาว"""
    L = [0.0]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]): L.append(L[-1] + math.hypot(x1 - x0, y1 - y0))
    tgt = L[-1] * f; out = [pts[0]]
    for i in range(1, len(pts)):
        if L[i] <= tgt: out.append(pts[i]); continue
        r = (tgt - L[i - 1]) / ((L[i] - L[i - 1]) or 1); x0, y0 = pts[i - 1]; x1, y1 = pts[i]
        out.append((x0 + (x1 - x0) * r, y0 + (y1 - y0) * r)); break
    return out

def forget_pts():
    pts = []
    for (h0, p0), (h1, p1) in zip(EBB, EBB[1:]):
        for k in range(12):
            u = k / 12; h = h0 + (h1 - h0) * u
            pts.append((gx_log(h), gy(p0 + (p1 - p0) * (1 - (1 - u) ** 2))))
    pts.append((gx_log(EBB[-1][0]), gy(EBB[-1][1]))); return pts

def thick(d, pts, color, w):
    if len(pts) > 1: d.line(pts, fill=color, width=w, joint="curve")
    for x, y in (pts[0], pts[-1]): d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=color)

def sc_curve_forget(c, sc, t, P, T):
    c.alpha_composite(curve_bg())
    d = ImageDraw.Draw(c)
    for h, lab in ((1 / 3, "20 นาที"), (24, "1 วัน"), (744, "1 เดือน")):
        im = text_img(lab, 32, 700, (110, 100, 100)); c.alpha_composite(im, (int(gx_log(h) - im.width / 2), GY1 + 14))
    f = ease_in_out(prog(t, P(0) + 0.2, max(1.0, P(2) - P(0))))
    thick(d, poly_upto(forget_pts(), f), (0xE0, 0x3A, 0x3A, 255), 14)
    put(c, text_img("เส้นโค้งการลืม", 58, 800, INK), W / 2, 440, pop_s(t, P(1)))
    if t >= P(2):  # จุด 1 วัน
        x, y = gx_log(24), gy(34); r = 18 + 6 * math.sin((t - P(2)) * 6)
        d.ellipse([x - r, y - r, x + r, y + r], outline=(0xE0, 0x3A, 0x3A, 255), width=7)
        d.line([(x, y + r), (x, GY1)], fill=(0xE0, 0x3A, 0x3A, 255), width=4)
    if sc.get("pill") and t >= P(sc["pill"]["at"]):
        put(c, pill(sc["pill"]["text"], 56, (255, 255, 255), (0xD8, 0x2A, 0x2A)), W / 2, 230, pop_s(t, P(sc["pill"]["at"])), rot=-2)
    im = text_img("ข้อมูล: การทดลองของ Ebbinghaus, 1885", 26, 600, (150, 140, 130)); c.alpha_composite(im, (W - 90 - im.width, 1215))

REVIEWS = [1, 3, 7, 14]   # เท่ากับรอบทบทวนในแอป (prep.review_schedule: 1, 3, 7, 14 วัน)
DAYS = 21
def gx_day(dd): return GX0 + (GX1 - GX0) * math.sqrt(dd / DAYS)

def spaced_pts():
    pts, s, start = [], 0.9, 0.0
    bounds = REVIEWS + [DAYS]
    for k, end in enumerate(bounds):
        n = 40
        for i in range(n + 1):
            dd = start + (end - start) * i / n
            pts.append((gx_day(dd), gy(20 + 80 * math.exp(-(dd - start) / s))))
        start = end; s = [2.5, 6, 15, 45][min(k, 3)]
    return pts

def sc_curve_spaced(c, sc, t, P, T):
    c.alpha_composite(curve_bg())
    d = ImageDraw.Draw(c)
    for dd, lab in ((0, "วันแรก"), (1, "1"), (3, "3"), (7, "7"), (14, "14 วัน")):
        im = text_img(lab, 32, 700, (110, 100, 100)); c.alpha_composite(im, (int(gx_day(dd) - im.width / 2), GY1 + 14))
    # เส้นลืมแบบไม่ทวน (จาง)
    fp = [(gx_day(dd / 20), gy(20 + 80 * math.exp(-(dd / 20) / 0.9))) for dd in range(DAYS * 20 + 1)]
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); thick(ImageDraw.Draw(ov), fp, (0xE0, 0x3A, 0x3A, 255), 8)
    ov.putalpha(ov.split()[3].point(lambda v: v * 90 // 255)); c.alpha_composite(ov)
    f = ease_in_out(prog(t, P(1), max(1.5, T[1] - P(1) - 0.6)))
    thick(d, poly_upto(spaced_pts(), f), (0x22, 0xB0, 0x5E, 255), 14)
    for dd in REVIEWS:
        if gx_day(dd) <= poly_upto(spaced_pts(), f)[-1][0] + 1:
            x = gx_day(dd); put(c, pill("ทวน", 28, (255, 255, 255), (0x22, 0x9A, 0x55), pad=16), x, GY0 - 34, 1.0)
    put(c, text_img("ทวนเป็นช่วง ๆ", 58, 800, (0x16, 0x7A, 0x40)), W / 2, 420, pop_s(t, P(1)))
    im = text_img("ภาพประกอบแนวคิด", 26, 600, (150, 140, 130)); c.alpha_composite(im, (W - 90 - im.width, 1215))

# ---------------------------------------------------------------- scenes
def sc_art(c, sc, t, P, T):
    a, b = sc.get("zoom", [1.0, 1.1]); u = ease_in_out(prog(t, T[0], T[1] - T[0]))
    z = a + (b - a) * u; im = art(sc["art"])
    cw, ch = W / z, H / z; x0, y0 = (W - cw) / 2, (H - ch) / 2 * 0.8
    c.paste(im.resize((W, H), Image.BILINEAR, box=(x0, y0, x0 + cw, y0 + ch)), (0, 0))
    # ไล่เงาล่างให้ซับอ่านง่าย
    c.alpha_composite(bottom_shade())
    if sc.get("banner"): put(c, banner_img(sc["banner"]), W / 2, 300, pop_s(t, T[0] + 0.1), rot=-2)
    if sc.get("tag"):
        s = pop_s(t, P(0)); put(c, pill(sc["tag"][0], 70, INK, GOLD), W / 2, 230, s)
        put(c, pill(sc["tag"][1], 44, (255, 255, 255), (*MAROON,)), W / 2, 345, pop_s(t, P(1)))
    if sc.get("bubble") and t >= P(sc["bubble"]["at"]):
        bb = sc["bubble"]; put(c, bubble_img(bb["text"]), bb["x"], bb["y"], pop_s(t, P(bb["at"])))
    if sc.get("brand") and t >= P(sc["brand"]["at"]):
        s = pop_s(t, P(sc["brand"]["at"])) * (1 + 0.03 * math.sin(t * 5)); put(c, brand_img(sc["brand"]["text"]), W / 2, 1180, s)

@lru_cache(None)
def bottom_shade():
    a = np.zeros((H, W), np.uint8); y = np.arange(H)
    a[:] = (np.clip((y - 1150) / 500, 0, 1) * 150).astype(np.uint8)[:, None]
    im = Image.new("RGBA", (W, H), (10, 6, 14, 0)); im.putalpha(Image.fromarray(a)); return im

def sc_phone(c, sc, t, P, T):
    c.paste(art_dim(sc["art"]), (0, 0))
    ph, b = phone(sc["shot"]); sh, pad = shadow(ph, 24, 150)
    enter = ease_out(prog(t, T[0], 0.45)); cx, cy, s = W / 2, 760 + (1 - enter) * 700, 1.0
    fo = sc.get("focus")
    if fo:   # ซูมเข้าหาการ์ดที่ต้องการ
        z = ease_in_out(prog(t, P(1), 0.7)); sw, shh = ph.width - 2 * b, ph.height - 2 * b
        fx = (fo[0] + fo[2]) / 2 * sw + b - ph.width / 2; fy = (fo[1] + fo[3]) / 2 * shh + b - ph.height / 2
        s = 1 + 0.55 * z; cx -= fx * (s - 1); cy -= fy * (s - 1) + 80 * z
    put(c, sh, cx, cy, s)
    if fo and t >= P(1):
        sw, shh = ph.width - 2 * b, ph.height - 2 * b
        x0 = cx + (fo[0] * sw + b - ph.width / 2) * s; x1 = cx + (fo[2] * sw + b - ph.width / 2) * s
        y0 = cy + (fo[1] * shh + b - ph.height / 2) * s; y1 = cy + (fo[3] * shh + b - ph.height / 2) * s
        g = 10 + 5 * math.sin((t - P(1)) * 6); al = int(255 * prog(t, P(1) + 0.5, 0.3))
        ImageDraw.Draw(c).rounded_rectangle([x0 - g, y0 - g, x1 + g, y1 + g], radius=30, outline=(*GOLD, al), width=10)
    st = sc.get("steps")
    if st and t >= P(st["at"]):
        n = len(st["items"]); card_w, card_h = 960, 250; cx0, cy0 = (W - card_w) // 2, 1000
        box = Image.new("RGBA", (card_w, card_h), (0, 0, 0, 0)); bd = ImageDraw.Draw(box)
        bd.rounded_rectangle([0, 0, card_w - 1, card_h - 1], radius=40, fill=(255, 250, 240, 245), outline=(*GOLD, 255), width=6)
        box.alpha_composite(text_img("ข้อที่ตอบผิด วนกลับมาให้ทวน", 38, 800, INK), (40, 14))
        c.alpha_composite(shadow(box)[0], (cx0 - 54, cy0 - 54))
        d = ImageDraw.Draw(c); xs = [cx0 + 120 + i * (card_w - 240) / (n - 1) for i in range(n)]; yl = cy0 + 140
        # ทยอยขึ้น: ตัวแรกตอนประโยค at, ที่เหลือกระจายในประโยคถัดไป
        a0, a1 = P(st["at"]), P(st["at"] + 1)
        tt = [a0] + [a1 + i * 0.45 for i in range(n - 1)]
        for i in range(n):
            if t < tt[i]: continue
            if i: d.line([(xs[i - 1] + 34, yl), (xs[i - 1] + (xs[i] - xs[i - 1]) * ease_out(prog(t, tt[i], 0.3)) - 34, yl)], fill=(*MAROON, 255), width=8)
            ss = pop_s(t, tt[i]); r = 34 * ss
            d.ellipse([xs[i] - r, yl - r, xs[i] + r, yl + r], fill=(*MAROON, 255))
            put(c, text_img(st["items"][i], 34, 800, INK), xs[i], yl + 66, ss)
            put(c, text_img(str(i + 1), 34, 800, (255, 255, 255)), xs[i], yl + 6, ss)


# ---------------------------------------------------------------- board scenes (การ์ด / บันได) บนพื้นกรมท่าเข้ม
from lib import wrap
TONES = {"pink": (0xF3, 0x8B, 0xA0), "mint": (0x4C, 0xC0, 0x8E), "lem": (0xF1, 0xC4, 0x3A), "blue": (0x5B, 0x8D, 0xEF),
         "lilac": (0xA7, 0x8B, 0xF0), "red": (0xE0, 0x3A, 0x3A), "gold": GOLD}

@lru_cache(None)
def navy_bg():
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    t = np.clip(np.hypot(x - W * 0.5, y - H * 0.4) / (W * 1.2), 0, 1)[..., None]
    c0, c1 = np.array([0x2A, 0x24, 0x5A], np.float32), np.array([0x0E, 0x0C, 0x22], np.float32)
    return Image.fromarray((c0 + (c1 - c0) * t).astype(np.uint8), "RGB").convert("RGBA")

def board_head(c, sc, t, T, P=None):
    put(c, text_img(sc["title"], 70, 800, (255, 255, 255), 5, (14, 12, 34)), W / 2, 250, pop_s(t, T[0] + 0.05))
    pl = sc.get("pill")
    if pl and P and t >= P(pl["at"]):   # ป้ายจุดหลอกขึ้นแทนป้ายมาตรา
        put(c, pill(pl["text"], 46, (255, 255, 255), (0xD8, 0x2A, 0x2A), pad=30), W / 2, 360, pop_s(t, P(pl["at"])), rot=-2)
    elif sc.get("tag"): put(c, pill(sc["tag"], 42, INK, GOLD, pad=28), W / 2, 360, pop_s(t, T[0] + 0.2))

@lru_cache(None)
def card_img(text, n, ref, tone, width=960):
    size = 58; rp = pill(ref, 30, (255, 255, 255), MAROON, pad=16) if ref else None
    lines = [l2 for l in text.split("\n") for l2 in wrap(l, size, width - (190 if n else 90) - (rp.width + 20 if rp else 0), 800)]
    h = max(170, 82 * len(lines) + 76)
    im = Image.new("RGBA", (width, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, width - 1, h - 1], radius=36, fill=(255, 250, 240, 255))
    d.rounded_rectangle([0, 0, 22, h - 1], radius=11, fill=(*TONES.get(tone, GOLD), 255))
    x = 60
    if n:
        d.ellipse([52, h / 2 - 46, 144, h / 2 + 46], fill=(*MAROON, 255)); ni = text_img(n, 52, 800, (255, 255, 255))
        im.alpha_composite(ni, (int(98 - ni.width / 2), int(h / 2 - ni.height / 2 + 2))); x = 170
    y = (h - 82 * len(lines)) // 2 - 14
    for l in lines: im.alpha_composite(text_img(l, size, 800, INK), (x, y)); y += 82
    if rp: im.alpha_composite(rp, (width - rp.width - 22, (h - rp.height) // 2))
    return shadow(im, 14, 120)[0]

def sc_cards(c, sc, t, P, T):
    c.alpha_composite(navy_bg()); board_head(c, sc, t, T, P)
    ims = [card_img(it["text"], it.get("n", ""), it.get("ref", ""), it.get("tone", "gold")) for it in sc["items"]]
    hs = [im.height - 84 for im in ims]; gap = 30; top, bot = 450, 1260
    y = top + max(0, (bot - top - sum(hs) - gap * (len(hs) - 1)) / 2)
    for it, im, h in zip(sc["items"], ims, hs):
        t0 = P(it["at"]) + it.get("dt", 0)
        if t >= t0:
            u = ease_out(prog(t, t0, 0.35)); put(c, im, W / 2 + (1 - u) * 700, y + h / 2, 1.0, u)
        y += h + gap

@lru_cache(None)
def step_img(text, sub, tone, hi, width):
    size = 52; lines = wrap(text, size, width - 110, 800)
    h = 72 * len(lines) + (56 if sub else 0) + 48
    im = Image.new("RGBA", (width, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, width - 1, h - 1], radius=30, fill=(255, 250, 240, 255), outline=(*GOLD, 255) if hi else None, width=8 if hi else 0)
    d.rounded_rectangle([0, 0, 20, h - 1], radius=10, fill=(*TONES.get(tone, GOLD), 255))
    y = 18
    for l in lines: im.alpha_composite(text_img(l, size, 800, INK), (52, y - 8)); y += 72
    if sub: im.alpha_composite(text_img(sub, 38, 700, (120, 100, 100)), (52, y - 6))
    return shadow(im, 12, 110)[0]

def sc_ladder(c, sc, t, P, T):
    c.alpha_composite(navy_bg()); board_head(c, sc, t, T, P)
    st = sc["steps"]; n = len(st); top = 480; bottom = 1280; gap = min(250, (bottom - top) / n); width = 840; dx = min(30, 120 / max(1, n - 1))
    top += (bottom - top - gap * n) / 2
    shown = [i for i, s in enumerate(st) if t >= P(s["at"]) + s.get("dt", 0)]
    last = shown[-1] if shown else -1
    pos = []
    for i, s in enumerate(st):
        x = 70 + dx * i; y = top + gap * i; pos.append((x, y))
        if i not in shown: continue
        im = step_img(s["text"], s.get("sub", ""), s.get("tone", "gold"), i == last, width)
        t0 = P(s["at"]) + s.get("dt", 0); u = ease_out(prog(t, t0, 0.3))
        if i:  # ลูกศรลงจากขั้นก่อน
            ax = pos[i - 1][0] + 50; d = ImageDraw.Draw(c)
            d.line([(ax, pos[i - 1][1] + gap * 0.3 + 40), (ax, pos[i - 1][1] + gap * 0.3 + 40 + (gap - 80) * u)], fill=(*GOLD, 255), width=8)
        put(c, im, x + width / 2 + 25 + (1 - u) * 500, y + gap * 0.3, 1.0, u)


# ---------------------------------------------------------------- character animation (assets/cast จาก cast.py)
ENV = np.zeros(1)        # ความดังของเสียงพากย์ต่อเฟรม (0–1) ใช้ทำตัวเด้งตอนพูด — main() เติมให้
FEET = 1250              # ระดับเท้าตัวละคร (ซับอยู่ใต้นี้)

@lru_cache(None)
def cast_img(pose, h):
    im = Image.open(os.path.join(HERE, "assets", "cast", pose + ".webp")).convert("RGBA")
    return im.resize((max(1, int(im.width * h / im.height)), h), Image.LANCZOS)

def env_at(t):
    i = int(t * FPS); return float(ENV[i]) if 0 <= i < len(ENV) else 0.0

def phrase_at(t, sc, times, k):
    for pi in range(len(sc["say"])):
        a, b = times[(k, pi)]
        if a <= t < b: return pi
    return -1

def draw_fx(c, kind, cx, top, h, t, t0):
    d = ImageDraw.Draw(c); u = t - t0
    if kind == "zzz":
        for i in range(3):
            ph = (u * 0.7 + i / 3) % 1
            put(c, text_img("Z", int(44 + 26 * i), 800, (255, 255, 255), 4, (30, 30, 60)), cx + h * 0.28 + ph * 90, top + 40 - ph * 200, 1.0, 1 - ph)
    elif kind == "sweat":
        for i, (dx, dy) in enumerate(((-0.30, 0.18), (0.32, 0.12), (0.36, 0.30))):
            ph = (u * 1.4 + i * 0.33) % 1; x, y = cx + dx * h, top + dy * h + ph * 60
            r = 16; al = int(255 * (1 - ph))
            ov = Image.new("RGBA", (60, 80), (0, 0, 0, 0)); od = ImageDraw.Draw(ov)
            od.polygon([(30, 2), (14, 46), (46, 46)], fill=(120, 200, 255, al)); od.ellipse([12, 30, 48, 66], fill=(120, 200, 255, al), outline=(30, 60, 120, al), width=3)
            c.alpha_composite(ov, (int(x - 30), int(y - 40)))
    elif kind == "sparkle":
        for i in range(5):
            ph = (u * 0.9 + i / 5) % 1; ang = i * 1.26 + u * 0.4
            x, y = cx + math.cos(ang) * h * 0.55, top + h * 0.35 + math.sin(ang) * h * 0.45
            s = math.sin(ph * math.pi)
            ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); burst(ov, x, y, 30 * s + 4, (255, 226, 110), 4, int(255 * s)); c.alpha_composite(ov)
    elif kind == "question":
        b = abs(math.sin(u * 5)) * 18
        put(c, text_img("?", 130, 800, (255, 255, 255), 8, (40, 30, 70)), cx + h * 0.32, top - 10 - b, back_out(prog(t, t0, 0.3)), rot=-12)
        put(c, text_img("?", 90, 800, (255, 255, 255), 6, (40, 30, 70)), cx - h * 0.34, top + 30 - b * 0.6, back_out(prog(t, t0 + 0.15, 0.3)), rot=14)
    elif kind == "bulb":
        s = back_out(prog(t, t0, 0.35)); x, y = cx + h * 0.42, top + 20
        ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); burst(ov, x, y, (70 + 8 * math.sin(u * 6)) * s, (255, 236, 140), 10, 150); c.alpha_composite(ov)
        dd = ImageDraw.Draw(c); r = 34 * s
        dd.ellipse([x - r, y - r, x + r, y + r], fill=(255, 220, 80, 255), outline=(60, 40, 20, 255), width=5)
        dd.rectangle([x - r * 0.45, y + r * 0.8, x + r * 0.45, y + r * 1.35], fill=(150, 150, 160, 255), outline=(60, 40, 20, 255), width=4)

def draw_actor(c, a, t, P, T, talking):
    pose = a["pose"]; t_pose = T[0]
    for at, ps in a.get("poses", []):
        if t >= P(at): pose, t_pose = ps, P(at)
    h = a.get("h", 600); x = a.get("x", W / 2)
    # เข้าฉาก
    e = a.get("enter"); ue = ease_out(prog(t, T[0], 0.45))
    if e == "left": x -= (1 - ue) * (x + 400)
    elif e == "right": x += (1 - ue) * (W - x + 400)
    pop = back_out(prog(t, T[0], 0.35)) if e == "pop" else 1.0
    # หายใจ + เด้งตอนพูด + กระโดดท่าดีใจ + สั่น
    ph = hash(a["id"]) % 7; br = math.sin((t + ph) * 2 * math.pi * 0.7)
    ev = env_at(t) if talking else 0.0
    sy = 1 + 0.018 * br + 0.09 * ev; sx = 1 - 0.010 * br - 0.04 * ev
    s_pose = back_out(prog(t, t_pose, 0.25)) if t_pose > T[0] else 1.0
    s_pose = 0.88 + 0.12 * s_pose
    hop = abs(math.sin((t - t_pose) * 2 * math.pi * 1.1)) * 46 if "cheer" in pose else 0
    rot = math.sin(t * 7) * 2.5 * ev
    fx = [f for at, f in a.get("fx", []) if t >= P(at)]
    if "shake" in fx and t - P([at for at, f in a.get("fx", []) if f == "shake"][-1]) < 1.6: x += math.sin(t * 60) * 8
    im = cast_img(pose, h)
    if a.get("flip"): im = im.transpose(Image.FLIP_LEFT_RIGHT)
    w2, h2 = int(im.width * sx * pop * s_pose), int(im.height * sy * pop * s_pose)
    if w2 < 4 or h2 < 4: return
    im = im.resize((w2, h2), Image.BILINEAR)
    if rot: im = im.rotate(rot, Image.BICUBIC, expand=True)
    # เงาใต้เท้า
    sh = Image.new("RGBA", (int(w2 * 0.8), 40), (0, 0, 0, 0)); ImageDraw.Draw(sh).ellipse([0, 0, sh.width - 1, 39], fill=(0, 0, 0, 70))
    c.alpha_composite(sh.filter(ImageFilter.GaussianBlur(6)), (int(x - sh.width / 2), int(FEET - 22)))
    top = FEET - im.height - hop
    c.alpha_composite(im, (int(x - im.width / 2), int(top)))
    for at, f in a.get("fx", []):
        if t >= P(at) and f != "shake": draw_fx(c, f, x, top, h, t, P(at))
    bb = a.get("bubble")
    if bb and t >= P(bb["at"]):
        bi = bubble_img(bb["text"]); bx = min(max(x + bi.width * 0.2, bi.width / 2 + 30), W - bi.width / 2 - 30)
        put(c, bi, bx, top - bi.height / 2 + 10, pop_s(t, P(bb["at"])))

# ---------------------------------------------------------------- ข้อมูลในฉาก (แทนกระดานน้ำเงิน): โน้ตแปะผนัง · ตราประทับ · แถบบอกตำแหน่ง
@lru_cache(None)
def note_img(text, tone, width=470):
    size = 50; lines = [l2 for l in text.split("\n") for l2 in wrap(l, size, width - 60, 800)]
    h = 72 * len(lines) + 70
    im = Image.new("RGBA", (width, h + 30), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rectangle([0, 30, width - 1, h + 29], fill=(255, 250, 238, 255), outline=(60, 40, 30, 255), width=4)
    d.rectangle([4, 34, width - 5, 48], fill=(*TONES.get(tone, GOLD), 255))
    y = 30 + (h - 72 * len(lines)) // 2 - 6
    for l in lines:
        li = text_img(l, size, 800, INK); im.alpha_composite(li, ((width - li.width) // 2, y)); y += 72
    d.ellipse([width / 2 - 22, 8, width / 2 + 22, 52], fill=(0xD8, 0x2A, 0x2A, 255), outline=(60, 20, 20, 255), width=4)   # หมุด
    d.ellipse([width / 2 - 10, 16, width / 2 + 2, 28], fill=(255, 170, 170, 255))
    return shadow(im, 10, 120)[0]

def draw_notes(c, sc, t, P):
    """notes: [{at, dt?, text, x, y, tone?, rot?, to?:[x, y]}] — โน้ตแปะผนังสะสมไปเรื่อย ๆ; to = เส้นประชี้จุด/ตัวละคร"""
    for nt in sc.get("notes", []):
        t0 = P(nt["at"]) + nt.get("dt", 0)
        if t < t0: continue
        x, y = nt["x"], nt["y"]
        if nt.get("to"):
            u = ease_out(prog(t, t0 + 0.15, 0.3)); tx, ty = nt["to"]; ex, ey = x + (tx - x) * u, y + (ty - y) * u
            d = ImageDraw.Draw(c); n = max(1, int(math.hypot(ex - x, ey - y) // 26))
            for i in range(n):
                f0, f1 = i / n, (i + 0.55) / n
                d.line([(x + (ex - x) * f0, y + (ey - y) * f0), (x + (ex - x) * f1, y + (ey - y) * f1)], fill=(255, 255, 255, 255), width=7)
            if u > 0.95: d.ellipse([tx - 14, ty - 14, tx + 14, ty + 14], fill=(255, 255, 255, 255), outline=(40, 30, 30, 255), width=4)
        put(c, note_img(nt["text"], nt.get("tone", "gold")), x, y, pop_s(t, t0), rot=nt.get("rot", 0))

@lru_cache(None)
def stamp_img(txt, tone):
    col = {"red": (0xD8, 0x2A, 0x2A), "orange": (0xF0, 0x7A, 0x1A), "mint": (0x1F, 0x9E, 0x6E)}.get(tone, (0xD8, 0x2A, 0x2A))
    ti = text_img(txt, 78, 800, (255, 255, 255)); bw, bh = ti.width + 70, ti.height + 10
    im = Image.new("RGBA", (bw + 14, bh + 14), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rectangle([14, 14, bw + 13, bh + 13], fill=(40, 10, 14, 255))
    d.rectangle([0, 0, bw - 1, bh - 1], fill=(*col, 255), outline=(255, 255, 255, 255), width=8)
    im.alpha_composite(ti, (35, 2)); return im

def draw_stamp(c, sc, t, P):
    """stamp: {at, text, tone?: red|orange|mint, y?, rot?} — ป้ายเอียงกระแทกลงมา (ประโยคเด็ด/คำตัดสิน)"""
    st = sc.get("stamp")
    if not st or t < P(st["at"]): return
    u = prog(t, P(st["at"]), 0.16); s = 1 + 0.7 * (1 - ease_out(u))
    put(c, stamp_img(st["text"], st.get("tone", "red")), W / 2, st.get("y", 640), s, min(1, u * 2), rot=st.get("rot", 6))

def draw_hud(c, sb, sc, t):
    """sb.hud = ป้ายซ้ายบน (เช่น "ภาค 3 · EP.2"), sc.step = [i, n] ป้ายขวาบน — ให้คนดูรู้ว่าอยู่ตรงไหนของเรื่อง"""
    if sc.get("banner"): return
    if sb.get("hud"):
        im = pill(sb["hud"], 34, (255, 255, 255), (20, 16, 40), pad=20); put(c, im, 50 + im.width / 2, 110)
    if sc.get("step"):
        i, n = sc["step"]; im = pill(f"{i}/{n}", 34, INK, GOLD, pad=20); put(c, im, W - 150 - im.width / 2, 110)

def sc_stage(c, sc, t, P, T):
    a, b = sc.get("zoom", [1.0, 1.06]); u = ease_in_out(prog(t, T[0], T[1] - T[0]))
    z = a + (b - a) * u; im = art(sc["bg"])
    cw, ch = W / z, H / z; x0, y0 = (W - cw) / 2, (H - ch) / 2 * 0.8
    c.paste(im.resize((W, H), Image.BILINEAR, box=(x0, y0, x0 + cw, y0 + ch)), (0, 0))
    c.alpha_composite(bottom_shade())
    k, times = sc["_k"], sc["_times"]; pi = phrase_at(t, sc, times, k)
    for act in sorted(sc["actors"], key=lambda q: q.get("h", 600)):
        draw_actor(c, act, t, P, T, pi in act.get("talk", []))
    if sc.get("banner"): put(c, banner_img(sc["banner"]), W / 2, 300, pop_s(t, T[0] + 0.1), rot=-2)
    if sc.get("tag"):
        put(c, pill(sc["tag"][0], 70, INK, GOLD), W / 2, 230, pop_s(t, P(0)))
        put(c, pill(sc["tag"][1], 44, (255, 255, 255), (*MAROON,)), W / 2, 345, pop_s(t, P(1)))
    draw_notes(c, sc, t, P); draw_stamp(c, sc, t, P)
    if sc.get("brand") and t >= P(sc["brand"]["at"]):
        s = pop_s(t, P(sc["brand"]["at"])) * (1 + 0.03 * math.sin(t * 5)); put(c, brand_img(sc["brand"]["text"]), W / 2, 1180, s)

def sc_bars(c, sc, t, P, T):
    """แท่งเปรียบเทียบ 2 กลุ่มในแต่ละรอบ (ความสูงเป็นภาพประกอบตามทิศทางผลการทดลอง ไม่ใช่ตัวเลขจริง)"""
    c.alpha_composite(navy_bg()); board_head(c, sc, t, T, P)
    d = ImageDraw.Draw(c); x0, x1, base, top = 110, 970, 1180, 560
    d.rounded_rectangle([70, 470, W - 70, 1290], radius=40, fill=(255, 250, 240, 255))
    cols = [(0xE0, 0x7A, 0x3A), (0x3B, 0x8D, 0xD8)]
    for i, lab in enumerate(sc["legend"]):   # คำอธิบายสี
        lx = 140 + i * 380; d.rounded_rectangle([lx, 500, lx + 40, 540], radius=8, fill=(*cols[i], 255))
        c.alpha_composite(text_img(lab, 38, 800, INK), (lx + 56, 488))
    n = len(sc["rounds"]); gw = (x1 - x0) / n
    for j, r in enumerate(sc["rounds"]):
        if t < P(r["at"]): continue
        cx = x0 + gw * (j + 0.5)
        for i, v in enumerate((r["a"], r["b"])):
            u = ease_out(prog(t, P(r["at"]) + 0.15 * i, 0.6)); bh = (base - top - 40) * v * u
            bx = cx + (i - 1) * 140 + 10
            d.rounded_rectangle([bx, base - bh, bx + 120, base], radius=14, fill=(*cols[i], 255))
            if sc.get("values") and u > 0.6:   # ตัวเลขจริงจากงานวิจัย (ใส่ "values": true + "note" ที่มา)
                vi = text_img(f"{round(v * 100)}%", 40, 800, (255, 255, 255)); c.alpha_composite(vi, (int(bx + 60 - vi.width / 2), int(base - bh + 4)))
        win = 0 if r["a"] > r["b"] else 1
        if t >= P(r["at"]) + 0.8:
            bx = cx + (win - 1) * 140 + 70; put(c, pill("ชนะ", 32, (255, 255, 255), cols[win], pad=16), bx, base - (base - top - 40) * max(r["a"], r["b"]) - 40, pop_s(t, P(r["at"]) + 0.8))
        lab = text_img(r["label"], 40, 800, INK); c.alpha_composite(lab, (int(cx - lab.width / 2), base + 12))
    d.line([(x0, base), (x1, base)], fill=(60, 50, 60, 255), width=5)
    if sc.get("note"): im = text_img(sc["note"], 30, 600, (200, 200, 220)); c.alpha_composite(im, (W - 90 - im.width, 1296))   # ที่มา ใต้กรอบ
    else: im = text_img("ภาพประกอบ: ทิศทางตามผลการทดลอง", 26, 600, (150, 140, 130)); c.alpha_composite(im, (W - 100 - im.width, 1240))

@lru_cache(None)
def choice_img(text, label, state, width=900):
    """ตัวเลือกควิซ: state 0 = ปกติ, 1 = ถูก (ขอบเขียว ✓), 2 = ผิด (จาง ✗)"""
    size = 56; lines = wrap(text, size, width - 230, 800); h = max(136, 80 * len(lines) + 56)
    im = Image.new("RGBA", (width, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    fill = (232, 252, 238, 255) if state == 1 else (255, 250, 240, 255)
    d.rounded_rectangle([0, 0, width - 1, h - 1], radius=36, fill=fill, outline=(*GREEN, 255) if state == 1 else None, width=10 if state == 1 else 0)
    d.ellipse([34, h / 2 - 46, 126, h / 2 + 46], fill=(*(GREEN if state == 1 else MAROON), 255))
    li = text_img(label, 50, 800, (255, 255, 255)); im.alpha_composite(li, (int(80 - li.width / 2), int(h / 2 - li.height / 2 + 2)))
    y = (h - 80 * len(lines)) // 2 - 14
    for l in lines: im.alpha_composite(text_img(l, size, 800, INK), (156, y)); y += 80
    mk = {1: ("✓", GREEN), 2: ("✗", RED)}.get(state)
    if mk:
        mi = text_img(mk[0], 84, 800, mk[1]); im.alpha_composite(mi, (width - mi.width - 30, int(h / 2 - mi.height / 2)))
    if state == 2: im.putalpha(im.split()[3].point(lambda v: int(v * 0.55)))
    return shadow(im, 14, 120)[0]

def sc_quiz(c, sc, t, P, T):
    """ควิซจุดหลอก: {n, q, choices:[..], ans, show, count, reveal, why?} — ตัวเลือกโผล่ที่ประโยค show,
    นับถอยหลัง 3-2-1 ตลอดประโยค count, เฉลยที่ประโยค reveal (ข้อถูกขอบเขียว ข้อผิดจาง) + ป้ายแดง why"""
    c.alpha_composite(navy_bg())
    put(c, pill(sc["n"], 48, INK, GOLD, pad=30), W / 2, 300, pop_s(t, T[0] + 0.05))
    qi = card_img(sc["q"], "", "", "lem"); put(c, qi, W / 2, 400 + (qi.height - 84) / 2, pop_s(t, T[0] + 0.15))
    labs = "กขคง"; rev = t >= P(sc["reveal"])
    ims = [choice_img(x, labs[i], (1 if i == sc["ans"] else 2) if rev else 0) for i, x in enumerate(sc["choices"])]
    y = 400 + qi.height - 84 + 50
    for i, im in enumerate(ims):
        t0 = P(sc["show"]) + 0.25 * i
        if t >= t0:
            u = ease_out(prog(t, t0, 0.3)); sz = 1.0 + (0.06 * (1 - prog(t, P(sc["reveal"]), 0.3)) if rev and i == sc["ans"] else 0)
            put(c, im, W / 2 + (1 - u) * 700, y + (im.height - 84) / 2, sz, u)
        y += im.height - 84 + 24
    k = sc["_k"]; a, b = sc["_times"][(k, sc["count"])]
    if a <= t < b + 0.15 and not rev:   # นับถอยหลังกลางที่ว่างใต้ตัวเลือก
        num = max(1, 3 - int(3 * (t - a) / max(0.3, b - a))); u = (3 * (t - a) / max(0.3, b - a)) % 1
        d = ImageDraw.Draw(c); r = 76; cy = min(y + 100, 1275)
        d.ellipse([W / 2 - r, cy - r, W / 2 + r, cy + r], fill=(*MAROON, 255), outline=(*GOLD, 255), width=10)
        d.arc([W / 2 - r - 16, cy - r - 16, W / 2 + r + 16, cy + r + 16], -90, -90 + 360 * (1 - u), fill=(255, 255, 255, 255), width=10)
        put(c, text_img(str(num), 110, 800, (255, 255, 255)), W / 2, cy - 6, 1.0 + 0.25 * (1 - ease_out(min(1, u * 4))))
    if rev and sc.get("why"):
        put(c, pill(sc["why"], 44, (255, 255, 255), (0xD8, 0x2A, 0x2A), pad=30), W / 2, min(y + 60, 1250), pop_s(t, P(sc["reveal"]) + 0.3), rot=-2)

@lru_cache(None)
def cell_img(text, tone, w=440, h=270):
    """ช่องตาราง 2×2: บรรทัดแรกตัวใหญ่ (ชื่อ) ที่เหลือตัวเล็ก (ตัวอย่าง)"""
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, w - 1, h - 1], radius=30, fill=(255, 250, 240, 255), outline=(*TONES.get(tone, GOLD), 255), width=8)
    parts = text.split("\n"); head = wrap(parts[0], 48, w - 40, 800); rest = [l2 for l in parts[1:] for l2 in wrap(l, 38, w - 50, 700)]
    tot = 70 * len(head) + 52 * len(rest); y = (h - tot) // 2 - 8
    for l in head: li = text_img(l, 48, 800, INK); im.alpha_composite(li, ((w - li.width) // 2, y)); y += 70
    for l in rest: li = text_img(l, 38, 700, (110, 90, 90)); im.alpha_composite(li, ((w - li.width) // 2, y)); y += 52
    return shadow(im, 12, 110)[0]

def sc_grid(c, sc, t, P, T):
    """ตาราง 2×2 {title, tag?, pill?, cols:[ซ้าย, ขวา], rows:[{label, tone}], cells:[{at, r, c, text}]}
    เช่น เสริมแรง/ลงโทษ × ให้/เอาออก — หัวคอลัมน์ทอง, แถบชื่อแถวสีตาม tone, ช่องเด้งทีละช่อง"""
    c.alpha_composite(navy_bg()); board_head(c, sc, t, T, P)
    xs = (85 + 215, 545 + 215)
    for i, lab in enumerate(sc["cols"]):
        put(c, pill(lab, 40, INK, GOLD, pad=26), xs[i], 480, pop_s(t, T[0] + 0.3 + 0.1 * i))
    tops = (530, 910)
    for r, row in enumerate(sc["rows"]):
        t0 = min(P(x["at"]) for x in sc["cells"] if x["r"] == r)
        if t >= t0:
            d = ImageDraw.Draw(c); u = ease_out(prog(t, t0, 0.3)); y = tops[r]
            d.rounded_rectangle([85, y, 85 + 890 * u, y + 64], radius=20, fill=(*TONES.get(row["tone"], GOLD), 255))
            if u > 0.6: li = text_img(row["label"], 40, 800, (255, 255, 255), 4, (40, 20, 30)); c.alpha_composite(li, (int(W / 2 - li.width / 2), y + 2))
    for x in sc["cells"]:
        t0 = P(x["at"]) + x.get("dt", 0)
        if t >= t0:
            im = cell_img(x["text"], sc["rows"][x["r"]]["tone"]); put(c, im, xs[x["c"]], tops[x["r"]] + 80 + 135, pop_s(t, t0))

@lru_cache(None)
def chip_img(text, n, tone, width=900):
    """แถบรายการแบบกะทัดรัด (ใช้กับรายการ 6–7 ข้อที่การ์ดใหญ่ไม่พอ)"""
    h = 96; im = Image.new("RGBA", (width, h), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, width - 1, h - 1], radius=28, fill=(255, 250, 240, 255))
    d.rounded_rectangle([0, 0, 18, h - 1], radius=9, fill=(*TONES.get(tone, GOLD), 255))
    x = 44
    if n:
        d.ellipse([40, 14, 108, 82], fill=(*MAROON, 255)); ni = text_img(n, 40, 800, (255, 255, 255))
        im.alpha_composite(ni, (int(74 - ni.width / 2), int(48 - ni.height / 2 + 2))); x = 130
    ti = text_img(text, 48, 800, INK); im.alpha_composite(ti, (x, int(h / 2 - ti.height / 2)))
    return shadow(im, 10, 100)[0]

def sc_chips(c, sc, t, P, T):
    """รายการยาว 6–7 ข้อ {title, tag?, pill?, items:[{at, dt?, n?, text, tone?}]} — แถบเตี้ยเรียงกลางจอ ข้อความ ≤ 1 บรรทัด"""
    c.alpha_composite(navy_bg()); board_head(c, sc, t, T, P)
    its = sc["items"]; gap = 18; hh = 96; top, bot = 450, 1270
    y = top + max(0, (bot - top - hh * len(its) - gap * (len(its) - 1)) / 2)
    for it in its:
        t0 = P(it["at"]) + it.get("dt", 0)
        if t >= t0:
            u = ease_out(prog(t, t0, 0.3)); put(c, chip_img(it["text"], it.get("n", ""), it.get("tone", "gold")), W / 2 + (1 - u) * 700, y + hh / 2, 1.0, u)
        y += hh + gap

SCENES = {"chips": sc_chips, "grid": sc_grid, "quiz": sc_quiz, "stage": sc_stage, "bars": sc_bars, "art": sc_art, "phone": sc_phone, "cards": sc_cards, "ladder": sc_ladder,
          "curve": lambda c, sc, t, P, T: (sc_curve_forget if sc["mode"] == "forget" else sc_curve_spaced)(c, sc, t, P, T)}

# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser(); ap.add_argument("sb"); ap.add_argument("out")
    ap.add_argument("--voice", default="Charon"); ap.add_argument("--model", default="gemini-3.8-flash-tts"); ap.add_argument("--still", type=float, nargs="*")
    ap.add_argument("--dry", action="store_true", help="ภาพนิ่งเท่านั้น: ไม่เรียก TTS ประโยคที่ยังไม่มีแคชใช้ความยาวประมาณ")
    a = ap.parse_args()
    if a.dry:
        if a.still is None and "preview" not in a.out: raise SystemExit("--dry เรนเดอร์ได้แค่คลิปตัวอย่าง: ตั้งชื่อไฟล์ให้มีคำว่า preview (ประโยคที่ไม่มีเสียงเป็นช่วงเงียบ ห้ามโพสต์)")
        story.DRY = True
    sb = json.load(open(a.sb, encoding="utf8"))
    cache = os.path.join(HERE, ".cache", "tts"); os.makedirs(cache, exist_ok=True)
    for sc in sb["scenes"]: sc.setdefault("type", "art")
    voice, times, dur = story.build_audio(sb, a.voice, a.model, cache)
    caps = make_caps(sb, times)
    starts = [sc["_t"][0] for sc in sb["scenes"]]
    global ENV
    fr = int(story.SR / FPS); n = len(voice) // fr
    rms = np.sqrt((voice[: n * fr].reshape(n, fr) ** 2).mean(1)); rms = rms / (np.percentile(rms, 95) or 1)
    ENV = np.clip(np.convolve(rms, np.ones(3) / 3, mode="same"), 0, 1)
    for k, sc in enumerate(sb["scenes"]): sc["_k"], sc["_times"] = k, times

    def frame(t):
        c = Image.new("RGBA", (W, H), (0, 0, 0, 255))
        k = max((i for i, s in enumerate(starts) if s - 0.12 <= t), default=0); sc = sb["scenes"][k]
        # ฉากแรก: ท่าเข้าฉาก/ป้าย hook จบก่อนเฟรม 0 — เฟรมแรกคือหน้าปก Reels และ 1–2 วิแรกตัดสินว่าคนดูต่อไหม ห้ามเป็นฉากว่าง
        T = (starts[k] - 0.12 if k else -1.0, starts[k + 1] - 0.12 if k + 1 < len(starts) else dur)
        P = lambda pi: times[(k, min(pi, len(sc["say"]) - 1))][0]
        SCENES[sc["type"]](c, sc, t, P, T)
        f = prog(t, T[0], 0.12)   # แฟลชขาวสั้น ๆ ตอนตัดฉาก
        if k > 0 and f < 1: c.alpha_composite(Image.new("RGBA", (W, H), (255, 255, 255, int(120 * (1 - f)))))
        draw_hud(c, sb, sc, t)
        draw_cap(c, caps, t)
        return c.convert("RGB")

    if a.still is not None:
        base = a.out.rsplit(".", 1)[0]
        for i, s in enumerate(a.still): frame(s).save(f"{base}-{i}.png" if len(a.still) > 1 else a.out)
        print(f"dur {dur:.1f}s{' (ประมาณ: --dry)' if a.dry else ''}; scene starts", [round(s, 1) for s in starts]); return
    json.dump({"dur": dur, "starts": starts}, open(a.out.rsplit(".", 1)[0] + ".scenes.json", "w"))   # ให้ qa.py ดูรอยต่อฉาก
    mix = np.clip(voice / (np.abs(voice).max() or 1) * 0.9, -1, 1).astype(np.float32)
    wav = a.out.rsplit(".", 1)[0] + ".wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(story.SR), "-ac", "1", "-i", "-", "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "48000", wav], input=mix.tobytes(), check=True)
    ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", wav,
                           "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", a.out], stdin=subprocess.PIPE)
    for i in range(int(dur * FPS)): ff.stdin.write(frame(i / FPS).tobytes())
    ff.stdin.close(); ff.wait(); print(f"{a.out}: {dur:.1f}s")

if __name__ == "__main__": main()
