// Shop details shown on the upgrade page. Fill these in before launch.
export const SHOP = {
  bankText: "Thai QR / พร้อมเพย์ จ่ายได้ทุกแอปธนาคาร · ชื่อบัญชี นาย พงศกร ดรโคตร์กอก",
  qrImage: "/prep-pay-qr.png", // fallback Thai QR without an amount (ถุงเงิน กรุงไทย)
  // Fixed-amount QRs (amount locked in the code) by price in baht; shown for the chosen package.
  qrByAmount: Object.fromEntries([30, 39, 49, 50, 59, 69, 78, 80, 89, 99, 110, 119, 129, 130, 150, 158, 159, 160, 169, 170, 179, 200, 206, 209, 210, 219, 240, 250, 270, 280, 286, 300, 310, 320, 330, 345, 350, 369, 379, 450, 590, 606, 625, 765, 1325].map(a => [a, `/prep-pay-qr-${a}.png`])) as Record<number, string>, // make more with scripts/prep/make_qr.py
  contactText: "LINE @701pvghq",
  contactUrl: "https://lin.ee/ROuWTfN",
  roundText: "ใช้ได้ 3 เดือน นับจากวันกรอกคีย์", // what a "รายรอบ" purchase covers (keys: แอดมิน → คีย์ → รายรอบ 3 เดือน)
};

// Package names and descriptions. Prices shown here are only a fallback: the real prices live in the database
// (prep.prices, editable in แอดมิน → คำสั่งซื้อ; only active ones are for sale) and the buyer's own price comes from prep_quotes.
// แพ็กภาค ก ปิดการขาย (8 พ.ย. 69) · ซื้อขาดขายถึง 15 พ.ย. 69 · รายปีเริ่ม 16 พ.ย. 69 (migration 20261108140000_prep_yearly_pricing.sql)
export const PACKAGES: { key: "B" | "ALL"; name: string; desc: string; round: string; year: string; lifetime: string; best?: boolean }[] = [
  { key: "B", name: "แพ็กภาค ข + วิชาเอก", desc: "วิชาการศึกษา กฎหมายการศึกษา และวิชาเอกทุกวิชา", round: "99 บาท", year: "169 บาท", lifetime: "129 บาท" },
  { key: "ALL", name: "แพ็กครบทุกภาค", desc: "ภาค ก + ภาค ข + วิชาเอก คุ้มที่สุด", round: "129 บาท", year: "219 บาท", lifetime: "379 บาท", best: true },
];

// กลุ่มเตรียมสอบ by SOBPREP: ใส่ลิงก์เมื่อสร้างกลุ่มแล้ว (ว่าง = ไม่แสดงปุ่มนั้น) แล้ว push ขึ้น main ให้ Vercel build ใหม่
export const COMMUNITY = {
  facebook: "",   // https://www.facebook.com/groups/...
  openchat: "",   // https://line.me/ti/g2/...
};

// แพ็กตลอดชีพ (term = 'lifetime') เปิดขายเฉพาะช่วงโปร: รอบแรกถึง 15 พ.ย. 69 · รอบปีใหม่ 28 ธ.ค. 69 – 4 ม.ค. 70 เฉพาะแพ็กครบทุกภาค 379 บาท
// ฐานข้อมูลเปิด/ปิดราคาและกันคำสั่งซื้อนอกช่วงด้วยเวลาเดียวกัน (migration 20261228110000_prep_lifetime_newyear_dates.sql)
export const LIFETIME_FROM = "2026-12-28T00:00:00+07:00";
export const LIFETIME_UNTIL = "2027-01-05T00:00:00+07:00";
export const lifetimeOpen = () => Date.now() >= new Date(LIFETIME_FROM).getTime() && Date.now() < new Date(LIFETIME_UNTIL).getTime();
export const LIFETIME_LAST_DAY = "4 ม.ค. 70";
// แบบที่ขายต่อแพ็ก ใช้เมื่อยังไม่มีราคาจากเซิร์ฟเวอร์
export const saleTerms = (pkg: string): ("year" | "round" | "lifetime")[] => pkg === "ALL" && lifetimeOpen() ? ["year", "round", "lifetime"] : ["year", "round"];
