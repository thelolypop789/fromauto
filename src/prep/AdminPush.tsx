import { useCallback, useEffect, useState } from "react";
import { rpc, thaiError } from "./api";
import { ask } from "./dialog";
import PushCard from "./PushCard";

type Audience = "no_lifetime" | "free" | "expiring" | "all" | "me";
type Info = { devices: number; counts: Record<Audience, number>;
  history: { id: number; title: string; body: string; url: string; audience: Audience; created_at: string; targets: number; sent: number; failed: number }[] };
const AUD: [Audience, string][] = [["no_lifetime", "ยังไม่มีแพ็กตลอดชีพ"], ["free", "ยังไม่มีแพ็ก"], ["expiring", "แพ็กหมดใน 14 วัน"], ["all", "ทุกคน"]];
const label = (a: Audience) => a === "me" ? "ทดสอบ (ตัวเอง)" : AUD.find(x => x[0] === a)?.[1] ?? a;
const PAGES: [string, string][] = [["/prep/buy?pkg=ALL&term=lifetime", "ซื้อแพ็กตลอดชีพ"], ["/prep/buy", "ซื้อแพ็ก"], ["/prep", "หน้าแรก"], ["/prep/daily", "ข้อสอบประจำวัน"], ["/prep/calendar", "ปฏิทินสอบ"]];

// ส่งแจ้งเตือนขึ้นโทรศัพท์ของคนที่กดเปิดไว้ (ไม่ใช้โควตา LINE)
export default function AdminPush() {
  const [info, setInfo] = useState<Info | null>(null);
  const [f, setF] = useState({ title: "", body: "", url: PAGES[0][0], aud: "no_lifetime" as Audience });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(() => rpc<Info>("prep_admin_push_info").then(setInfo).catch(e => setMsg({ ok: false, text: thaiError(e) })), []);
  useEffect(() => { load(); }, [load]);
  const ready = f.title.trim() && f.body.trim() && !busy;
  const send = async (aud: Audience) => {
    if (!ready) return;
    if (aud !== "me" && !(await ask({ title: `ส่งถึง ${info?.counts[aud] ?? 0} คน?`, body: `กลุ่ม: ${label(aud)}\n${f.title}\nส่งแล้วเรียกคืนไม่ได้`, ok: "ส่งเลย" }))) return;
    setBusy(true); setMsg(null);
    try {
      const n = await rpc<number>("prep_admin_push_send", { p_title: f.title, p_body: f.body, p_url: f.url, p_audience: aud });
      setMsg(n ? { ok: true, text: `เข้าคิวส่งแล้ว ${n} คน` } : { ok: false, text: aud === "me" ? "เครื่องของคุณยังไม่ได้เปิดแจ้งเตือน กด “เปิด” ด้านบนก่อน" : "ยังไม่มีใครในกลุ่มนี้เปิดแจ้งเตือน" });
      window.setTimeout(load, 4000);
    } catch (e) { setMsg({ ok: false, text: e instanceof Error && e.message.includes("push_duplicate") ? "เพิ่งส่งข้อความนี้ให้กลุ่มนี้ไปแล้ว รอ 10 นาทีก่อนส่งซ้ำ" : thaiError(e) }); }
    setBusy(false);
  };
  return (
    <>
      <PushCard where="account" />
      <div className="pp-card pp-pushform">
        <h3>ส่งแจ้งเตือนขึ้นโทรศัพท์</h3>
        <p className="pp-muted small">ถึงเฉพาะคนที่กดเปิดแจ้งเตือน ตอนนี้ {info?.counts.all ?? "…"} คน ({info?.devices ?? "…"} เครื่อง) · ไม่ใช้โควตา LINE</p>
        <label className="small pp-muted" htmlFor="push-t">หัวข้อ</label>
        <input id="push-t" className="pp-input" maxLength={80} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder="เช่น แพ็กตลอดชีพ 379 บาท ถึง 4 ม.ค." />
        <label className="small pp-muted" htmlFor="push-b">ข้อความ</label>
        <textarea id="push-b" className="pp-input" rows={3} maxLength={240} value={f.body} onChange={e => setF({ ...f, body: e.target.value })} placeholder="เช่น มีแพ็กอยู่แล้วจ่ายแค่ส่วนต่าง แตะเพื่อดูยอดของคุณ" />
        <label className="small pp-muted" htmlFor="push-u">แตะแล้วเปิดหน้า</label>
        <select id="push-u" className="pp-input" value={f.url} onChange={e => setF({ ...f, url: e.target.value })}>
          {PAGES.map(([u, l]) => <option key={u} value={u}>{l}</option>)}
        </select>
        <label className="small pp-muted">ส่งถึง</label>
        <div className="pp-seg pp-seg-2">
          {AUD.map(([k, l]) => <button key={k} className={f.aud === k ? "on" : ""} onClick={() => setF({ ...f, aud: k })}>{l} · {info?.counts[k] ?? "…"}</button>)}
        </div>
        <div className="pp-row">
          <button className="pp-btn pp-btn-outline" disabled={!ready} onClick={() => send("me")}>ทดสอบส่งหาตัวเอง</button>
          <button className="pp-btn pp-btn-primary" disabled={!ready || !info?.counts[f.aud]} onClick={() => send(f.aud)}>{busy ? "กำลังส่ง..." : `ส่ง ${info?.counts[f.aud] ?? 0} คน`}</button>
        </div>
        {msg && <div className={msg.ok ? "pp-success" : "pp-error"}>{msg.text}</div>}
      </div>
      {info && info.history.length > 0 && (
        <div className="pp-card">
          <h3>ส่งล่าสุด</h3>
          {info.history.map(h => (
            <div key={h.id} className="pp-notif">
              <div className="pp-notif-h"><b>{h.title}</b><span className="pp-muted small">{new Date(h.created_at).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span></div>
              <div className="pp-notif-b">{h.body}</div>
              <div className="pp-muted small">{label(h.audience)} · ส่งสำเร็จ {h.sent}/{h.targets} คน{h.failed ? ` · ไม่สำเร็จ ${h.failed}` : ""}</div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
