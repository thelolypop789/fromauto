import { useEffect, useState } from "react";
import Mascot, { type Mood } from "./Mascot";
import { IconCheck, IconX } from "./icons";
import type { Track } from "./api";
import { navigate, useBackClose } from "./router";
import { LIFETIME_FROM, LIFETIME_UNTIL } from "./config";

// One-off notices on Home, each shown once per device until it expires. The first unseen one that applies opens;
// add a notice with a new id. `track` limits a notice to สพฐ. ("obec") or สอศ. ("vec") users. `before`: only accounts
// created before then see it, so a fix notice never greets someone who signed up after the problem was gone.
// `cta`: a second button that opens a page; `notOwner`: hidden from accounts that already own the full pack for life.
// `from`: not shown before this time; `tag` / `mood` / `ok`: the label above the title, the mascot pose, the close button text.
type Notice = { id: string; until: string; before: string; track?: Track; title: string; intro: string; points: string[]; note: string;
  cta?: { label: string; to: string }; notOwner?: boolean; from?: string; tag?: string; mood?: Mood; ok?: string };
const NOTICES: Notice[] = [
  {
    // โปรปีใหม่: ช่วงขายเดียวกับ LIFETIME_FROM / LIFETIME_UNTIL ใน config.ts
    id: "2026-12-lifetime-newyear", from: LIFETIME_FROM, until: LIFETIME_UNTIL, before: "2099-01-01T00:00:00+07:00", notOwner: true,
    tag: "โปรปีใหม่", mood: "cheer",
    title: "แพ็กตลอดชีพกลับมาแล้ว 379 บาท",
    intro: "จ่ายครั้งเดียว ใช้แพ็กครบทุกภาคได้ทุกรอบสอบ ไม่ต้องต่ออายุ เปิดขายถึง 5 มกราคม 2570 เวลา 23:59 น.",
    points: [
      "ได้ครบทั้งภาค ก ภาค ข และวิชาเอก รวมข้อสอบที่เพิ่มใหม่",
      "มีแพ็กอยู่แล้ว จ่ายแค่ส่วนต่าง ระบบคิดยอดให้ในหน้าซื้อ",
      "แบบ 3 เดือนและรายปียังซื้อได้ราคาเดิม",
    ],
    note: "ส่งสลิปในแอปภายใน 23:59 น. ของวันที่ 5 ม.ค. แม้จะอนุมัติหลังเที่ยงคืนก็ได้สิทธิ์ตลอดชีพ",
    cta: { label: "ดูแพ็กตลอดชีพ", to: "/prep/buy?pkg=ALL&term=lifetime" },
  },
  {
    // ขอบคุณ + ให้กำลังใจคืนก่อนสอบ (ตัวเลขจากระบบ 13 พ.ย. 2569 08:47 น.) — ขึ้นก่อนประกาศซื้อขาด ไม่ขายของ
    id: "2026-11-thanks-exam", from: "2026-11-13T18:00:00+07:00", until: "2026-11-16T00:00:00+07:00", before: "2099-01-01T00:00:00+07:00",
    tag: "จากใจทีมงาน SOBPREP", mood: "cheer", ok: "สู้ ๆ ครับ 💪",
    title: "ขอบคุณคุณครูทุกคน ที่ซ้อมมาด้วยกัน 🤍",
    intro: "ยังไม่ถึงเดือน คุณครูทุกคนช่วยกันทำสิ่งนี้",
    points: [
      "ตอบข้อสอบรวมกันกว่า 355,000 ข้อ ทำจบไปแล้ว 20,004 ชุด",
      "กว่า 31,000 ข้อ ถูกตอบระหว่างเที่ยงคืนถึงตีห้า หลังงาน หลังสอน ตอนที่ได้เวลาของตัวเอง",
      "8,695 ครั้ง ที่กลับไปทวนข้อที่เคยผิด ไม่ยอมแพ้",
    ],
    note: "สิ่งที่ทีมงานหวังจริง ๆ คือ ขอให้นี่เป็นรอบสุดท้ายที่คุณครูต้องใช้เว็บเรา คืนนี้นอนให้พอ เตรียมบัตรประชาชน บัตรเข้าสอบ ดินสอ 2B ไว้ข้างหัวนอน ภาค ก เสาร์ 14 · ภาค ข อาทิตย์ 15 พ.ย. ขอให้ทุกคนได้บรรจุครับ",
  },
  {
    id: "2026-11-lifetime-last", until: "2026-11-16T00:00:00+07:00", before: "2099-01-01T00:00:00+07:00", notOwner: true,
    title: "แพ็กซื้อขาด ขายถึง 15 พ.ย. นี้เท่านั้น",
    intro: "แพ็กแบบซื้อขาด (จ่ายครั้งเดียว ใช้ได้ทุกรอบสอบ) จะขายถึงวันเสาร์ที่ 15 พฤศจิกายน 2569 เวลา 23:59 น. เป็นวันสุดท้าย",
    points: [
      "ซื้อขาดภายใน 15 พ.ย. ใช้ได้ตลอดไป รวมทุกรอบสอบครูผู้ช่วยปีต่อ ๆ ไป ไม่ต้องจ่ายเพิ่ม",
      "ตั้งแต่ 16 พ.ย. แพ็กครบทุกภาคเป็นรายปี 219 บาท หรือ 3 เดือน 129 บาท · ภาค ข + วิชาเอก รายปี 169 บาท หรือ 3 เดือน 99 บาท",
      "มีแพ็กรายรอบอยู่แล้ว อัปเกรดเป็นซื้อขาดได้ จ่ายแค่ส่วนต่าง",
      "ใครซื้อขาดไปแล้ว สิทธิ์ทุกอย่างยังอยู่ครบเหมือนเดิม",
    ],
    note: "ส่งสลิปในแอปภายในเวลา 23:59 น. ของวันที่ 15 พ.ย. ทีมงานตรวจให้ตามปกติ แม้จะอนุมัติหลังเที่ยงคืนก็ได้สิทธิ์ซื้อขาด",
    cta: { label: "ดูแพ็กซื้อขาด", to: "/prep/buy?pkg=ALL&term=lifetime" },
  },
  {
    // หลังสอบภาค ข: ขอบคุณ + ผลเทียบประเด็นที่ผู้เข้าสอบเล่า + แพ็กใช้ต่อได้ (ตัวเลขจากระบบ 15 พ.ย. 2569) — อยู่หลังประกาศซื้อขาด
    // จึงขึ้นหลังจากคนที่ยังไม่ซื้อขาดปิดประกาศนั้นแล้ว (หรือหลังเที่ยงคืนที่ประกาศนั้นหมดอายุ)
    id: "2026-11-after-exam", from: "2026-11-15T18:00:00+07:00", until: "2026-12-01T00:00:00+07:00", before: "2099-01-01T00:00:00+07:00",
    track: "obec", tag: "จากใจทีมงาน SOBPREP", mood: "cheer", ok: "ขอบคุณครับ",
    title: "สอบเสร็จแล้ว พักก่อนนะครับ 🙏",
    intro: "ขอบคุณคุณครูทุกท่านที่ซ้อมมาจนถึงวันสอบ เช้าวันสอบภาค ข ตี 5 – 9 โมง ยังทำกันกว่า 13,000 ข้อ ไม่ว่าผลจะออกมาอย่างไร ความตั้งใจนี้มีค่ามากครับ",
    points: [
      "เทียบกับประเด็นที่ผู้เข้าสอบเล่า: 54 จาก 116 ประเด็นมีในคลังก่อนสอบ (ภาค ข 57% · ก3 68% · ก2 41% · ก1 12%)",
      "เพิ่มแนวข้อสอบ 2569 ที่เรียบเรียงใหม่แล้ว 390+ ข้อ และกำลังเติมภาค ก1 กับวิชาเอกที่ยังน้อย",
      "แพ็กตลอดชีพใช้ต่อได้ทุกรอบสอบ · แพ็กรายรอบใช้ได้ครบ 3 เดือนตามเดิม",
    ],
    note: "เจอหัวข้อไหนในห้องสอบ บอกกันได้ที่หน้าสรุปหลังสอบหรือคอมเมนต์ในเพจ ทีมงานจะนำมาเรียบเรียงใหม่ให้รุ่นต่อไปได้ซ้อม · แนวข้อสอบเรียบเรียงใหม่ ไม่ใช่ข้อสอบจริง",
    cta: { label: "ดูแนวข้อสอบ 2569", to: "/prep/past" },
  },
  {
    id: "2026-10-track-fix", until: "2026-11-15T00:00:00+07:00", before: "2026-10-26T00:30:00+07:00", track: "obec",
    title: "แก้ไขแล้ว: ข้อสอบ สอศ. ปนในชุดสาย สพฐ.",
    intro: "ขอบคุณผู้ใช้ที่แจ้งเข้ามา ทีมงานพบว่าปุ่ม \"เลือกฝึกตามภาค\" ในหน้าแรก ดึงหัวข้อของสาย สอศ. (หลักสูตรอาชีวะ ประกันคุณภาพอาชีวะ บริบทโลกและ SEP และ พ.ร.บ.การอาชีวศึกษา) มาปนในชุดวิชาชีพครูและกฎหมาย ตอนนี้แก้ไขแล้ว",
    points: [
      "ชุดที่สร้างใหม่ตั้งแต่วันนี้ มีเฉพาะข้อสอบของสาย สพฐ.",
      "หน้าแนวข้อสอบเก่า แสดงเฉพาะของสายที่คุณเลือก",
      "จำลองสอบจริงและความพร้อมสอบ (ERI) ไม่ได้รับผลกระทบ",
    ],
    note: "ชุดที่สร้างไว้ก่อนหน้านี้อาจยังมีข้อ สอศ. ปนอยู่ แนะนำให้สร้างชุดใหม่ ขออภัยในความไม่สะดวกครับ",
  },
  {
    id: "2026-10-question-cleanup", until: "2026-11-08T00:00:00+07:00", before: "2026-10-26T00:30:00+07:00",
    title: "ปรับปรุงคลังข้อสอบแล้ว",
    intro: "ขอบคุณทุกท่านที่ช่วยกดรายงานข้อสอบเข้ามา ทีมงานได้ตรวจคลังข้อสอบทั้งหมดอีกครั้ง และดำเนินการดังนี้",
    points: [
      "นำข้อที่โจทย์ซ้ำกันออก คงไว้เฉพาะข้อที่เฉลยถูกต้อง",
      "แก้ไขกรณีโจทย์เดียวกันแต่เฉลยไม่ตรงกัน โดยตรวจกับตำราและตัวบทกฎหมาย",
      "ตรวจเฉลยวิชาเอกอุตสาหกรรมศิลป์และภาษาไทยซ้ำอีกรอบ",
    ],
    note: "ชุดที่สร้างใหม่จะไม่พบข้อซ้ำแล้ว ส่วนชุดเดิม เมื่อเริ่มรอบถัดไประบบจะนำข้อดังกล่าวออกให้อัตโนมัติ หากยังพบข้อที่น่าสงสัย กดปุ่ม “รายงาน” ในข้อนั้นได้เลย ทีมงานจะตรวจสอบและแจ้งผลกลับในแอป",
  },
];
const key = (id: string) => `pp-notice-${id}`;
const seen = (id: string) => { try { return localStorage.getItem(key(id)) === "1"; } catch { return true; } };

