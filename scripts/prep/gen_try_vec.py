#!/usr/bin/env python3
"""สร้างหน้าลองทำข้อสอบ สาย สอศ. แบบกดตอบได้ ไม่ต้องล็อกอิน: public/prep/sample/vec/index.html

Usage: python3 scripts/prep/gen_try_vec.py
ข้อสอบมาจาก content/prep/try-vec.json (คัดจากคลัง prep.questions เฉพาะข้อที่เราสร้างเอง และตรวจเฉลยแล้ว)
ลิงก์: /prep/sample/vec/?src=fb-MMDD  หรือเข้าวิชาเลย /prep/sample/vec/?m=elec&src=fb-MMDD  (m = elec auto mech bizit acc)
src ส่งต่อไปที่ปุ่มสมัคร (/prep?src=...&track=vec) ยอดสมัครจึงนับเข้าโพสต์เดิม
"""
import json
from pathlib import Path

from gen_public_pages import BASE, OUT, ROOT, VEC_PATH, head

# (key, ชื่อในคลัง, ไอคอน)
SUBJECTS = [
    ("elec", "ช่างไฟฟ้ากำลัง", "⚡"),
    ("auto", "ช่างยนต์", "🚗"),
    ("mech", "ช่างกลโรงงานและเทคนิคการผลิต", "⚙️"),
    ("bizit", "คอมพิวเตอร์ธุรกิจและเทคโนโลยีสารสนเทศ", "💻"),
    ("acc", "การบัญชี", "🧾"),
]
OTHERS = "อิเล็กทรอนิกส์ · ก่อสร้างและโยธา · เกษตรศาสตร์ · เทคนิคคอมพิวเตอร์ · คอมพิวเตอร์กราฟิก · อาหารและโภชนาการ · การตลาด · การโรงแรม · โลจิสติกส์ · ช่างเชื่อมโลหะ"
GENERAL = [("คณิตศาสตร์", "major-mathematics"), ("ภาษาอังกฤษ", "major-english"), ("วิทยาศาสตร์ทั่วไป", "major-general-science"),
           ("ฟิสิกส์", "major-physics"), ("ชีววิทยา", "major-biology"), ("สังคมศึกษา", "major-social-studies"), ("พลศึกษา", "major-physical-education")]

CSS = """
[hidden]{display:none!important}
.subs{display:grid;gap:10px;margin:16px 0}
.subs button{display:flex;align-items:center;gap:12px;width:100%;min-height:60px;text-align:left;font:inherit;font-weight:700;color:#2A1418;background:#fff;border:1.5px solid #E6D9CB;border-radius:16px;padding:12px 16px;cursor:pointer}
.subs button:hover{border-color:#8E1B2E}.subs .i{font-size:1.5rem}.subs small{display:block;font-weight:400;color:#7A6468}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:16px;font-size:.92rem}
.link{font:inherit;color:#8E1B2E;background:none;border:0;padding:10px 0;cursor:pointer;text-decoration:underline;flex:none}
.prog{height:8px;border-radius:9px;background:#EADFD2;overflow:hidden}.prog i{display:block;height:100%;width:0;background:#8E1B2E;transition:width .25s}
#stem{font-weight:600;font-size:1.06rem;white-space:pre-line;overflow-wrap:anywhere;margin:4px 0 14px;outline:none}
.ch{display:flex;gap:10px;width:100%;min-height:48px;text-align:left;font:inherit;color:inherit;background:#FBF7F1;border:1.5px solid #E6D9CB;border-radius:12px;padding:11px 13px;margin:8px 0;cursor:pointer;overflow-wrap:anywhere}
.ch span{min-width:0}.ch b{color:#8E1B2E;flex:none;white-space:nowrap}.ch:disabled{cursor:default;color:inherit;opacity:1}
.ch.ok{background:#E7F5EA;border-color:#2E7D43}.ch.ok b{color:#236335}.ch.no{background:#FBE9E9;border-color:#B3261E}
.exp{background:#FFF6DC;border-radius:12px;padding:12px 14px;margin-top:12px;overflow-wrap:anywhere}
.btn{display:block;width:100%;min-height:50px;font:inherit;font-weight:700;color:#fff;background:#8E1B2E;border:0;border-radius:99px;padding:12px 18px;margin-top:14px;cursor:pointer}
button:focus-visible,a:focus-visible{outline:3px solid #C9A227;outline-offset:2px}
.score{text-align:center}.score .n{font-size:2.8rem;line-height:1.2}
.list{padding-left:20px;margin:8px 0}.list li{background:none;padding:2px 0}
@media (prefers-reduced-motion:reduce){.prog i{transition:none}}
"""

