# Checks a rendered clip, on the delivered file itself:
#   1) <id>.sheet.png  — 15 frames spread over the clip (overall look)
#   2) <id>.joins.png  — where clips break: first frame (= Reels cover/hook), both sides of every scene cut, last frame
#      (needs <id>.scenes.json, written by promo.py when it renders)
#   3) measurements: clean decode, length (Reels ≤ 90 s), loudness/true peak (AAC can peak above the wav), TTS noise bursts
# Usage: qa.py out/<id>.mp4   → prints one summary line per check; fix anything marked ✗, then look at the sheets
import sys, os, re, json, subprocess, numpy as np
from PIL import Image, ImageDraw
mp4 = sys.argv[1]; base = mp4.rsplit(".", 1)[0]
run = lambda *a: subprocess.run(list(a), capture_output=True, text=True)
dur = float(run("ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp4).stdout)

def grab(t, w=270, h=480):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{max(0, t):.2f}", "-i", mp4, "-frames:v", "1", "-vf", f"scale={w}:{h}",
                          "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
    return Image.frombytes("RGB", (w, h), raw) if len(raw) == w * h * 3 else None

def sheet(items, path, cols=5):
    rows = (len(items) + cols - 1) // cols
    s = Image.new("RGB", (cols * 280 + 10, rows * 510 + 10), (200, 200, 200)); d = ImageDraw.Draw(s)
    for i, (label, f) in enumerate(items):
        x, y = 10 + (i % cols) * 280, 10 + (i // cols) * 510
        if f: s.paste(f, (x, y))
        d.text((x + 4, y + 484), label, fill=(0, 0, 0))
    s.save(path)

sheet([(f"{t:.1f}s", grab(t)) for t in [round(dur * k / 15 + 1.5, 1) for k in range(15)]], base + ".sheet.png")

joins = [("first 0.0s", grab(0))]
sj = base + ".scenes.json"
if os.path.exists(sj):
    for k, s in enumerate(json.load(open(sj))["starts"][1:], 1):
        joins += [(f"cut{k} before {s - 0.25:.1f}", grab(s - 0.25)), (f"cut{k} after {s + 0.35:.1f}", grab(s + 0.35))]
joins.append((f"last {dur - 0.1:.1f}s", grab(dur - 0.1)))
sheet(joins, base + ".joins.png", cols=6)

ok = lambda c: "✓" if c else "✗"
err = run("ffmpeg", "-v", "error", "-xerror", "-i", mp4, "-map", "0:v:0", "-map", "0:a:0", "-f", "null", "-").stderr.strip()
print(f"{ok(not err)} decode {'clean' if not err else err[:200]}")
print(f"{ok(dur <= 90)} length {dur:.1f}s (Reels ≤ 90 s)")
lo = run("ffmpeg", "-hide_banner", "-nostats", "-i", mp4, "-map", "0:a:0", "-af", "ebur128=peak=true", "-f", "null", "-").stderr
I = re.findall(r"I:\s+(-?[\d.]+) LUFS", lo); P = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", lo)
if I and P:
    i, p = float(I[-1]), float(P[-1])
    print(f"{ok(p <= -1.0)} loudness {i:.1f} LUFS, true peak {p:.1f} dBFS (want ≈ -14 LUFS, peak ≤ -1)")
x = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", mp4, "-ac", "1", "-ar", "24000", "-f", "f32le", "-"], capture_output=True).stdout, dtype=np.float32)
f = 480; n = len(x) // f; fr = x[:n * f].reshape(n, f)
db = 20 * np.log10(np.sqrt((fr ** 2).mean(1)) + 1e-9); zc = (np.abs(np.diff(np.sign(fr), axis=1)) / 2).mean(1)
bursts = [round(i * 0.02, 2) for i in range(2, n - 3) if db[i] > -20 and zc[i] > 0.15 and db[i - 2] < -45 and db[i + 3] < -45]
print(f"{ok(not bursts)} noise bursts: {len(bursts)} {bursts[:10]}")
print(f"look: {base}.sheet.png · {base}.joins.png{'' if os.path.exists(sj) else ' (no scenes.json: re-render to get the cuts)'}")
