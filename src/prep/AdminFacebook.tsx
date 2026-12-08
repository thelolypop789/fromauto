import { useCallback, useEffect, useState } from "react";
import { rpc, supabase, thaiError } from "./api";

type Status = "draft" | "scheduled" | "posting" | "fb_scheduled" | "unscheduling" | "posted" | "failed" | "cancelled";
type CStatus = "none" | "pending" | "commenting" | "done" | "failed";
type Post = {
  id: number; title: string; caption: string; image_path: string | null; extra_images: string[] | null; video_path: string | null; comment_text: string | null; comment_image_path: string | null;
  comment_delay_min: number; scheduled_at: string | null; status: Status; fb_post_id: string | null; posted_at: string | null;
  comment_status: CStatus; commented_at: string | null; error: string | null;
};
type Data = { settings: { enabled: boolean; daily_limit: number }; posted_24h: number; posts: Post[] };

const STATUS: Record<Status, { label: string; cls: string }> = {
  draft: { label: "ร่าง รออนุมัติ", cls: "" }, scheduled: { label: "อนุมัติแล้ว รอเวลา", cls: "warn" }, posting: { label: "กำลังโพสต์", cls: "warn" },
  fb_scheduled: { label: "ตั้งเวลาในแพลนเนอร์แล้ว", cls: "warn" }, unscheduling: { label: "กำลังถอนจากแพลนเนอร์", cls: "warn" },
  posted: { label: "โพสต์แล้ว", cls: "ok" }, failed: { label: "ผิดพลาด", cls: "bad" }, cancelled: { label: "ยกเลิก", cls: "" },
};
const CSTATUS: Record<CStatus, string> = { none: "", pending: "รอคอมเมนต์เฉลย", commenting: "กำลังคอมเมนต์", done: "คอมเมนต์เฉลยแล้ว", failed: "คอมเมนต์ไม่สำเร็จ" };
// แท็บเรียงตามงานที่ต้องทำ: ร่างรออนุมัติขึ้นก่อน (เรียงเวลาใกล้สุดก่อน), โพสต์แล้วเรียงใหม่สุดก่อน
const WAITING = ["scheduled", "posting", "fb_scheduled", "unscheduling"];
const FILTERS: [string, string, (p: Post) => boolean, "asc" | "desc"][] = [
  ["draft", "รออนุมัติ", p => p.status === "draft", "asc"],
  ["scheduled", "รอโพสต์", p => WAITING.includes(p.status), "asc"],
  ["bad", "ผิดพลาด", p => p.status === "failed" || p.comment_status === "failed", "desc"],
  ["posted", "โพสต์แล้ว", p => p.status === "posted", "desc"],
  ["all", "ทั้งหมด", () => true, "desc"],
];
const PAGE = 20;
const timeOf = (p: Post) => new Date(p.status === "posted" ? p.posted_at ?? p.scheduled_at ?? 0 : p.scheduled_at ?? 0).getTime();
const overdue = (p: Post) => p.status === "draft" && !!p.scheduled_at && new Date(p.scheduled_at).getTime() < Date.now() - 5 * 60000;
const fmt = (s: string | null) => (s ? new Date(s).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" }) : "ยังไม่ได้ตั้งเวลา");
const toLocalInput = (s: string | null) => {
  if (!s) return "";
  const d = new Date(s);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

async function callAgent(action: "test" | "tick"): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.functions.invoke("prep-fb-agent", { body: { action } });
  if (error) {
    let msg = error.message;
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error; } catch { /* keep generic */ }
    throw new Error(msg);
  }
  return data as Record<string, unknown>;
}

function Thumb({ path }: { path: string | null }) {
  const [url, setUrl] = useState<{ path: string; url: string } | null>(null);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    supabase.storage.from("fb-media").createSignedUrl(path, 3600).then(({ data }) => { if (alive && data) setUrl({ path, url: data.signedUrl }); });
    return () => { alive = false; };
  }, [path]);
  if (!path) return null;
  return url?.path === path ? <img src={url.url} alt="" className="pp-fb-thumb" /> : <div className="pp-fb-thumb" />;
}

