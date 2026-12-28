import type { PackageKey, Term } from "./api";

// จำแพ็กที่เลือกไว้ในหน้าซื้อ: ลูกค้าสลับไปแอปธนาคารแล้วกลับมา มือถืออาจโหลดหน้าเว็บใหม่ ตัวเลือกเดิมหาย
// แล้วสลิปถูกส่งเป็นแพ็กตัวแรก (ออเดอร์ #466: จ่ายส่วนต่างตลอดชีพ 160 แต่ส่งเป็นรายปี 219)
export type BuyChoice = { pkg: PackageKey; term: Term; seats?: number };
const KEY = "pp-buy-choice", KEEP_MS = 3 * 3600_000;

export function saveChoice(c: BuyChoice) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...c, search: window.location.search, at: Date.now() })); } catch { /* private mode */ }
}
export function clearChoice() { try { localStorage.removeItem(KEY); } catch { /* private mode */ } }

// ลิงก์ที่ระบุแพ็ก (fromLink) ชนะ เว้นแต่เป็นลิงก์เดิมที่ผู้ซื้อเปลี่ยนตัวเลือกไปแล้ว
export function restoreChoice(fromLink: BuyChoice | null): BuyChoice | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as (BuyChoice & { search: string; at: number }) | null;
    if (s && Date.now() - s.at < KEEP_MS && (!fromLink || s.search === window.location.search)) return { pkg: s.pkg, term: s.term, seats: s.seats };
  } catch { /* private mode or bad data */ }
  return fromLink;
}
