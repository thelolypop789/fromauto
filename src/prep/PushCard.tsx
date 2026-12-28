import { useState } from "react";
import { IconBell, IconX } from "./icons";
import InstallSheet from "./InstallSheet";
import { isStandalone } from "./pwa";
import { usePush } from "./push";

const KEY = "pp-push-dismissed";

// เปิด/ปิดแจ้งเตือนบนเครื่องนี้. where: "account" แสดงเสมอ · "home" เฉพาะแอปที่ติดตั้งแล้วและยังไม่เปิด ปิดการ์ดได้ · "order" หลังส่งสลิป
export default function PushCard({ where }: { where: "account" | "home" | "order" }) {
  const { state, busy, err, on, off } = usePush();
  const [sheet, setSheet] = useState(false);
  const [hidden, setHidden] = useState(() => { try { return where === "home" && localStorage.getItem(KEY) === "1"; } catch { return false; } });
  if (!state || hidden) return null;
  if (where === "home" && (state !== "off" || !isStandalone())) return null;
  if (where === "order" && state !== "off" && state !== "ios") return null;
  const dismiss = () => { setHidden(true); try { localStorage.setItem(KEY, "1"); } catch { /* private mode */ } };
  const text = {
    on: "เครื่องนี้เปิดอยู่ จะแจ้งผลสลิป โปร และข่าวสำคัญ",
    off: where === "order" ? "ผลออกเมื่อไร เด้งบอกบนหน้าจอทันที" : "ผลตรวจสลิป โปร และข่าวสำคัญ ปิดได้ทุกเมื่อ",
    denied: "เครื่องนี้ปิดกั้นแจ้งเตือนไว้ เปิดได้ที่ตั้งค่าของเครื่องหรือเบราว์เซอร์ แล้วเปิดแอปใหม่",
    ios: "iPhone ต้องเพิ่มแอปลงหน้าจอโฮมก่อน แล้วเปิดจากไอคอนนั้น (iOS 16.4 ขึ้นไป)",
    inapp: "เปิดลิงก์นี้ใน Chrome หรือ Safari ก่อน ถึงจะเปิดแจ้งเตือนได้",
  }[state];
  return (
    <div className="pp-install pp-push">
      <span className="pp-push-ic"><IconBell size={22} /></span>
      <div className="pp-install-t">
        <b>{state === "on" ? "แจ้งเตือนเปิดอยู่" : where === "order" ? "ให้แจ้งเตือนเมื่อตรวจสลิปเสร็จไหม" : "แจ้งเตือนบนหน้าจอโทรศัพท์"}</b>
        {text}
        {err && <span className="pp-push-err" role="alert">{err}</span>}
      </div>
      {state === "off" && <button className="pp-btn pp-btn-primary" disabled={busy} onClick={on}>{busy ? "กำลังเปิด..." : "เปิด"}</button>}
      {state === "on" && <button className="pp-btn pp-btn-ghost" disabled={busy} onClick={off}>{busy ? "กำลังปิด..." : "ปิด"}</button>}
      {state === "ios" && <button className="pp-btn pp-btn-primary" onClick={() => setSheet(true)}>ดูวิธี</button>}
      {where === "home" && <button className="pp-x" onClick={dismiss} aria-label="ปิด"><IconX /></button>}
      {sheet && <InstallSheet onClose={() => setSheet(false)} />}
    </div>
  );
}