export default function Announcement({ track, joined, lifetimeOwner }: { track?: Track; joined?: string; lifetimeOwner?: boolean }) {
  const [n, setN] = useState<Notice | null>(null);
  useEffect(() => {
    const since = joined ? new Date(joined).getTime() : 0;
    const next = NOTICES.find(x => !seen(x.id) && Date.now() <= new Date(x.until).getTime() && (!x.from || Date.now() >= new Date(x.from).getTime()) && since < new Date(x.before).getTime()
      && (!x.track || x.track === (track ?? "obec")) && !(x.notOwner && lifetimeOwner));
    if (!next) return;
    // Wait for the track/major pickers to close; never stack on another dialog.
    let id = 0;
    const tryOpen = () => { if (document.querySelector(".pp-modal")) id = window.setTimeout(tryOpen, 1500); else setN(next); };
    id = window.setTimeout(tryOpen, 800);
    return () => window.clearTimeout(id);
  }, [track, joined, lifetimeOwner]);
  const close = () => { if (n) try { localStorage.setItem(key(n.id), "1"); } catch { /* private mode */ } setN(null); };
  useBackClose(close, !!n);
  // Closing pops the dialog's history entry (history.back is async): open the page once that pop has landed.
  const openCta = (to: string) => {
    let done = false;
    const go = () => { if (done) return; done = true; window.removeEventListener("popstate", go); navigate(to); };
    window.addEventListener("popstate", go);
    window.setTimeout(go, 400);
    close();
  };
  if (!n) return null;
  return (
    <div className="pp-modal" role="dialog" aria-modal="true" aria-labelledby="pp-notice-h" onClick={close}>
      <div className="pp-modal-box pp-notice" onClick={e => e.stopPropagation()}>
        <button className="pp-x pp-inst-x" onClick={close} aria-label="ปิด"><IconX /></button>
        <div className="pp-notice-hero"><Mascot costume="teacher" mood={n.mood ?? "happy"} size={96} motion="pop" /></div>
        <span className="pp-notice-tag">{n.tag ?? "ประกาศจากทีมงาน"}</span>
        <h3 id="pp-notice-h">{n.title}</h3>
        <p>{n.intro}</p>
        <ul>{n.points.map(t => <li key={t}><IconCheck size={16} /><span>{t}</span></li>)}</ul>
        <p className="pp-muted small">{n.note}</p>
        {n.cta && <button className="pp-btn pp-btn-gold pp-wide" onClick={() => openCta(n.cta!.to)}>{n.cta.label}</button>}
        <button className={n.cta ? "pp-btn pp-btn-ghost pp-wide" : "pp-btn pp-inst-go"} onClick={close}>{n.ok ?? "รับทราบ"}</button>
      </div>
    </div>
  );
}