function VideoThumb({ path, small }: { path: string | null; small?: boolean }) {
  const [url, setUrl] = useState<{ path: string; url: string } | null>(null);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    supabase.storage.from("fb-media").createSignedUrl(path, 3600).then(({ data }) => { if (alive && data) setUrl({ path, url: data.signedUrl }); });
    return () => { alive = false; };
  }, [path]);
  if (!path) return null;
  const sz = small ? { width: 90, height: 160 } : { width: 140, height: 248 };
  return url?.path === path ? <video src={url.url} controls preload="metadata" className="pp-fb-thumb" style={{ ...sz, objectFit: "cover" }} /> : <div className="pp-fb-thumb" style={sz} />;
}

// Reels: แนวตั้ง 9:16 ยาว 3–90 วินาที; Supabase รับไฟล์ละไม่เกิน 50MB
const MAX_VIDEO_MB = 50;
async function upload(file: File, video = false): Promise<string> {
  if (video && file.size > MAX_VIDEO_MB * 1024 * 1024) throw new Error(`วิดีโอใหญ่เกิน ${MAX_VIDEO_MB}MB`);
  const ext = (file.name.split(".").pop() ?? (video ? "mp4" : "png")).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || (video ? "mp4" : "png");
  const path = `${video ? "reels" : "posts"}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from("fb-media").upload(path, file, { contentType: file.type || undefined });
  if (error) throw new Error(`อัปโหลด${video ? "วิดีโอ" : "รูป"}ไม่สำเร็จ: ` + error.message);
  return path;
}

// images: every picture of the post in order (Facebook allows 10); saved as image_path = first + extra_images = the rest.
const MAX_IMAGES = 10;
type Draft = { id?: number; title: string; caption: string; images: string[]; video_path: string | null; comment_text: string; comment_image_path: string | null; comment_delay_min: number; scheduled_at: string };
const blank: Draft = { title: "", caption: "", images: [], video_path: null, comment_text: "", comment_image_path: null, comment_delay_min: 150, scheduled_at: "" };
const imagesOf = (p: Pick<Post, "image_path" | "extra_images">) => [p.image_path, ...(p.extra_images ?? [])].filter((x): x is string => !!x);

function Editor({ init, onSaved, onCancel }: { init: Draft; onSaved: () => void; onCancel: () => void }) {
  const [d, setD] = useState(init);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true); setError("");
    try { const path = await upload(f); setD(x => ({ ...x, comment_image_path: path })); } catch (e) { setError(thaiError(e)); }
    setBusy(false);
  };
  const addImages = async (files: FileList | null) => {
    const list = Array.from(files ?? []).slice(0, MAX_IMAGES - d.images.length);
    if (!list.length) return;
    setBusy(true); setError("");
    try {
      for (const f of list) { const path = await upload(f); setD(x => ({ ...x, images: [...x.images, path].slice(0, MAX_IMAGES) })); }
    } catch (e) { setError(thaiError(e)); }
    setBusy(false);
  };
  const pickVideo = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true); setError("");
    try { const path = await upload(f, true); setD(x => ({ ...x, video_path: path })); } catch (e) { setError(thaiError(e)); }
    setBusy(false);
  };
  const moveFirst = (i: number) => setD(x => ({ ...x, images: [x.images[i], ...x.images.filter((_, k) => k !== i)] }));
  const save = async () => {
    setBusy(true); setError("");
    try {
      const { images, ...rest } = d;
      await rpc("prep_admin_fb_save", { p_post: { ...rest, image_path: images[0] ?? null, extra_images: images.slice(1),
                                                   scheduled_at: d.scheduled_at ? new Date(d.scheduled_at).toISOString() : null } });
      onSaved();
    } catch (e) { setError(thaiError(e)); setBusy(false); }
  };
  return (
    <div className="pp-ai-edit pp-fb-edit">
      <label><span className="pp-muted small">ชื่อโพสต์ (เห็นเฉพาะแอดมิน)</span>
        <input className="pp-input" value={d.title} maxLength={120} onChange={e => setD({ ...d, title: e.target.value })} /></label>
      <label><span className="pp-muted small">เวลาโพสต์</span>
        <input className="pp-input" type="datetime-local" value={d.scheduled_at} onChange={e => setD({ ...d, scheduled_at: e.target.value })} /></label>
      <label><span className="pp-muted small">{d.video_path ? "คำบรรยายคลิป" : "แคปชั่น"}</span>
        <textarea className="pp-input" rows={6} value={d.caption} onChange={e => setD({ ...d, caption: e.target.value })} /></label>
      {!d.images.length && (
        <div><span className="pp-muted small">วิดีโอ (ลงเป็น Reels · แนวตั้ง 9:16 · 3–90 วินาที · ไม่เกิน {MAX_VIDEO_MB}MB · ใส่รูปพร้อมกันไม่ได้)</span><br />
          <VideoThumb path={d.video_path} />
          <input type="file" accept="video/mp4,video/quicktime" disabled={busy} onChange={e => { pickVideo(e.target.files?.[0]); e.target.value = ""; }} />
          {d.video_path && <button type="button" className="pp-chipbtn" onClick={() => setD({ ...d, video_path: null })}>เอาวิดีโอออก</button>}
        </div>
      )}
      {!d.video_path && <div><span className="pp-muted small">รูปโพสต์ ({d.images.length}/{MAX_IMAGES}) · รูปแรกเป็นรูปหลัก</span>
        <div className="pp-fb-imgs">
          {d.images.map((path, i) => (
            <div key={path} className="pp-fb-img">
              <Thumb path={path} />
              <div>
                {i > 0 && <button type="button" className="pp-chipbtn" disabled={busy} onClick={() => moveFirst(i)}>ให้เป็นรูปแรก</button>}
                <button type="button" className="pp-chipbtn" disabled={busy} onClick={() => setD(x => ({ ...x, images: x.images.filter((_, k) => k !== i) }))}>เอาออก</button>
              </div>
            </div>
          ))}
        </div>
        {d.images.length < MAX_IMAGES && (
          <input type="file" multiple accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e => { addImages(e.target.files); e.target.value = ""; }} />)}
      </div>}
      <label><span className="pp-muted small">คอมเมนต์เฉลย (เว้นว่างถ้าไม่ต้องการ)</span>
        <textarea className="pp-input" rows={5} value={d.comment_text} onChange={e => setD({ ...d, comment_text: e.target.value })} /></label>
      <div><span className="pp-muted small">รูปในคอมเมนต์ (ไม่บังคับ)</span><br />
        <Thumb path={d.comment_image_path} />
        <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e => pick(e.target.files?.[0])} />
        {d.comment_image_path && <button type="button" className="pp-chipbtn" onClick={() => setD({ ...d, comment_image_path: null })}>เอารูปออก</button>}
      </div>
      <label><span className="pp-muted small">คอมเมนต์หลังโพสต์กี่นาที</span>
        <input className="pp-input" type="number" min={0} max={1440} value={d.comment_delay_min} onChange={e => setD({ ...d, comment_delay_min: Number(e.target.value) })} /></label>
      {error && <div className="pp-error">{error}</div>}
      <div className="pp-ai-act">
        <button className="pp-btn pp-btn-primary" disabled={busy} onClick={save}>บันทึก</button>
        <button className="pp-btn pp-btn-ghost" disabled={busy} onClick={onCancel}>ยกเลิก</button>
      </div>
    </div>
  );
}

function Row({ p, onChanged, setError }: { p: Post; onChanged: () => void; setError: (s: string) => void }) {
  const [edit, setEdit] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (fn: string, args: Record<string, unknown>, confirmMsg?: string) => {
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    setBusy(true); setError("");
    try { await rpc(fn, args); onChanged(); } catch (e) { setError(thaiError(e)); }
    setBusy(false);
  };
  const st = STATUS[p.status] ?? { label: p.status, cls: "" };
  const [more, setMore] = useState(false);
  const late = overdue(p);
  const editable = !["posting", "posted", "fb_scheduled", "unscheduling"].includes(p.status);
  return (
    <div className="pp-ai-card">
      <div className="pp-ai-h">
        <span className={`pp-badge ${st.cls}`}>{st.label}</span>
        {p.comment_status !== "none" && <span className={`pp-badge ${p.comment_status === "failed" ? "bad" : p.comment_status === "done" ? "ok" : ""}`}>{CSTATUS[p.comment_status]}</span>}
        {p.video_path && <span className="pp-badge">🎬 Reel</span>}
        <b>{p.title}</b>
        <span className="pp-muted small">{p.status === "posted" ? `โพสต์ ${fmt(p.posted_at)}` : fmt(p.scheduled_at)}</span>
        {late && <span className="pp-badge bad">เลยเวลาแล้ว · กด "แก้ไข" ตั้งเวลาใหม่ก่อนอนุมัติ</span>}
      </div>
      {edit ? (
        <Editor
          init={{ id: p.id, title: p.title, caption: p.caption, images: imagesOf(p), video_path: p.video_path, comment_text: p.comment_text ?? "", comment_image_path: p.comment_image_path, comment_delay_min: p.comment_delay_min, scheduled_at: toLocalInput(p.scheduled_at) }}
          onSaved={() => { setEdit(false); onChanged(); }} onCancel={() => setEdit(false)} />
      ) : (
        <div className="pp-fb-body">
          <div className="pp-fb-imgs">{imagesOf(p).map(path => <Thumb key={path} path={path} />)}<VideoThumb path={p.video_path} small /></div>
          <div>
            <div className={`pp-ai-q${more ? "" : " pp-fb-clamp"}`}>{p.caption || <span className="pp-muted">(ไม่มีแคปชั่น)</span>}</div>
            {more && p.comment_text && <div className="pp-ai-an"><b>คอมเมนต์ (หลัง {p.comment_delay_min} นาที):</b><br />{p.comment_text}</div>}
            {(p.caption.length > 120 || p.comment_text) && <button type="button" className="pp-chipbtn" onClick={() => setMore(!more)}>{more ? "ย่อ" : "ดูข้อความทั้งหมด + คอมเมนต์"}</button>}
          </div>
        </div>
      )}
      {p.status === "fb_scheduled" && <p className="pp-muted small">อยู่ในแพลนเนอร์ของ Facebook แล้ว — เลื่อนเวลา/แก้ข้อความได้ที่ Meta Business Suite → แพลนเนอร์ (ระบบอัปเดตเวลาตามแพลนเนอร์ให้เอง) Facebook จะโพสต์เองแม้ปิดสวิตช์หลัก</p>}
      {p.error && <div className="pp-error">{p.error}</div>}
      {!edit && (
        <div className="pp-ai-act">
          {(p.status === "draft" || p.status === "failed" || p.status === "cancelled") && (
            <button className="pp-btn pp-btn-primary" disabled={busy}
              onClick={() => run("prep_admin_fb_set_status", { p_ids: [p.id], p_status: "scheduled" },
                p.status === "failed" ? "ตรวจที่เพจแล้วหรือยังว่าโพสต์นี้ยังไม่ขึ้น? ถ้าขึ้นแล้ว การอนุมัติซ้ำจะโพสต์ซ้ำ" : undefined)}>
              {p.status === "draft" ? "อนุมัติ" : "อนุมัติอีกครั้ง"}
            </button>
          )}
          {(p.status === "scheduled" || p.status === "fb_scheduled") && <button className="pp-btn pp-btn-ghost" disabled={busy} onClick={() => run("prep_admin_fb_set_status", { p_ids: [p.id], p_status: "draft" },
            p.status === "fb_scheduled" ? "ถอนโพสต์นี้ออกจากแพลนเนอร์ของ Facebook แล้วกลับเป็นร่าง? (ระบบลบในรอบถัดไป ภายใน ~10 นาที)" : undefined)}>ดึงกลับเป็นร่าง</button>}
          {p.status === "posted" && p.comment_status === "failed" && <button className="pp-btn pp-btn-ghost" disabled={busy} onClick={() => run("prep_admin_fb_retry_comment", { p_id: p.id })}>ลองคอมเมนต์ใหม่</button>}
          {editable && <button className="pp-btn pp-btn-ghost" disabled={busy} onClick={() => setEdit(true)}>แก้ไข</button>}
          {(p.status === "draft" || p.status === "scheduled" || p.status === "fb_scheduled") && <button className="pp-btn pp-btn-ghost" disabled={busy} onClick={() => run("prep_admin_fb_set_status", { p_ids: [p.id], p_status: "cancelled" },
            p.status === "fb_scheduled" ? "ยกเลิกและลบโพสต์ที่ตั้งเวลาไว้ในแพลนเนอร์ของ Facebook?" : undefined)}>ยกเลิก</button>}
          {editable && !p.fb_post_id && p.status !== "scheduled" && <button className="pp-btn pp-btn-ghost" disabled={busy} onClick={() => run("prep_admin_fb_delete", { p_id: p.id }, `ลบ "${p.title}" ถาวร?`)}>ลบ</button>}
        </div>
      )}
    </div>
  );
}

export default function AdminFacebook() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setData(await rpc<Data>("prep_admin_fb_list")); } catch (e) { setError(thaiError(e)); }
  }, []);
  useEffect(() => {
    let alive = true;
    rpc<Data>("prep_admin_fb_list").then(d => { if (alive) setData(d); }).catch(e => { if (alive) setError(thaiError(e)); });
    return () => { alive = false; };
  }, []);

  const guard = async (fn: () => Promise<void>) => { setBusy(true); setError(""); setNote(""); try { await fn(); } catch (e) { setError(thaiError(e)); } setBusy(false); };
  const toggle = () => guard(async () => {
    if (!data) return;
    const on = !data.settings.enabled;
    if (on && !window.confirm("เปิดระบบ? โพสต์ที่อนุมัติแล้วและถึงเวลาจะถูกโพสต์ลงเพจจริงโดยอัตโนมัติ")) return;
    await rpc("prep_admin_fb_settings", { p_enabled: on });
    await load();
  });
  const test = () => guard(async () => {
    const r = await callAgent("test");
    setNote(r.ok ? `เชื่อมต่อเพจสำเร็จ: ${String(r.page)}` : String(r.error));
  });
  const tick = () => guard(async () => {
    if (!window.confirm("รันตอนนี้เลย? ระบบจะโพสต์/คอมเมนต์ทุกอย่างที่ถึงเวลาและอนุมัติแล้ว")) return;
    const r = await callAgent("tick");
    setNote(r.ok === false ? String(r.error) : r.enabled === false ? "ระบบปิดอยู่ ไม่ได้โพสต์อะไร" : `โพสต์ ${r.posted} · ตั้งเวลาในแพลนเนอร์ ${r.scheduled ?? 0} · ขึ้นจากแพลนเนอร์ ${r.published ?? 0} · คอมเมนต์ ${r.commented} · ผิดพลาด ${r.failed}`);
    await load();
  });
  const approveAll = () => guard(async () => {
    const ids = (data?.posts ?? []).filter(p => p.status === "draft" && !overdue(p)).map(p => p.id);
    if (!ids.length || !window.confirm(`อนุมัติร่างทั้งหมด ${ids.length} โพสต์? ระบบจะโพสต์ตามเวลาที่ตั้งไว้ (ต้องเปิดระบบด้วย)`)) return;
    await rpc("prep_admin_fb_set_status", { p_ids: ids, p_status: "scheduled" });
    await load();
  });

  const all = data?.posts ?? [];
  const count = (k: string) => all.filter((FILTERS.find(f => f[0] === k) ?? FILTERS[0])[2]).length;
  // เปิดหน้ามา: มีร่างรออนุมัติ → แท็บนั้น, ไม่มี → รอโพสต์
  const cur = filter ?? (count("draft") ? "draft" : count("scheduled") ? "scheduled" : "posted");
  const f = FILTERS.find(x => x[0] === cur) ?? FILTERS[0];
  const posts = all.filter(f[2]).sort((a, b) => (f[3] === "asc" ? 1 : -1) * (timeOf(a) - timeOf(b)) || b.id - a.id);
  const drafts = all.filter(p => p.status === "draft" && !overdue(p)).length;
  return (
    <div className="pp-card">
      <h3>โพสต์เพจ Facebook</h3>
      <details className="pp-muted small"><summary>วิธีทำงานของระบบ</summary><p>ระบบจะโพสต์เฉพาะที่คุณกด "อนุมัติ" และเปิดสวิตช์ด้านล่างเท่านั้น คอมเมนต์เฉลยจะขึ้นตามเวลาที่ตั้งหลังโพสต์ ตรวจทุกอย่างทุก 10 นาที
        ถ้าโพสต์ไหนผิดพลาดจะไม่ลองใหม่เอง (กันโพสต์ซ้ำ) ต้องตรวจที่เพจแล้วกดอนุมัติอีกครั้ง
        โพสต์ที่อนุมัติล่วงหน้า (เวลาห่างเกิน 12 นาที) จะถูกส่งไปตั้งเวลาในแพลนเนอร์ของ Facebook ทันที — ปิดสวิตช์หลักไม่หยุดโพสต์ที่อยู่ในแพลนเนอร์แล้ว ให้กด "ยกเลิก" หรือลบในแพลนเนอร์</p></details>
      {data && (
        <div className="pp-ai-human">
          <p><b>สวิตช์หลัก: {data.settings.enabled ? "เปิดอยู่ 🟢" : "ปิดอยู่ ⚪ (ไม่โพสต์อะไร)"}</b>
            <span className="pp-muted small"> · โพสต์ใน 24 ชม. ล่าสุด {data.posted_24h}/{data.settings.daily_limit}</span></p>
          <div className="pp-ai-act">
            <button className={`pp-btn ${data.settings.enabled ? "pp-btn-ghost" : "pp-btn-primary"}`} disabled={busy} onClick={toggle}>{data.settings.enabled ? "ปิดระบบ" : "เปิดระบบ"}</button>
            <button className="pp-btn pp-btn-ghost" disabled={busy} onClick={test}>ทดสอบเชื่อมต่อเพจ</button>
            <button className="pp-btn pp-btn-ghost" disabled={busy || !data.settings.enabled} onClick={tick}>รันตอนนี้</button>
          </div>
        </div>
      )}
      {note && <div className="pp-ai-an">{note}</div>}
      {error && <div className="pp-error">{error}</div>}
      <div className="pp-seg" role="group" aria-label="กรอง">
        {FILTERS.map(([k, l]) => { const n = count(k); return <button key={k} className={cur === k ? "on" : ""} onClick={() => { setFilter(k); setShown(PAGE); }}>{l}{k !== "all" && n > 0 ? ` (${n})` : ""}</button>; })}
      </div>
      <div className="pp-ai-act">
        <button className="pp-btn pp-btn-primary" onClick={() => setAdding(true)} disabled={adding}>+ เพิ่มโพสต์</button>
        {drafts > 0 && <button className="pp-btn pp-btn-ghost" disabled={busy} onClick={approveAll}>อนุมัติร่างที่ยังไม่เลยเวลา ({drafts})</button>}
      </div>
      {adding && <div className="pp-ai-card"><Editor init={blank} onSaved={() => { setAdding(false); load(); }} onCancel={() => setAdding(false)} /></div>}
      {data && posts.length === 0 && <p className="pp-muted">ยังไม่มีโพสต์ในหมวดนี้</p>}
      {posts.slice(0, shown).map(p => <Row key={p.id} p={p} onChanged={load} setError={setError} />)}
      {posts.length > shown && <button className="pp-btn pp-btn-ghost" onClick={() => setShown(shown + PAGE)}>ดูเพิ่ม ({posts.length - shown})</button>}
    </div>
  );
}