JS = r"""
(function(){
var D=JSON.parse(document.getElementById("data").textContent),L=["ก","ข","ค","ง"];
var $=function(id){return document.getElementById(id)},q=new URLSearchParams(location.search);
var src=(q.get("src")||"").replace(/[^A-Za-z0-9_-]/g,"").slice(0,40)||"try-vec";
var ua=navigator.userAgent,inApp=/FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly/i.test(ua),android=/android/i.test(ua);
// Google ไม่ให้ล็อกอินในเบราว์เซอร์ของ Facebook/LINE: Android เปิด Chrome ให้เลย, iPhone ต้องกดเปิดเอง
var go="/prep?src="+encodeURIComponent(src)+"&track=vec",full=location.origin+go;
if(inApp&&/Line\//i.test(ua))go+="&openExternalBrowser=1";
else if(inApp&&android)go="intent://"+location.host+go+"#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url="+encodeURIComponent(full)+";end";
[].forEach.call(document.querySelectorAll('a.go,header a[href="/prep"]'),function(a){a.href=go});
if(inApp&&!android&&!/Line\//i.test(ua))[].forEach.call(document.querySelectorAll(".inapp"),function(x){x.hidden=false});
var cur=null,pos=0,right=0,miss=[];
function show(id){["pick","quiz","done"].forEach(function(k){$(k).hidden=k!==id});window.scrollTo(0,0)}
function start(k){cur=k;pos=0;right=0;miss=[];$("sub").textContent=D[k].name;show("quiz");draw()}
function draw(){var r=D[cur].rows[pos],n=D[cur].rows.length;
 $("no").textContent="ข้อ "+(pos+1)+" จาก "+n;$("bar").style.width=(100*pos/n)+"%";$("stem").textContent=r.stem;
 $("exp").hidden=true;$("next").hidden=true;$("chs").textContent="";
 r.choices.forEach(function(c,i){var b=document.createElement("button"),l=document.createElement("b"),t=document.createElement("span");
  b.type="button";b.className="ch";l.textContent=L[i]+".";t.textContent=c;b.appendChild(l);b.appendChild(t);b.onclick=function(){pick(i)};$("chs").appendChild(b)});
}
function pick(i){var r=D[cur].rows[pos],n=D[cur].rows.length,ok=i===r.answer,bs=$("chs").children;
 for(var k=0;k<bs.length;k++)bs[k].disabled=true;
 bs[r.answer].classList.add("ok");if(ok)right++;else{bs[i].classList.add("no");miss.push(r.stem)}
 $("res").textContent=ok?"✅ ถูกต้อง":"❌ ยังไม่ถูก คำตอบคือข้อ "+L[r.answer];$("why").textContent=r.explanation;
 $("exp").hidden=false;$("bar").style.width=(100*(pos+1)/n)+"%";
 $("next").textContent=pos+1<n?"ข้อต่อไป":"ดูคะแนน";$("next").hidden=false;$("next").scrollIntoView({block:"nearest"})}
$("next").onclick=function(){pos++;if(pos<D[cur].rows.length){draw();window.scrollTo(0,0);$("stem").focus({preventScroll:true})}else end()};
function end(){var n=D[cur].rows.length;$("dsub").textContent=D[cur].name;$("sc").textContent=right+"/"+n;
 $("missbox").hidden=!miss.length;$("miss").textContent="";
 miss.forEach(function(s){var li=document.createElement("li");li.textContent=s.length>90?s.slice(0,90)+"…":s;$("miss").appendChild(li)});show("done")}
$("again").onclick=function(){start(cur)};
[].forEach.call(document.querySelectorAll("[data-m]"),function(b){b.onclick=function(){start(b.getAttribute("data-m"))}});
[].forEach.call(document.querySelectorAll(".back"),function(b){b.onclick=function(){show("pick")}});
if(Object.prototype.hasOwnProperty.call(D,q.get("m")))start(q.get("m"));
})();
"""


