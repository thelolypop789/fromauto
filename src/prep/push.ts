import { useCallback, useEffect, useState } from "react";
import { rpc } from "./api";
import { isInApp, isIos, isStandalone } from "./pwa";

// แจ้งเตือนขึ้นหน้าจอโทรศัพท์ (Web Push). ขออนุญาตเฉพาะตอนผู้ใช้กดปุ่มเอง: ถ้ากดไม่อนุญาตไปแล้ว ต้องไปแก้ในตั้งค่าเครื่อง
// "on" เปิดอยู่ · "off" เปิดได้ · "denied" เคยกดไม่อนุญาต · "ios" ต้องเพิ่มลงหน้าจอโฮมก่อน · "inapp" เปิดในแอป LINE/Facebook · null เครื่องไม่รองรับ
export type PushState = "on" | "off" | "denied" | "ios" | "inapp" | null;

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const registration = () => Promise.race([
  navigator.serviceWorker.ready,
  new Promise<never>((_, no) => window.setTimeout(() => no(new Error("push_failed")), 10_000)),
]);

async function current(): Promise<PushSubscription | null> {
  if (!supported()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/prep");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

async function save(s: PushSubscription) {
  const j = s.toJSON();
  await rpc("prep_push_save", { p_endpoint: s.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth, p_ua: navigator.userAgent });
}

export async function pushState(): Promise<PushState> {
  if (isInApp()) return "inapp";
  if (!supported()) return isIos() && !isStandalone() ? "ios" : null;
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && await current() ? "on" : "off";
}

async function turnOn(): Promise<PushState> {
  // Safari ต้องขออนุญาตทันทีในจังหวะที่กดปุ่ม ก่อน await อื่น
  const p = await Notification.requestPermission();
  if (p !== "granted") return p === "denied" ? "denied" : "off";
  const [reg, key] = await Promise.all([registration(), rpc<string | null>("prep_push_key")]);
  if (!key) throw new Error("push_failed");
  const opts = { userVisibleOnly: true, applicationServerKey: key };
  let s: PushSubscription;
  try { s = await reg.pushManager.subscribe(opts); }
  catch (e) {
    const old = await reg.pushManager.getSubscription();   // สมัครไว้ด้วยกุญแจเก่า
    if (!old) throw e;
    await old.unsubscribe();
    s = await reg.pushManager.subscribe(opts);
  }
  await save(s);
  return "on";
}

async function turnOff(): Promise<PushState> {
  const s = await current();
  if (s) { await rpc("prep_push_remove", { p_endpoint: s.endpoint }); await s.unsubscribe(); }
  return "off";
}

// เข้าแอปแต่ละครั้ง: ผูกเครื่องนี้กับบัญชีที่ล็อกอินอยู่ (เบราว์เซอร์อาจเปลี่ยน endpoint เอง)
export async function syncPush() {
  try { if (supported() && Notification.permission === "granted") { const s = await current(); if (s) await save(s); } } catch { /* ลองใหม่ครั้งหน้า */ }
}
// ก่อนออกจากระบบ: เครื่องนี้ต้องไม่ได้รับแจ้งเตือนของบัญชีเดิม (ล็อกอินใหม่แล้ว syncPush ผูกให้เอง)
export async function detachPush() {
  try { const s = await current(); if (s) await rpc("prep_push_remove", { p_endpoint: s.endpoint }); } catch { /* ออกจากระบบต่อได้ */ }
}

export function usePush() {
  const [state, setState] = useState<PushState>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { let alive = true; pushState().then(s => { if (alive) setState(s); }).catch(() => { /* ซ่อนการ์ด */ }); return () => { alive = false; }; }, []);
  const run = useCallback(async (f: () => Promise<PushState>) => {
    setBusy(true); setErr("");
    try { setState(await f()); } catch { setErr("ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง"); }
    setBusy(false);
  }, []);
  return { state, busy, err, on: () => run(turnOn), off: () => run(turnOff) };
}