def main():
    rows = json.loads((ROOT / "content/prep/try-vec.json").read_text(encoding="utf-8"))
    data = {}
    for key, name, _ in SUBJECTS:
        for r in rows[key]:
            assert len(r["choices"]) == 4 and 0 <= r["answer"] < 4 and r["explanation"], r["id"]
        data[key] = {"name": name, "rows": [{k: r[k] for k in ("stem", "choices", "answer", "explanation")} for r in rows[key]]}
    n = {len(v["rows"]) for v in data.values()}
    assert n == {10}, n
    subs = "".join(f'<button type="button" data-m="{k}"><span class="i" aria-hidden="true">{i}</span><span>{nm}<small>10 ข้อ พร้อมเฉลย</small></span></button>'
                   for k, nm, i in SUBJECTS)
    general = "".join(f'<a href="/prep/sample/{s}/">{nm}</a>' for nm, s in GENERAL)
    inapp = ('<p class="note inapp" hidden>เปิดจาก Facebook อยู่ใช่ไหม? แตะ <b>⋯</b> มุมจอ แล้วเลือก <b>เปิดในเบราว์เซอร์</b> ก่อนสมัคร '
             'เพราะ Google ไม่ให้เข้าสู่ระบบในแอป Facebook</p>')
    doc = (head("ลองทำข้อสอบครูผู้ช่วย สอศ. (อาชีวะ) ฟรี พร้อมเฉลย | ซ้อมสอบ SOBPREP",
                "ลองทำข้อสอบครูผู้ช่วย สอศ. ฟรี ไม่ต้องสมัคร ช่างไฟฟ้ากำลัง ช่างยนต์ ช่างกลโรงงาน คอมพิวเตอร์ธุรกิจ การบัญชี วิชาละ 10 ข้อ กดตอบแล้วรู้ผลทันที",
                VEC_PATH, f"<style>{CSS}</style>")
           + f"""
<div id="pick"><h1>ลองทำข้อสอบครูอาชีวะ ฟรี</h1>
<p class="lead">เลือกวิชา แล้วทำได้เลย ไม่ต้องสมัคร วิชาละ 10 ข้อ ตอบแล้วเห็นเฉลยทันที</p>
<noscript><p>หน้านี้ต้องเปิดใช้ JavaScript ครับ</p></noscript>
<div class="subs">{subs}</div>
<h2>วิชาสามัญที่ สอศ. ก็สอบ</h2><nav class="l">{general}</nav>
<h2 style="margin-top:20px">วิชาอื่นที่มีในแอป</h2><p class="lead">{OTHERS}</p>
<a class="cta go" href="/prep?src=try-vec&amp;track=vec">สมัครฟรี ดูทุกวิชา</a>{inapp}</div>

<div id="quiz" hidden><div class="top"><span id="sub"></span><button type="button" class="link back">เปลี่ยนวิชา</button></div>
<div class="prog"><i id="bar"></i></div>
<section class="q"><div class="n" id="no"></div><div id="stem" tabindex="-1"></div><div id="chs"></div>
<div aria-live="polite"><div class="exp" id="exp" hidden><b id="res"></b><div id="why"></div></div></div>
<button type="button" class="btn" id="next" hidden></button></section></div>

<div id="done" hidden><section class="q score"><div id="dsub"></div><div class="n" id="sc"></div><div>ข้อที่ตอบถูก</div></section>
<section class="q"><h2>ทำต่อในแอปได้ฟรีอีก 3 ชุด</h2><p>สมัครแล้วเลือกได้ทั้ง ภาค ก ภาค ข และวิชาเอก ระบบจะเก็บข้อที่ตอบผิดไว้ให้ทวน และบอกว่าอ่อนหมวดไหน ยังไม่ต้องจ่ายเงิน</p>
<a class="cta go" href="/prep?src=try-vec&amp;track=vec" style="margin:14px 0 6px">สมัครฟรี ทำต่อเลย</a>{inapp}
<div class="top"><button type="button" class="link" id="again">ทำชุดนี้อีกครั้ง</button><button type="button" class="link back">ลองวิชาอื่น</button></div></section>
<section class="q" id="missbox" hidden><h2>ข้อที่ควรทวน</h2><ul class="list" id="miss"></ul></section></div>

<footer>เป็นข้อสอบฝึกตามหัวข้อที่ออกสอบ ไม่ใช่ข้อสอบจริง และไม่รับประกันว่าจะออกสอบ ·
<a href="/prep/privacy">ความเป็นส่วนตัวและข้อกำหนด</a> · ติดต่อ LINE @701pvghq</footer>
<script type="application/json" id="data">{json.dumps(data, ensure_ascii=False).replace("</", "<" + chr(92) + "/")}</script>
<script>{JS}</script></main></body></html>""")
    out = OUT / "vec" / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(doc, encoding="utf-8")
    print("wrote", out, len(doc) // 1024, "KB")


if __name__ == "__main__":
    main()
