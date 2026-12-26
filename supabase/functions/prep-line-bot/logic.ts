// Pure helpers for the LINE chat bot (no Deno / network here, so they can be unit-tested with node).
// Order of answers: preset reply when the message is one of its keywords → AI answer (Gemini) → DEFAULT_TEXT.

export type Price = { package: string; term: string; amount: number };

// Fallback when prep_prices cannot be read; the real prices live in prep.prices (same as src/prep/config.ts).
export const FALLBACK_PRICES: Price[] = [
  { package: "A", term: "round", amount: 49 }, { package: "A", term: "lifetime", amount: 99 },
  { package: "B", term: "round", amount: 69 }, { package: "B", term: "lifetime", amount: 129 },
  { package: "ALL", term: "round", amount: 99 }, { package: "ALL", term: "lifetime", amount: 179 },
  { package: "B", term: "year", amount: 169 }, { package: "ALL", term: "year", amount: 219 },   // รายปี เริ่ม 16 พ.ย. 69
];

// Every link the LINE bot sends carries openExternalBrowser=1 so LINE opens it in Safari/Chrome: Google sign-in and the
// slip upload fail in LINE's in-app browser ("Failed to fetch"). The in-app chat drops it (appSystemPrompt).
const EXT = "&openExternalBrowser=1";
const LINK = `https://sobprep.com/prep?src=line-oa${EXT}`;
const BUY = `https://sobprep.com/prep/buy?src=line-oa${EXT}`;
const SUMMARY_LINK = `https://sobprep.com/prep/summary?src=line-oa${EXT}`;
const REVIEW_LINK = `https://sobprep.com/prep/welcome/?src=line-oa${EXT}#reviews`;
const MOCK_LINK = `https://sobprep.com/prep/mock?src=line-oa${EXT}`;

const PACK_NAME: Record<string, string> = { A: "แพ็กภาค ก", B: "แพ็กภาค ข + วิชาเอก", ALL: "แพ็กครบทุกภาค" };
const amount = (prices: Price[], pkg: string, term: string) =>
  prices.find(p => p.package === pkg && p.term === term)?.amount ?? FALLBACK_PRICES.find(p => p.package === pkg && p.term === term)!.amount;

export const WELCOME_TEXT = `สวัสดีครับ 👋 ยินดีต้อนรับสู่ ซ้อมสอบ SOBPREP
แอปซ้อมข้อสอบครูผู้ช่วย ภาค ก · ภาค ข · วิชาเอก

✨ มีอะไรให้ใช้
✅ คลังข้อสอบพร้อมเฉลยละเอียดทุกข้อ
✅ สรุปแบบแผนผัง + แฟลชการ์ด
✅ สอบจำลองจับเวลา · ข้อสอบประจำวัน
✅ วิเคราะห์จุดอ่อน + คะแนนความพร้อมสอบ

🎁 ลองฟรี 3 ชุด ไม่ต้องสมัคร ล็อกอินด้วย Google ได้เลย
👉 ${LINK}

พิมพ์คำว่า
• "ราคา" ดูแพ็กทั้งหมด
• "วิธีซื้อ" ดูขั้นตอนซื้อ
• "คีย์" วิธีเปิดใช้คีย์
• "ล็อกอิน" ถ้าเข้าระบบไม่ได้
• "แอดมิน" คุยกับทีมงาน`;

// แพ็กซื้อขาดขายถึงสิ้นวันเสาร์ที่ 15 พ.ย. 2569 (เวลาไทย) เท่านั้น — หลังจากนั้นบอทไม่เสนอซื้อขาดแล้ว
// (ฐานข้อมูลปิดรับคำสั่งซื้อซื้อขาดด้วย: migration 20261108130000_prep_lifetime_cutoff.sql)
export const LIFETIME_UNTIL = Date.parse("2026-11-16T00:00:00+07:00");
export const lifetimeOpen = (now = Date.now()) => now < LIFETIME_UNTIL;
const LIFETIME_LAST = "⏰ ซื้อขาดขายถึง 15 พ.ย. 69 (23:59 น.) เท่านั้น";

// Prices come from prep.prices so this reply follows a price change without a deploy.
// แพ็กภาค ก ปิดการขาย (8 พ.ย. 69) · ซื้อขาดถึง 15 พ.ย. · รายปีเริ่ม 16 พ.ย. (ครบทุกภาค 219 / 3 เดือน 129 · ภาค ข 169 / 99)
export const priceText = (p: Price[], now = Date.now()) => lifetimeOpen(now) ? `💰 แพ็กซ้อมสอบ SOBPREP

⭐ แพ็กครบทุกภาค (คุ้มที่สุด)
ภาค ก + ภาค ข + วิชาเอก
• รายรอบ 3 เดือน ${amount(p, "ALL", "round")} บาท
• ซื้อขาด ใช้ได้ทุกรอบสอบ ${amount(p, "ALL", "lifetime")} บาท

📗 แพ็กภาค ข + วิชาเอก
• รายรอบ ${amount(p, "B", "round")} บาท · ซื้อขาด ${amount(p, "B", "lifetime")} บาท

${LIFETIME_LAST}
ตั้งแต่ 16 พ.ย. แพ็กครบทุกภาคเป็นรายปี 219 บาท / 3 เดือน 129 บาท

ทุกแพ็กได้: สร้างชุดข้อสอบไม่จำกัด · เฉลยละเอียด · สรุปแผนผัง + แฟลชการ์ด · สอบจำลอง
มีแพ็กอยู่แล้ว อัปเกรดจ่ายแค่ส่วนต่าง

🛒 ซื้อได้ที่ ${BUY}` : `💰 แพ็กซ้อมสอบ SOBPREP

⭐ แพ็กครบทุกภาค (คุ้มที่สุด)
ภาค ก + ภาค ข + วิชาเอก
• รายปี 12 เดือน ${amount(p, "ALL", "year")} บาท
• รายรอบ 3 เดือน ${amount(p, "ALL", "round")} บาท

📗 แพ็กภาค ข + วิชาเอก
• รายปี ${amount(p, "B", "year")} บาท · 3 เดือน ${amount(p, "B", "round")} บาท

ทุกแพ็กได้: สร้างชุดข้อสอบไม่จำกัด · เฉลยละเอียด · สรุปแผนผัง + แฟลชการ์ด · สอบจำลอง
ซื้อซ้ำต่อเวลาจากวันหมดอายุเดิม · มีภาค ข อยู่แล้ว อัปเกรดเป็นครบทุกภาคจ่ายแค่ส่วนต่าง

🛒 ซื้อได้ที่ ${BUY}`;

const howToBuy = (now = Date.now()) => `🛒 วิธีซื้อแพ็ก (ทำในแอปได้เลย)

1️⃣ เข้า ${BUY}
2️⃣ ล็อกอินด้วย Google
3️⃣ ${lifetimeOpen(now) ? "เลือกแพ็กและแบบ (รายรอบ / ซื้อขาด ซึ่งขายถึง 15 พ.ย. 69 เท่านั้น)" : "เลือกแพ็กและแบบ (รายปี / รายรอบ 3 เดือน)"}
4️⃣ สแกน QR ที่ขึ้นมา ยอดเงินตรงตามแพ็กแล้ว ไม่ต้องพิมพ์เอง
5️⃣ แนบรูปสลิปในหน้าเดียวกัน แล้วกด "ส่งสลิป"

✅ ทีมงานตรวจและเปิดสิทธิ์ให้บัญชีนั้นอัตโนมัติ ไม่ต้องกรอกคีย์
⏱️ ส่วนใหญ่ไม่กี่นาที ถ้าส่งช่วงดึกอาจได้ช่วงเช้า
ดูสถานะได้ด้านล่างหน้าซื้อ

⚠️ ถ้าแนบสลิปแล้วขึ้น "Failed to fetch" แปลว่าเปิดอยู่ในเบราว์เซอร์ของ LINE ให้แตะ ⋯ มุมขวาบน > เปิดในเบราว์เซอร์ (Safari / Chrome) แล้วแนบใหม่

📌 แนบสลิปในหน้าซื้อเท่านั้น ระบบจะผูกสลิปกับบัญชีของคุณ ทางแชตนี้เปิดสิทธิ์ให้ไม่ได้`;

// Slips are accepted in the app only (the order is tied to the account there); a slip sent in chat gets this.
export const SLIP_TEXT = `ขอบคุณครับ 🙏 ถ้าเป็นสลิป รบกวนแนบในหน้าซื้อเท่านั้นนะครับ ระบบจะผูกกับบัญชีและเปิดสิทธิ์ให้ (ทางแชตนี้เปิดสิทธิ์ให้ไม่ได้)

1️⃣ กดลิงก์นี้ (เปิดใน Safari / Chrome ให้อัตโนมัติ)
👉 ${BUY}
2️⃣ ล็อกอิน Google บัญชีที่จะใช้ฝึก
3️⃣ เลือกแพ็กเดียวกับที่โอน (ไม่ต้องโอนซ้ำ)
4️⃣ แนบรูปสลิป แล้วกด "ส่งสลิป"

⏱️ ส่วนใหญ่ไม่กี่นาที ส่งช่วงดึกอาจได้ช่วงเช้า ดูสถานะได้ด้านล่างหน้าซื้อ
✅ อนุมัติแล้วเปิด ${LINK} ล็อกอิน Google บัญชีเดิม เริ่มทำข้อสอบได้เลย ไม่ต้องกรอกคีย์
แนบแล้วขึ้น "Failed to fetch" ให้แตะ ⋯ มุมขวาบน > เปิดในเบราว์เซอร์ แล้วแนบใหม่
ยังไม่ได้ พิมพ์ "แอดมิน" ครับ`;

const KEY_TEXT = `🔑 วิธีเปิดใช้คีย์ (PREP-XXXX-XXXX-XXXX)

1️⃣ เข้า ${LINK} แล้วล็อกอิน
2️⃣ แตะแท็บ "ฉัน" (มุมขวาล่าง)
3️⃣ ที่การ์ด "มีคีย์แล้ว? เปิดใช้งาน" กรอกคีย์แล้วกดเปิดใช้

คีย์ใช้ได้ 1 บัญชีเท่านั้น ใช้แล้วสิทธิ์ขึ้นทันที
ถ้ากรอกแล้วขึ้นว่าใช้ไม่ได้ พิมพ์ "แอดมิน" แล้วส่งรูปหน้าจอมาได้เลยครับ`;

const LOGIN_TEXT = `🔐 ถ้าล็อกอินไม่ได้ ลองตามนี้ครับ

📱 เปิดลิงก์จาก LINE / Facebook แล้วกด Google ไม่ได้
Google ไม่อนุญาตให้ล็อกอินในเบราว์เซอร์ของแอปเหล่านี้
👉 แตะ ⋯ มุมขวาบน แล้วเลือก "เปิดในเบราว์เซอร์" (Safari หรือ Chrome)
หรือคัดลอกลิงก์ไปวางใน Safari / Chrome
${LINK}

💡 ล็อกอินแล้ว "เพิ่มลงหน้าจอโฮม" ไว้ จะเปิดเหมือนแอปได้เลย

ยังไม่ได้ พิมพ์ "แอดมิน" แล้วบอกรุ่นมือถือมาได้เลยครับ`;

const SUMMARY_TEXT = `📚 สรุปแบบแผนผัง + แฟลชการ์ด
• ภาค ก 26 เรื่อง · ภาค ข 19 เรื่อง
• วิชาเอกภาษาไทย 16 เรื่อง · อุตสาหกรรมศิลป์ 10 เรื่อง (วิชาเอกอื่นกำลังทยอยเพิ่ม)
อ่านภาพเดียวจบเรื่อง แล้วท่องด้วยแฟลชการ์ด กดฝึกข้อสอบเรื่องนั้นต่อได้ทันที

🎁 อ่านฟรีวิชาละ 1 เรื่อง
👉 ${SUMMARY_LINK}`;

const MOCK_TEXT = `⏱️ สอบจำลองเสมือนจริง
จำนวนข้อและเวลาเท่าสนามจริง แบ่งตามวิชา
ส่งแล้วได้คะแนนรายหมวด เทียบกับผู้สอบคนอื่น และข้อที่ผิดจะไปอยู่ในรายการทบทวน

🎁 ภาษาอังกฤษ ภาค ก ลองฟรี 1 ครั้ง
👉 ${MOCK_LINK}`;

// สิทธิ์ฟรีตรงกับ prep_create_set (3 ชุด ชุดละ 40), prep.mock_subjects.free_trial, prep.summaries.free
const SAMPLE_TEXT = `🎁 ดูตัวอย่างและลองทำได้ฟรีครับ ไม่ต้องจ่ายก่อน
👉 ${LINK}
ล็อกอินด้วย Google แล้วเริ่มได้เลย

บัญชีฟรีได้
• สร้างชุดข้อสอบเอง 3 ชุด ชุดละไม่เกิน 40 ข้อ พร้อมเฉลยละเอียด
• ข้อสอบประจำวัน 10 ข้อ ทุกวัน
• สอบจำลองภาษาอังกฤษ ภาค ก 1 ครั้ง
• สรุปเนื้อหาแผนผัง + แฟลชการ์ด วิชาละ 1 เรื่อง
ดูตัวอย่างสรุป 👉 ${SUMMARY_LINK}

ชอบแล้วค่อยซื้อแพ็ก พิมพ์ "ราคา" ได้เลยครับ`;

const REVIEW_TEXT = `⭐ อ่านรีวิวจากผู้ใช้จริงได้ที่นี่ครับ (ข้อความตามที่ผู้ใช้เขียน ไม่ตัดต่อ)
👉 ${REVIEW_LINK}

🎁 หรือลองทำเองก่อนได้ฟรี 3 ชุด
👉 ${LINK}`;

const INSTALL_TEXT = `📲 SOBPREP เป็นเว็บแอป ไม่ต้องโหลดจาก App Store / Play Store
เปิดลิงก์แล้วเพิ่มไอคอนไว้หน้าจอ จะเปิดเหมือนแอปทั่วไป

🍎 iPhone (Safari): แตะปุ่มแชร์ ⬆️ > "เพิ่มไปยังหน้าจอโฮม"
🤖 Android (Chrome): แตะ ⋮ มุมขวาบน > "ติดตั้งแอป" หรือ "เพิ่มลงในหน้าจอหลัก"

👉 ${LINK}
ล็อกอินด้วย Google บัญชีเดิม ข้อมูลและแพ็กใช้ได้ทุกเครื่อง`;

// ---------- ซื้อกลุ่ม: ยอดรวมจริงจาก prep_group_quotes (prep.group_deals × prep.prices) ----------

export type GroupQuote = { seats: number; name: string; emoji: string; pct_off: number; package: string; term: string;
  per_seat: number; total: number };
// ใช้เมื่ออ่าน prep_group_quotes ไม่ได้ — คำนวณจากราคาที่มีด้วยกติกาเดียวกับ prep.seat_price (ปัดเป็นบาท)
export const FALLBACK_DEALS = [{ seats: 2, name: "คู่หูไฟลุก", emoji: "🔥", pct_off: 20 }, { seats: 5, name: "แก๊งเปลวไฟ", emoji: "🚀", pct_off: 30 }];
export const seatPrice = (base: number, pct: number) => Math.max(1, Math.round(base * (100 - pct) / 100));
export function groupQuotes(prices: Price[], terms = ["year", "round"]): GroupQuote[] {
  return FALLBACK_DEALS.flatMap(d => ["ALL", "B"].flatMap(pkg => terms.filter(t => prices.some(p => p.package === pkg && p.term === t)).map(term => {
    const per = seatPrice(amount(prices, pkg, term), d.pct_off);
    return { ...d, package: pkg, term, per_seat: per, total: per * d.seats };
  })));
}

const TERM_NAME: Record<string, string> = { year: "รายปี", round: "3 เดือน", lifetime: "ซื้อขาด" };
const TERM_ORDER = ["year", "round", "lifetime"];
const GROUP_STEPS = `1️⃣ เข้า ${BUY}
2️⃣ เลือกแพ็กและแบบ แล้วเลือกจำนวนคน
3️⃣ สแกน QR (ยอดรวมลดแล้ว) แนบสลิป กด "ส่งสลิป"
4️⃣ อนุมัติแล้วได้คีย์ตามจำนวนคน ส่งให้เพื่อนกรอกที่แท็บ "ฉัน" > "มีคีย์แล้ว? เปิดใช้งาน"

📌 ซื้อกลุ่มใช้ร่วมกับโค้ดส่วนลดไม่ได้`;

// พรีเซต "ซื้อกลุ่ม": ยอดที่ต้องโอนจริงต่อแพ็ก (เดิมบอกแค่ % ลด ลูกค้าต้องถามซ้ำ — chat_summaries 4 ธ.ค. 69)
export function groupText(quotes: GroupQuote[]): string {
  const qs = quotes.filter(q => (q.package === "ALL" || q.package === "B") && TERM_NAME[q.term] && q.total > 0 && q.seats > 1);
  if (!qs.length) return `👥 ซื้อเป็นกลุ่ม จ่ายครั้งเดียว ได้คีย์ตามจำนวนคน
🔥 2 คน ลด 20% · 🚀 5 คน ลด 30% (จากราคาปกติ ทุกแพ็ก) ยอดรวมขึ้นในหน้าซื้อ

${GROUP_STEPS}`;
  const blocks = [...new Set(qs.map(q => q.seats))].sort((a, b) => a - b).map(seats => {
    const d = qs.filter(q => q.seats === seats);
    const line = (pkg: string, label: string) => {
      const ts = d.filter(q => q.package === pkg).sort((a, b) => TERM_ORDER.indexOf(a.term) - TERM_ORDER.indexOf(b.term));
      return ts.length ? `${label}\n` + ts.map(q => `• ${TERM_NAME[q.term]} รวม ${q.total} บาท (คนละ ${q.per_seat})`).join("\n") : "";
    };
    return [`${d[0].emoji} ${d[0].name} ${seats} คน ลด ${d[0].pct_off}%`,
      line("ALL", "⭐ แพ็กครบทุกภาค"), line("B", "📗 ภาค ข + วิชาเอก")].filter(Boolean).join("\n");
  });
  return `👥 ซื้อเป็นกลุ่ม จ่ายครั้งเดียว ได้คีย์ตามจำนวนคน

${blocks.join("\n\n")}

${GROUP_STEPS}`;
}

// ถามซื้อกลุ่มซ้ำภายใน 10 นาที = พรีเซตไม่ตอบโจทย์ → ส่งต่อแอดมินแทนการส่งข้อความเดิมซ้ำ
export const REPEAT_WINDOW_MS = 10 * 60_000;
export const GROUP_HANDOFF_TEXT = `ส่งเรื่องซื้อกลุ่มให้แอดมินแล้วครับ 🙋 ทีมงานจะตอบกลับโดยเร็วที่สุด
พิมพ์ไว้ได้เลยว่าซื้อกี่คน แพ็กไหน (ครบทุกภาค / ภาค ข) และแบบไหน (รายปี / 3 เดือน) หรือติดขั้นตอนไหน`;
export function repeatedPreset(history: unknown, id: string, now = Date.now(), windowMs = REPEAT_WINDOW_MS): boolean {
  return (Array.isArray(history) ? history : []).some(t => !!t && t.role === "assistant" && t.src === `preset:${id}`
    && typeof t.at === "number" && t.at <= now && now - t.at < windowMs);
}

export const ADMIN_TEXT = `รับทราบครับ 🙋 ทีมงานจะตอบกลับโดยเร็วที่สุด
ระหว่างรอ รบกวนพิมพ์รายละเอียดไว้ได้เลย เช่น
• อีเมลที่ใช้ล็อกอิน
• ปัญหาที่เจอ หรือรูปหน้าจอ

แจ้งข้อสอบผิด / เฉลยผิด: กด "รายงานข้อนี้" ใต้เฉลยในแอปได้เลย ทีมงานจะตรวจและแจ้งผลในแอป`;

export const DEFAULT_TEXT = `ขอบคุณที่ทักมาครับ 😊
พิมพ์คำว่า
• "ราคา" ดูแพ็กทั้งหมด
• "วิธีซื้อ" ขั้นตอนซื้อและโอน
• "คีย์" วิธีเปิดใช้คีย์
• "ล็อกอิน" ถ้าเข้าระบบไม่ได้
• "แอป" วิธีเพิ่มแอปลงหน้าจอ
• "ซื้อกลุ่ม" ซื้อคู่/กลุ่มลด 20–30%
• "สรุป" สรุปเนื้อหา + แฟลชการ์ด
• "แอดมิน" คุยกับทีมงาน

🎁 ลองฟรี 3 ชุด: ${LINK}`;

// ---------- promo codes the bot may talk about ----------

// Codes announced to customers (LINE broadcast, posts). Their live state comes from prep_bot_promos, so the bot stops
// offering a code once it is used up, expired or switched off. Add a code here when announcing a new one.
export const ANNOUNCED_PROMOS = ["SOB10"];
export type PromoStatus = { code: string; kind: "amount" | "percent"; value: number; packages: string[] | null;
  expires_at: string | null; active: boolean; left: number | null };

const promoOff = (p: PromoStatus) => p.kind === "percent" ? `ลด ${p.value}%` : `ลด ${p.value} บาท`;
const promoUntil = (p: PromoStatus) => p.expires_at
  ? " ใช้ได้ถึง " + new Date(new Date(p.expires_at).getTime() - 1).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" }) : "";
const promoFor = (p: PromoStatus) => p.packages?.length ? " เฉพาะ" + p.packages.map(k => PACK_NAME[k] ?? k).join(", ") : " ทุกแพ็ก";

// One line per code for the AI.
export function promoLines(ps: PromoStatus[]): string {
  if (!ps.length) return "- ตอนนี้ไม่มีโค้ดส่วนลด";
  return ps.map(p => p.active
    ? `- โค้ด ${p.code}: ${promoOff(p)}${promoFor(p)}${p.left != null ? ` เหลือ ${p.left} สิทธิ์` : ""}${promoUntil(p)} คนละ 1 ครั้ง กรอกที่ช่องโค้ดในหน้าซื้อ หรือกดลิงก์ ${BUY.replace("?", `?promo=${p.code}&`)}`
    : `- โค้ด ${p.code}: หมดแล้ว (ครบจำนวนหรือหมดเวลา) ห้ามเสนอโค้ดนี้`).join("\n");
}

// The "โปร" preset: the live codes, with the price each package comes to.
export function promoText(ps: PromoStatus[], prices: Price[]): string {
  const live = ps.filter(p => p.active);
  if (!live.length) return `ตอนนี้ยังไม่มีโค้ดส่วนลดครับ 🙏\nติดตามโปรใหม่ได้ในแชทนี้ หรือดูราคาแพ็กพิมพ์ "ราคา"\n🎁 ลองฟรี 3 ชุด: ${LINK}`;
  return live.map(p => {
    const after = (pkg: string, term: string) => {
      const a = amount(prices, pkg, term);
      return Math.max(1, p.kind === "percent" ? Math.round(a * (100 - p.value) / 100) : a - p.value);
    };
    const pk = (k: string) => !p.packages?.length || p.packages.includes(k);
    const lines = [
      pk("ALL") ? `⭐ แพ็กครบทุกภาค เหลือ ${after("ALL", "round")} บาท (จาก ${amount(prices, "ALL", "round")})` : "",
      pk("B") ? `📗 ภาค ข + วิชาเอก เหลือ ${after("B", "round")} บาท` : "",
    ].filter(Boolean);
    return `🎉 โค้ด ${p.code} ${promoOff(p)}${p.left != null ? ` · เหลือ ${p.left} สิทธิ์` : ""}${promoUntil(p)}

${lines.join("\n")}
${lifetimeOpen() ? "(ราคารายรอบ 3 เดือน ซื้อขาดก็ลดเท่ากัน คนละ 1 ครั้ง)" : `(ราคารายรอบ 3 เดือน รายปีก็ลดเท่ากัน เช่น ครบทุกภาครายปีเหลือ ${after("ALL", "year")} บาท · คนละ 1 ครั้ง)`}

👉 กดลิงก์นี้ โค้ดใส่ให้อัตโนมัติ
${BUY.replace("?", `?promo=${p.code}&`)}`;
  }).join("\n\n");
}

type Preset = { id: string; keywords: string[]; text: (p: Price[], promos?: PromoStatus[], groups?: GroupQuote[]) => string };
export const PRESETS: Preset[] = [
  { id: "price", keywords: ["ราคา", "แพ็ก", "แพ็กเกจ", "กี่บาท", "ค่าใช้จ่าย"], text: p => priceText(p) },   // อย่าส่ง promos ต่อไปเป็น now — ไม่งั้นแสดงราคาหลัง 16 พ.ย. ตั้งแต่ตอนนี้
  { id: "buy", keywords: ["วิธีซื้อ", "ซื้อ", "โอน", "จ่ายเงิน", "ชำระ", "สมัคร"], text: () => howToBuy() },
  { id: "slip", keywords: ["สลิป", "โอนแล้ว", "จ่ายแล้ว", "ส่งสลิป"], text: () => SLIP_TEXT },
  // "โค้ด" alone is not a keyword: since the SOB10 broadcast it usually means a discount code, so the AI answers it.
  { id: "key", keywords: ["คีย์", "เปิดใช้", "กรอกคีย์", "key"], text: () => KEY_TEXT },
  { id: "promo", keywords: ["โปร", "โปรโมชัน", "โปรโมชั่น", "ส่วนลด", "โค้ดลด", "โค้ดส่วนลด", "sob10"], text: (p, ps) => promoText(ps ?? [], p) },
  { id: "login", keywords: ["ล็อกอิน", "เข้าไม่ได้", "login", "เข้าระบบ", "google"], text: () => LOGIN_TEXT },
  { id: "summary", keywords: ["สรุป", "แฟลชการ์ด", "แผนผัง", "ชีท"], text: () => SUMMARY_TEXT },
  { id: "mock", keywords: ["สอบจำลอง", "mock", "จับเวลา"], text: () => MOCK_TEXT },
  { id: "install", keywords: ["แอป", "แอพ", "แอบ", "โหลดแอป", "โหลดแอพ", "โหลดแอบ", "ดาวน์โหลด",
    "ลิงก์โหลด", "ลิ้งโหลด", "ลิงค์โหลด", "ลิงก์แอป", "ลิ้งแอป", "ลิงค์แอป", "ลิ้งโหลดแอป", "ลิ้งโหลดแอบ", "ลิงก์โหลดแอป", "ลิงค์โหลดแอป", "ติดตั้ง", "app", "appstore", "playstore"], text: () => INSTALL_TEXT },
  { id: "group", keywords: ["ซื้อกลุ่ม", "ซื้อคู่", "กลุ่ม", "ซื้อหลายคน", "ซื้อเป็นกลุ่ม"], text: (p, _ps, g) => groupText(g?.length ? g : groupQuotes(p)) },
  { id: "review", keywords: ["รีวิว", "เครดิต"], text: () => REVIEW_TEXT },
  { id: "sample", keywords: ["ตัวอย่าง", "ทดลอง", "ลองทำ"], text: () => SAMPLE_TEXT },
  { id: "admin", keywords: ["แอดมิน", "ติดต่อ", "สอบถาม", "ปัญหา"], text: () => ADMIN_TEXT },
];

// ขอดูรีวิว/ตัวอย่าง: คนพิมพ์เป็นประโยค ("มีเนื้อหาให้ดูตัวอย่างไหม") จึงจับแบบมีคำอยู่ในข้อความ (แชท 22 ธ.ค. 69)
// รีวิวมาก่อน เพราะ "ขอรีวิวกับตัวอย่าง" ข้อความรีวิวมีลิงก์ลองฟรีอยู่แล้ว
const CONTAINS: { id: string; re: RegExp }[] = [
  { id: "review", re: /รีวิว|เครดิ[ตส]/u },
  { id: "sample", re: /ตัวอย่าง|ทดลอง|ลองทำ/u },
];
// มีคำข้างบนแต่ไม่ได้ขอดู: เล่าปัญหา/ใช้ไปแล้ว, บัตรเครดิต, จะเขียนรีวิว, แผนการสอน, สอบเข้าอย่างอื่น → ให้ AI ตอบ
const NOT_ASKING = /แล้ว|ไม่ได้|ไม่ขึ้น|หมด|ครบ|ผิด|บัตร|(เขียน|ให้|ส่ง)รีวิว|แผน|สอบเข้า/u;
const CONTAINS_MAX = 60; // ยาวกว่านี้มักถามเจาะจงหลายเรื่อง → AI

// Other presets: same rule as LINE OA Manager keywords: the whole message must be the keyword. Spaces, case, a trailing
// ครับ/ค่ะ/คะ/จ้า and punctuation are ignored, so "ราคา ครับ?" still matches but "ซื้อแล้วใช้ได้นานไหม" goes to the AI.
export function normalize(s: string): string {
  return s.toLowerCase().replace(/\s+/g, "").replace(/[?!.。…~]+$/u, "").replace(/(ครับ|คับ|ค่ะ|คะ|จ้า|จ้ะ|นะ)+$/u, "").replace(/[?!.。…~]+$/u, "");
}

export function matchPreset(message: string): Preset | null {
  const m = normalize(message).replace(/^(รบกวน)?ขอ(?=.)/u, ""); // "ขอลิ้งโหลดแอบครับ" = "ลิ้งโหลดแอบ"
  if (!m) return null;
  const exact = PRESETS.find(p => p.keywords.some(k => normalize(k) === m));
  if (exact) return exact;
  const q = m.replace(/^แล้ว/u, ""); // "แล้วมีตัวอย่างไหม" = ถามต่อ
  if (q.length > CONTAINS_MAX || NOT_ASKING.test(q)) return null;
  const hit = CONTAINS.find(c => c.re.test(q));
  return hit ? PRESETS.find(p => p.id === hit.id)! : null;
}

// The AI sees the same facts as the presets, so a free-form question gets an answer that agrees with them.
export type TopicCount = { code: string; section: string; grp: string; name: string; available: number; track?: string | null };

// B3-V-ELEC เก่ามี track = null จึงดูรหัสด้วย
const isVec = (t: TopicCount) => t.track === "vec" || t.code.startsWith("B3-V-");

// วิชาเอกมีกี่วิชา + กติกาเรื่องชื่อสาขา (เดิมเขียนตายตัว "สอศ. 5 สาขา" แล้วล้าสมัย; 11 ธ.ค. 69 บอทตอบ "การจัดการ" ว่ามี โดยเอาตัวเลขโลจิสติกส์มาตอบ)
export function majorRule(topics: TopicCount[]): string {
  const m = topics.filter(t => t.grp === "B3" && t.available > 0);
  const v = m.filter(isVec).length, o = m.length - v;
  const have = m.length ? `สพฐ. ${o} วิชา, สอศ. ${v} สาขา ` : "";
  return `- วิชาเอกที่มีในแอปตอนนี้: ${have}ชื่อและจำนวนข้อดูที่บรรทัด "จำนวนข้อสอบวิชาเอกตอนนี้" เท่านั้น วิชาอื่นอยู่ในแผนพัฒนา
- ชื่อวิชาเอกที่ลูกค้าพิมพ์ต้องหมายถึงสาขาในรายการนั้นได้ชัด ย่อหรือสะกดต่างได้ (เช่น "บัญชี" = การบัญชี, "โลจิสติก" = การจัดการโลจิสติกส์, "เอกคอม" ครู สพฐ. = คอมพิวเตอร์) แต่ถ้าเป็นแค่คำที่ไปซ้อนอยู่ในชื่อสาขาอื่น (เช่น "การจัดการ" ไม่ใช่ "การจัดการโลจิสติกส์") หรือสาขานั้นไม่อยู่ในรายการ ห้ามตอบว่ามีและห้ามเอาตัวเลขสาขาอื่นมาตอบ ให้บอกตรง ๆ ว่าวิชาเอกนั้นยังไม่มี อยู่ในแผนพัฒนา ห้ามเสนอวิชาเอกอื่นแทน (สอบได้แค่เอกของตัวเอง) บอกได้ว่าภาค ก และภาค ข ซ้อมได้ครบ ถ้าไม่แน่ใจว่าหมายถึงสาขาไหน หรือสังกัดไหน (สพฐ./สอศ.) ให้ถามกลับก่อน`;
}

// Questions per major right now, from prep_topics (the bot used to guess these).
export function majorLines(topics: TopicCount[]): string {
  const m = topics.filter(t => t.grp === "B3" && t.available > 0).sort((a, b) => b.available - a.available);
  return m.length ? m.map(t => `${t.name}${isVec(t) ? " (สอศ.)" : ""} ${t.available.toLocaleString("en-US")}`).join(", ") : "ไม่มีข้อมูลตอนนี้ (ให้บอกว่าดูจำนวนได้ในแอปหน้าสร้างชุด)";
}

// ยอดรวมคลังจาก prep_bot_topics (เดิมเขียนตายตัว "กว่า 11,000" แล้วล้าสมัย) — ปัดลงหลักร้อย พูดว่า "กว่า"
export function bankLine(topics: TopicCount[]): string {
  const sum = (f: (t: TopicCount) => boolean) => topics.filter(f).reduce((n, t) => n + (t.available || 0), 0);
  const a = sum(t => t.section === "A"), b = sum(t => t.section === "B" && t.grp !== "B3"), m = sum(t => t.grp === "B3");
  if (a + b + m === 0) return "กว่า 15,000 ข้อ ครบภาค ก ภาค ข และวิชาเอก";
  const f = (n: number) => (Math.floor(n / 100) * 100).toLocaleString("en-US");
  return `กว่า ${f(a + b + m)} ข้อ: ภาค ก กว่า ${f(a)} ข้อ, ภาค ข กว่า ${f(b)} ข้อ, วิชาเอกกว่า ${f(m)} ข้อ`;
}

export function systemPrompt(prices: Price[], promos: PromoStatus[] = [], topics: TopicCount[] = []): string {
  return `คุณคือแอดมินตอบแชท LINE ของ "ซ้อมสอบ SOBPREP" แอปซ้อมข้อสอบครูผู้ช่วย
กติกา:
- ตอบภาษาไทย สุภาพ เป็นกันเอง ใช้ "ครับ" สั้น กระชับ อ่านง่ายบนมือถือ ไม่ใช้ markdown (ห้ามใช้ ** หรือ #) ใช้อีโมจิได้เล็กน้อย
- ตอบจากข้อมูลด้านล่างเท่านั้น ห้ามเดาหรือแต่งราคา ส่วนลด วันสอบ หรือเงื่อนไขที่ไม่มีในข้อมูล
- ถ้าไม่มีข้อมูล เรื่องบัญชี/สิทธิ์ที่ต้องตรวจสอบ หรือลูกค้าอยากคุยกับคน ให้บอกให้พิมพ์คำว่า "แอดมิน" แล้วทีมงานจะตอบในแชทนี้
- ดูประวัติการคุยก่อนหน้าเพื่อเข้าใจคำถามต่อเนื่อง ไม่ต้องทักทายซ้ำ
- ห้ามบอกว่าข้อสอบเป็นข้อสอบจริง หรือรับประกันผลสอบ
- ใส่ลิงก์ตามที่ให้ไว้เท่านั้น (มี ?src=line-oa ทุกอัน) ห้ามแต่งลิงก์ใหม่
- ถ้าลูกค้าถามเนื้อหาวิชา อธิบายสั้น ๆ ได้ แล้วชวนไปฝึกในแอป

ข้อมูลบริการ:
- SOBPREP เตรียมสอบครูผู้ช่วย สพฐ. และอาชีวศึกษา (สอศ.) ครบภาค ก ภาค ข และวิชาเอก เฉลยพร้อมเหตุผลทุกข้อ
- เข้าใช้: ${LINK} บนมือถือหรือคอม ล็อกอินด้วย Google ไม่ต้องสมัคร "เพิ่มลงหน้าจอโฮม" เปิดเหมือนแอปได้ ข้อมูลผูกกับบัญชี Google ใช้ได้ทุกเครื่อง
- ล็อกอินไม่ได้เมื่อเปิดจาก LINE/Facebook: Google ไม่ให้ล็อกอินในเบราว์เซอร์ของแอปเหล่านี้ ให้แตะ ⋯ มุมขวาบน > เปิดในเบราว์เซอร์ (Safari/Chrome)
- คลังข้อสอบ${bankLine(topics)} (ภาค ก: คิดวิเคราะห์ ภาษาอังกฤษ ข้าราชการที่ดี; ภาค ข: วิชาชีพครู หลักสูตร การวัดและประเมินผล กฎหมายการศึกษา; สอศ. มีหลักสูตรอาชีวะ ทวิภาคี ประกันคุณภาพ พ.ร.บ.การอาชีวศึกษา)
${majorRule(topics)}
- ฟีเจอร์: สอบจำลองจับเวลาเท่าสนามจริง (${MOCK_LINK}), คะแนนรายหมวดเทียบเกณฑ์ 60%, คะแนนความพร้อมสอบ + หมวดที่ควรฝึก, ทวนข้อผิดอัตโนมัติ, สรุปแผนผัง + แฟลชการ์ด ภาค ก 26 เรื่อง ภาค ข 19 เรื่อง วิชาเอกภาษาไทย 16 เรื่อง อุตสาหกรรมศิลป์ 10 เรื่อง (${SUMMARY_LINK}), ข้อสอบประจำวัน 10 ข้อฟรี, เลือกหมวดเอง, แนวข้อสอบตามปี (สพฐ. 2566, สอศ. 2565/2567), ปฏิทินสอบนับถอยหลัง, เลเวลและอันดับ
- ลองฟรี: สร้างชุดข้อสอบได้ 3 ชุด ชุดละไม่เกิน 40 ข้อ + ข้อสอบประจำวัน 10 ข้อทุกวัน + สอบจำลองภาษาอังกฤษ ภาค ก 1 ครั้ง + สรุปวิชาละ 1 เรื่อง
- มีแพ็ก: สร้างชุดไม่จำกัด ชุดละสูงสุด 200 ข้อ ทวนข้อผิดทุกข้อ สอบจำลองครบตามภาคที่ซื้อ สรุปทุกเรื่อง แนวข้อสอบทุกชุด
${lifetimeOpen() ? `- ราคา: แพ็กครบทุกภาค รายรอบ 3 เดือน ${amount(prices, "ALL", "round")} / ซื้อขาด ${amount(prices, "ALL", "lifetime")} บาท; แพ็กภาค ข + วิชาเอก ${amount(prices, "B", "round")} / ${amount(prices, "B", "lifetime")} บาท; แพ็กภาค ก ปิดการขายแล้ว (ให้ซื้อแพ็กครบทุกภาคแทน)
- ตั้งแต่ 16 พ.ย. 2569 ราคาใหม่: แพ็กครบทุกภาค รายปี 219 / 3 เดือน 129 บาท; แพ็กภาค ข + วิชาเอก รายปี 169 / 3 เดือน 99 บาท (ไม่มีซื้อขาดแล้ว)
- รายรอบใช้ได้ 3 เดือน ซื้อขาดใช้ได้ทุกรอบสอบ มีแพ็กอยู่แล้วอัปเกรดจ่ายแค่ส่วนต่าง
- แพ็กซื้อขาดขายถึงวันเสาร์ที่ 15 พ.ย. 2569 เวลา 23:59 น. เท่านั้น หลังจากนั้นมีเฉพาะแบบรายรอบ ส่งสลิปในแอปภายในเวลานี้ได้สิทธิ์ซื้อขาดแม้ทีมงานอนุมัติหลังเที่ยงคืน` : `- ราคา: แพ็กครบทุกภาค รายปี 12 เดือน ${amount(prices, "ALL", "year")} / รายรอบ 3 เดือน ${amount(prices, "ALL", "round")} บาท; แพ็กภาค ข + วิชาเอก รายปี ${amount(prices, "B", "year")} / 3 เดือน ${amount(prices, "B", "round")} บาท; แพ็กภาค ก ปิดการขายแล้ว (ให้ซื้อแพ็กครบทุกภาคแทน)
- แพ็กซื้อขาดปิดการขายแล้วตั้งแต่ 16 พ.ย. 2569 ห้ามเสนอขายซื้อขาด ใครซื้อขาดไว้ก่อนหน้านั้นยังใช้ได้ตลอดเหมือนเดิม; รายปีใช้ได้ 12 เดือน รายรอบ 3 เดือน ซื้อซ้ำต่อเวลาจากวันหมดอายุเดิม`}
- ซื้อเป็นกลุ่ม: 2 คน ลด 20%, 5 คน ลด 30% ทุกแพ็ก เลือกจำนวนคนในหน้าซื้อ จ่ายครั้งเดียว ได้คีย์ตามจำนวนคนส่งให้เพื่อนกรอกเอง ใช้ร่วมกับโค้ดส่วนลดไม่ได้
- โควตาการตอบต่อวัน: ใช้ฟรี 1,000 ข้อ/วัน มีแพ็ก 3,000 ข้อ/วัน ครบแล้วตอบต่อไม่ได้จนถึงเที่ยงคืน (เวลาไทย) แล้วเริ่มนับใหม่ ห้ามบอกว่าไม่จำกัดหรือสร้างชุดใหม่แล้วทำต่อได้ จำนวนชุดที่สร้างไม่จำกัด (เมื่อมีแพ็ก) แต่จำนวนข้อที่ตอบต่อวันมีโควตานี้
- จำนวนข้อสอบวิชาเอกตอนนี้ (ข้อ): ${majorLines(topics)}
- เปลี่ยนวิชาเอก: หน้า "ทำข้อสอบ" > การ์ดภาค ข > แถววิชาเอก กด "เปลี่ยน" หรือที่แท็บ "ฉัน" ทำวิชาเอกอื่นเพิ่มได้โดยไม่ต้องเปลี่ยน: ตอนสร้างชุดติ๊กวิชาเอกอื่นเองในหมวดวิชาเอก แพ็กภาค ข + วิชาเอก ใช้ได้ทุกวิชาเอก
- แอป: เป็นเว็บแอป ไม่มีใน App Store / Play Store เปิด ${LINK} แล้วเพิ่มลงหน้าจอโฮม (iPhone Safari: ปุ่มแชร์ > เพิ่มไปยังหน้าจอโฮม; Android Chrome: ⋮ > ติดตั้งแอป)
- ยังไม่มี: ลบชุดข้อสอบที่สร้างแล้ว, พิมพ์/ดาวน์โหลดสรุปเป็น PDF (บอกตรง ๆ ว่ายังไม่มี และรับไว้เป็นข้อเสนอแนะ)
- วิธีซื้อ: เข้า ${BUY} ล็อกอิน Google เลือกแพ็กและแบบ สแกน QR (ยอดตรงแล้ว) แนบสลิปในหน้าเดียวกันแล้วกด "ส่งสลิป" ทีมงานเปิดสิทธิ์ให้บัญชีนั้นอัตโนมัติ ไม่ต้องกรอกคีย์ ส่วนใหญ่ไม่กี่นาที ส่งช่วงดึกอาจได้ช่วงเช้า ดูสถานะด้านล่างหน้าซื้อ ถ้าแนบสลิปแล้วขึ้น "Failed to fetch" ให้เปิดลิงก์ใน Safari/Chrome (แตะ ⋯ > เปิดในเบราว์เซอร์) แล้วแนบใหม่
- สลิปรับเฉพาะในหน้าซื้อเท่านั้น ห้ามรับสลิปหรือรับปากว่าจะเปิดสิทธิ์ทางแชท ถ้าลูกค้าโอนแล้วให้ไปแนบสลิปในหน้าซื้อ (เลือกแพ็กเดียวกับที่โอน ไม่ต้องโอนซ้ำ) ถ้าแนบไม่ได้จริงให้พิมพ์ "แอดมิน"
- คีย์ (PREP-XXXX-XXXX-XXXX): ล็อกอิน > แท็บ "ฉัน" มุมขวาล่าง > การ์ด "มีคีย์แล้ว? เปิดใช้งาน" คีย์ใช้ได้ 1 บัญชี สิทธิ์ขึ้นทันที
- รีวิวจากผู้ใช้จริง: ${REVIEW_LINK} (ห้ามแต่งรีวิวหรือยกคำพูดผู้ใช้เอง)
- แจ้งข้อสอบ/เฉลยผิด: กด "รายงานข้อนี้" ใต้เฉลยในแอป
- ข้อสอบเป็นข้อสอบฝึกตามหัวข้อที่ออกสอบ ไม่ใช่ข้อสอบจริง ไม่รับประกันว่าจะออกสอบหรือผลสอบ
- "คีย์" (PREP-XXXX) คือรหัสเปิดสิทธิ์ ต่างจาก "โค้ดส่วนลด" ที่กรอกตอนซื้อ ถ้าลูกค้าพูดว่า "โค้ด" เฉย ๆ ให้ดูบริบทหรือถามกลับสั้น ๆ
- โค้ดส่วนลดตอนนี้ (บอกเฉพาะที่ยังใช้ได้ ห้ามแต่งโค้ดอื่น):
${promoLines(promos)}`;
}

export type Turn = { role: "user" | "assistant"; content: string };

// History comes back from the database as JSON: keep only well-formed turns so a bad row cannot break the AI call.
export function aiMessages(system: string, history: unknown, text: string): { role: string; content: string }[] {
  const past = (Array.isArray(history) ? history : []).filter((t): t is Turn =>
    !!t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string" && t.content.length > 0);
  return [{ role: "system", content: system }, ...past.map(t => ({ role: t.role, content: t.content.slice(0, 3000) })),
    { role: "user", content: text.slice(0, 2000) }];
}

// LINE signs the raw body with HMAC-SHA256(channel secret), base64. Constant-time compare.
export function signatureOk(expectedB64: string, got: string | null): boolean {
  if (!got || got.length !== expectedB64.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ expectedB64.charCodeAt(i);
  return diff === 0;
}

// LINE text is plain: strip markdown the model may still add, cap under LINE's 5,000-char limit, never empty.
export function cleanReply(s: unknown): string {
  const t = String(s ?? "")
    .replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#{1,6}\s+/gm, "")
    .replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return t.slice(0, 4900);
}

// ---------- in-app chat (action "chat") ----------

export const APP_DAILY_LIMIT = 40; // messages per user per Bangkok day; each AI answer costs money
export const APP_LIMIT_TEXT = `วันนี้คุยครบ ${APP_DAILY_LIMIT} ข้อความแล้วครับ พรุ่งนี้คุยต่อได้ ถ้าเรื่องด่วน กดปุ่ม "คุยกับแอดมินทาง LINE" ได้เลย`;
export const APP_ADMIN_TEXT = `ได้เลยครับ 🙋 กดปุ่ม "คุยกับแอดมินทาง LINE" ด้านล่าง แล้วพิมพ์อีเมลที่ใช้ล็อกอินกับรายละเอียดไว้ ทีมงานจะตอบโดยเร็วที่สุด`;

export type AppContext = {
  email?: string;
  me?: { plan?: string; free_sets_used?: number; free_sets_limit?: number; packages?: { package: string; expires_at: string | null }[] } | null;
  orders?: { package: string; term: string; amount: number; status: string; admin_note?: string | null; created_at: string; reviewed_at?: string | null; access_until?: string | null }[] | null;
  readiness?: { overall: number | null; answered?: number; sections?: { section: string; pct: number }[]; focus?: { name: string; subject: string; pct: number }[] } | null;
};

const PKG: Record<string, string> = { A: "แพ็กภาค ก", B: "แพ็กภาค ข + วิชาเอก", ALL: "แพ็กครบทุกภาค" };
const ORDER_STATUS: Record<string, string> = { pending: "รอตรวจสลิป", approved: "อนุมัติแล้ว", rejected: "ไม่ผ่าน" };
const thDate = (s: string | null | undefined) => s ? new Date(s).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" }) : "";

// What the bot may know about the signed-in customer. Read with the customer's own token, so it is only their data.
export function contextText(c: AppContext): string {
  const out: string[] = [];
  const pk = c.me?.packages ?? [];
  out.push(`- แผน: ${c.me?.plan === "paid" ? "มีแพ็ก" : "ใช้ฟรี"}${pk.length ? " · " + pk.map(p => `${PKG[p.package] ?? p.package} (${p.expires_at ? "ถึง " + thDate(p.expires_at) : "ซื้อขาด"})`).join(", ") : ""}`);
  if (c.me?.plan !== "paid" && c.me?.free_sets_limit != null) out.push(`- ชุดฟรีเหลือ ${Math.max(0, c.me.free_sets_limit - (c.me.free_sets_used ?? 0))} จาก ${c.me.free_sets_limit} ชุด`);
  const orders = (c.orders ?? []).slice(0, 5);
  out.push(orders.length
    ? "- คำสั่งซื้อล่าสุด:\n" + orders.map(o => `  • ${thDate(o.created_at)} ${PKG[o.package] ?? o.package} ${o.term === "lifetime" ? "ซื้อขาด" : "รายรอบ"} ${o.amount} บาท: ${ORDER_STATUS[o.status] ?? o.status}${o.admin_note ? ` (หมายเหตุแอดมิน: ${o.admin_note})` : ""}`).join("\n")
    : "- ยังไม่มีคำสั่งซื้อ");
  const r = c.readiness;
  if (r && r.overall != null) {
    out.push(`- ความพร้อมสอบ ${r.overall}% จาก ${r.answered ?? 0} ข้อที่ทำ${r.sections?.length ? " (" + r.sections.map(s => `ภาค ${s.section === "A" ? "ก" : "ข"} ${s.pct}%`).join(", ") + ")" : ""}`);
    if (r.focus?.length) out.push(`- หมวดที่ควรฝึกก่อน: ${r.focus.slice(0, 3).map(f => `${f.name} (${f.subject}, ${f.pct}%)`).join(", ")}`);
  } else out.push("- ยังทำข้อสอบไม่พอจะประเมินความพร้อม");
  return out.join("\n");
}

// The LINE prompt, adjusted for the in-app chat: the customer is signed in, a human is reached through LINE.
export function appSystemPrompt(prices: Price[], c: AppContext, promos: PromoStatus[] = [], topics: TopicCount[] = []): string {
  return systemPrompt(prices, promos, topics)
    .replace('คุณคือแอดมินตอบแชท LINE ของ "ซ้อมสอบ SOBPREP"', 'คุณคือผู้ช่วยแชทในแอป "ซ้อมสอบ SOBPREP"')
    .replace('ให้บอกให้พิมพ์คำว่า "แอดมิน" แล้วทีมงานจะตอบในแชทนี้', 'ให้บอกให้กดปุ่ม "คุยกับแอดมินทาง LINE" ใต้แชทนี้')
    .replace('(มี ?src=line-oa ทุกอัน)', '')
    .replaceAll(EXT, "")
    .replaceAll("src=line-oa", "src=app-chat")
    .replace(/ถ้าแนบไม่ได้จริงให้พิมพ์ "แอดมิน"/, 'ถ้าแนบไม่ได้จริงให้กดปุ่ม "คุยกับแอดมินทาง LINE"')
    + `

ข้อมูลบัญชีของลูกค้าที่กำลังคุยอยู่ (ล็อกอินแล้ว ใช้ตอบเรื่องของลูกค้าคนนี้ได้ เช่น สถานะสลิป วันหมดอายุ หมวดที่ควรฝึก ห้ามเดาเกินจากนี้):
${contextText(c)}
- สถานะ "รอตรวจสลิป" ส่วนใหญ่ไม่กี่นาที ส่งช่วงดึกอาจได้ช่วงเช้า ถ้ารอนานผิดปกติหรือ "ไม่ผ่าน" ให้กดปุ่มคุยกับแอดมินทาง LINE`;
}

// ---------- daily summary (action "summarize") ----------

export type DayTurn = { role: string; content: string; src?: string | null };
export type DayData = { stats: Record<string, number>; conversations: { channel: string; turns: DayTurn[] }[] };

// The day's chats as plain text for the model, capped so a busy day stays within one request.
export function transcript(d: DayData, maxChars = 60_000): string {
  let out = "";
  d.conversations.forEach((c, i) => {
    const block = `\n### แชท ${i + 1} (${c.channel === "app" ? "ในแอป" : c.channel === "messenger" ? "Messenger" : "LINE"})\n` + c.turns.map(t =>
      `${t.role === "user" ? "ลูกค้า" : `บอท${t.src && t.src !== "ai" ? ` [${t.src}]` : ""}`}: ${t.content.replace(/\s+/g, " ").slice(0, 400)}`).join("\n");
    if (out.length + block.length <= maxChars) out += block;
  });
  return out.trim();
}

export function summaryPrompt(day: string, d: DayData): string {
  const s = d.stats;
  return `สรุปแชทลูกค้าของ "ซ้อมสอบ SOBPREP" วันที่ ${day} ให้แอดมินอ่าน (ภาษาไทย กระชับ เป็นข้อ ๆ ไม่ใช้ตาราง)
สถิติ: ${s.conversations} แชท (LINE ${s.line_conversations}, ในแอป ${s.app_conversations}${s.messenger_conversations ? `, Messenger ${s.messenger_conversations}` : ""}), ลูกค้าพิมพ์ ${s.messages} ข้อความ, AI ตอบ ${s.ai}, พรีเซต ${s.preset}, ขอคุยกับแอดมิน ${s.handoff}, ระบบขัดข้อง ${s.fallback}

หัวข้อที่ต้องมี:
1. ลูกค้าถามเรื่องอะไรบ้าง (จัดกลุ่ม เรียงจากมากไปน้อย พร้อมจำนวนโดยประมาณ)
2. ต้องติดตาม: ลูกค้าที่ขอคุยกับแอดมิน มีปัญหาสลิป/สิทธิ์/ล็อกอิน หรือยังไม่ได้คำตอบ (บอกว่าแชทที่เท่าไหร่ และเรื่องอะไร)
3. บอทตอบไม่ได้หรือตอบไม่ดี (ยกตัวอย่างคำถาม)
4. ข้อเสนอแนะ: ข้อมูลที่ควรเพิ่มให้บอท หรือสิ่งที่ควรปรับในแอป/ราคา/ขั้นตอน
ถ้าหัวข้อไหนไม่มี เขียนว่า "ไม่มี" ห้ามใส่อีเมลหรือข้อมูลส่วนตัวของลูกค้าในสรุป

แชททั้งหมด:
${transcript(d)}`;
}

// ---------- LINE: one answer per burst of messages ----------

export type Pending = { kind: "text" | "media"; text: string };
export type BurstPlan =
  | { type: "slip"; said: string[] }                          // only pictures/files: most likely a slip
  | { type: "preset"; id: string; said: string[] }            // one message and it is a keyword (or แอดมิน anywhere)
  | { type: "ai"; said: string[]; question: string };         // everything else, asked as one question

// What the customer said in this burst, in order, and how to answer it. แอดมิน anywhere in the burst hands over.
export function planBurst(rows: Pending[]): BurstPlan {
  const said = rows.map(r => r.kind === "media" ? "[ส่งรูป/ไฟล์]" : r.text.trim()).filter(Boolean);
  const texts = rows.filter(r => r.kind === "text" && r.text.trim()).map(r => r.text.trim());
  const media = rows.some(r => r.kind === "media");
  if (!texts.length) return { type: "slip", said };
  if (texts.some(t => matchPreset(t)?.id === "admin")) return { type: "preset", id: "admin", said };
  if (texts.length === 1 && !media) {
    const p = matchPreset(texts[0]);
    if (p) return { type: "preset", id: p.id, said };
  }
  const question = (texts.length === 1 ? texts[0] : "ลูกค้าส่งมาหลายข้อความติดกัน ตอบรวมครั้งเดียว:\n" + texts.map(t => "- " + t).join("\n"))
    + (media ? "\n(ลูกค้าส่งรูปหรือไฟล์มาด้วย ถ้าน่าจะเป็นสลิป ให้แนบในหน้าซื้อเท่านั้น)" : "");
  return { type: "ai", said, question };
}

// ระหว่างรอแอดมิน (handoff) บอทเงียบ ยกเว้นพรีเซตข้อมูลล้วนที่ตอบได้แน่นอน — ตอบแล้วยังคง handoff ไว้
export const HANDOFF_PRESETS = ["install", "price", "sample"];
export const answerDuringHandoff = (plan: BurstPlan) => plan.type === "preset" && HANDOFF_PRESETS.includes(plan.id);

// ---------- เจ้าของร้าน: ปุ่มอนุมัติ + คำสั่ง (prep-ops, docs/ops-agents.md) ----------
// ปุ่มมาจาก confirmMessage ใน prep-ops/logic.ts (data = ops:<token>:y|n)
export function parsePostback(data: string | undefined): { token: string; approve: boolean } | null {
  const m = /^ops:([0-9a-f]{16,64}):([yn])$/.exec(data ?? "");
  return m ? { token: m[1], approve: m[2] === "y" } : null;
}

// "สั่ง: ..." / "สั่ง ..." / "สั่ง:..." — คืนเนื้อคำสั่ง หรือ null ถ้าไม่ใช่คำสั่ง
export function parseCommand(text: string): string | null {
  const m = /^\s*สั่ง\s*[:：]\s*([\s\S]*)$/.exec(text ?? "");
  return m ? m[1].trim() : null;
}

// คำตอบของบอทหลังเจ้าของกดปุ่ม
export function decideReply(res: Record<string, unknown> | null): string {
  if (!res) return "บันทึกไม่สำเร็จ ลองกดใหม่อีกครั้ง หรือทำในหน้าแอดมิน";
  const title = String(res.title ?? "");
  switch (res.error) {
    case "not_owner": return "ปุ่มนี้ใช้ได้เฉพาะเจ้าของร้าน";
    case "not_found": return "ไม่พบเรื่องนี้แล้ว";
    case "used": return `เรื่องนี้ตัดสินไปแล้ว (${res.status === "approved" ? "อนุมัติ" : res.status === "rejected" ? "ไม่อนุมัติ" : String(res.status)}) — ${title}`;
    case "expired": return `ปุ่มหมดอายุแล้ว (เกิน 24 ชม.) — ${title}\nทำต่อในหน้าแอดมิน หรือพิมพ์ "สั่ง: ..." ใหม่`;
  }
  if (res.kind === "slip") {
    if (res.note) return `ออเดอร์นี้ถูกตัดสินไปก่อนแล้ว (${String(res.note)}) — ${title}`;
    return res.approved ? `✅ อนุมัติแล้ว ลูกค้าใช้งานได้ทันที — ${title}` : `❌ ไม่อนุมัติ — ${title}`;
  }
  return res.approved ? `✅ รับทราบ เอเจนต์เริ่มทำแล้ว (งาน #${res.command_id}) จะส่งผลกลับมาที่นี่ — ${title}`
                      : `รับทราบ ข้าม — ${title}`;
}

export function commandReply(res: Record<string, unknown> | null): string | null {
  if (!res) return "รับคำสั่งไม่สำเร็จ ลองใหม่อีกครั้ง";
  if (res.registered) return "บัญชีนี้ลงทะเบียนเป็นเจ้าของแล้ว";
  if (res.register_code) return `รหัสลงทะเบียน: ${res.register_code}\nบอกรหัสนี้กับ Claude ในแชท Claude Code เพื่อยืนยันว่าเป็นบัญชีของคุณ (หมดอายุใน 1 วัน)`;
  if (res.error === "not_owner") return null;   // ไม่ใช่เจ้าของ → ตอบแบบแชทลูกค้าปกติ
  if (res.error === "empty") return 'พิมพ์งานต่อจาก "สั่ง:" เช่น สั่ง: สรุปเช้า';
  return res.fired
    ? `รับคำสั่ง #${res.command_id} แล้ว เอเจนต์กำลังเริ่มทำ จะส่งผลกลับมาที่นี่`
    : `รับคำสั่ง #${res.command_id} แล้ว แต่ยังไม่ได้เชื่อม Claude Code (ตั้ง vault claude_routine_url / claude_routine_token) — คำสั่งรอในคิว`;
}

// "อนุมัติทั้งหมด" (เจ้าของ): อนุมัติทุกเรื่องที่รอ ยกเว้นสลิป (prep_ops_decide_all); คนอื่นพิมพ์ = แชทปกติ
export const isApproveAllKeyword = (text: string) => /^\s*(สั่ง\s*[:：]\s*)?อนุมัติ\s*ทั้งหมด\s*(ครับ|ค่ะ|คะ|จ้า)?\s*$/.test(text ?? "");

export function approveAllReply(res: Record<string, unknown> | null): string | null {
  if (!res) return "อนุมัติทั้งหมดไม่สำเร็จ ลองใหม่อีกครั้ง หรือกดทีละปุ่ม";
  if (res.error === "not_owner") return null;
  const list = (res.decided ?? []) as { title: string; ok: boolean; error?: string | null }[];
  const ok = list.filter(d => d.ok), bad = list.filter(d => !d.ok);
  const lines: string[] = [];
  if (ok.length) lines.push(`✅ อนุมัติแล้ว ${ok.length} เรื่อง เอเจนต์เริ่มทำแล้ว จะส่งผลกลับมาที่นี่`, ...ok.map(d => `• ${d.title}`));
  else lines.push("ไม่มีเรื่องที่รออนุมัติตอนนี้");
  if (bad.length) lines.push("", `⚠️ ทำไม่สำเร็จ ${bad.length} เรื่อง (${[...new Set(bad.map(d => d.error ?? "error"))].join(", ")})`, ...bad.map(d => `• ${d.title}`));
  const slips = Number(res.slips ?? 0), expired = Number(res.expired ?? 0);
  if (slips) lines.push("", `🧾 สลิปที่รอตรวจ ${slips} ใบ ไม่ได้อนุมัติให้ เพราะระบบตรวจแล้วสงสัย ต้องดูทีละใบ พิมพ์ "งานค้าง" เพื่อดู`);
  if (expired) lines.push("", `⏰ ปุ่มหมดอายุ ${expired} เรื่อง ไม่ได้อนุมัติ พิมพ์ "งานค้าง" เพื่อเปิดดูก่อน แล้วค่อยพิมพ์ "อนุมัติทั้งหมด" อีกครั้ง`);
  return lines.join("\n").slice(0, 4900);
}

// "งานค้าง" (เจ้าของ): ตอบกลับไม่กินโควตา push — ข้อความที่ส่งไม่ถึง + ปุ่มของเรื่องที่รออนุมัติ (prep_ops_pending)
export const isPendingKeyword = (text: string) => /^\s*(สั่ง\s*[:：]\s*)?งานค้าง\s*$/.test(text ?? "");

type PendingAction = { id: number; kind: string; title: string; token: string; detail?: { reasons?: string[] } };
export function pendingMessages(res: Record<string, unknown> | null): unknown[] | null {
  if (!res) return [{ type: "text", text: "ดึงงานค้างไม่สำเร็จ ลองใหม่อีกครั้ง" }];
  if (res.error === "not_owner") return null;
  const out: unknown[] = [];
  const ob = (res.outbox ?? []) as { text: string }[];
  if (ob.length) out.push({ type: "text", text: ("📬 ข้อความที่ส่งไม่ถึง (โควตา LINE เต็ม)\n\n" + ob.map(o => o.text).join("\n\n———\n\n")).slice(0, 4900) });
  const acts = (res.actions ?? []) as PendingAction[];
  const total = Number(res.total ?? acts.length);
  if (!total) { out.push({ type: "text", text: "ไม่มีเรื่องรออนุมัติ ✅" }); return out; }
  const room = Math.min(acts.length, 4 - (out.length ? 1 : 0));
  const lines = acts.slice(0, room).map((a, i) => `${i + 1}. ${a.title}${a.kind === "slip" && a.detail?.reasons?.length ? ` — ${a.detail.reasons[0]}` : ""}`);
  out.push({ type: "text", text: [`📋 รออนุมัติ ${total} เรื่อง`, ...lines, total > room ? `\nกดแล้วพิมพ์ "งานค้าง" อีกครั้งเพื่อดูที่เหลือ` : ""].filter(Boolean).join("\n").slice(0, 4900) });
  for (const a of acts.slice(0, room)) {
    out.push({
      type: "template", altText: `รออนุมัติ: ${a.title}`.slice(0, 400),
      template: { type: "confirm", text: `${a.title}\n(ปุ่มใช้ได้ครั้งเดียว ภายใน 24 ชม.)`.slice(0, 240), actions: [
        { type: "postback", label: "✅ อนุมัติ", data: `ops:${a.token}:y`, displayText: `✅ อนุมัติ — ${a.title}`.slice(0, 300) },
        { type: "postback", label: "❌ ไม่อนุมัติ", data: `ops:${a.token}:n`, displayText: `❌ ไม่อนุมัติ — ${a.title}`.slice(0, 300) },
      ] },
    });
  }
  return out.slice(0, 5);
}

// ---------- Messenger (เพจ Facebook) ----------
// ใช้พรีเซต/AI/คิวรวบข้อความชุดเดียวกับ LINE; ผู้ใช้เก็บเป็น "fb:<PSID>" ในตารางเดิม (migration prep_messenger_bot)

export const fbUser = (psid: unknown): string | null =>
  typeof psid === "string" && /^[0-9]{5,32}$/.test(psid) ? "fb:" + psid : null;

// ลิงก์ของ LINE → ลิงก์สำหรับ Messenger (ไม่มี openExternalBrowser ซึ่งใช้ได้เฉพาะ LINE, src=fb-msg ไว้นับคนเข้า)
export function forMessenger(text: string): string {
  return text.replaceAll(EXT, "").replaceAll("src=line-oa", "src=fb-msg")
    .replaceAll("เบราว์เซอร์ของ LINE", "เบราว์เซอร์ของ Facebook");
}

export function messengerSystemPrompt(prices: Price[], promos: PromoStatus[] = [], topics: TopicCount[] = []): string {
  return forMessenger(systemPrompt(prices, promos, topics)
    .replace('คุณคือแอดมินตอบแชท LINE ของ "ซ้อมสอบ SOBPREP"', 'คุณคือแอดมินตอบแชท Messenger ของเพจ Facebook "SobPrep ซ้อมสอบ"'));
}

// Messenger รับข้อความละไม่เกิน 2,000 ตัวอักษร: ตัดที่ย่อหน้า/บรรทัดก่อน ไม่เกิน 3 ข้อความ
export function splitMessenger(text: string, max = 2000): string[] {
  const out: string[] = [];
  let rest = text.trim();
  while (rest.length > max && out.length < 2) {
    let cut = rest.lastIndexOf("\n\n", max);
    if (cut < max / 2) cut = rest.lastIndexOf("\n", max);
    if (cut < max / 2) cut = max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest.slice(0, max));
  return out;
}

export type FbMessaging = {
  sender?: { id?: string }; recipient?: { id?: string }; timestamp?: number;
  message?: { mid?: string; text?: string; is_echo?: boolean; sticker_id?: number; app_id?: number | string; attachments?: { type?: string }[]; quick_reply?: { payload?: string } };
  postback?: { title?: string; payload?: string };
};

// แปลง event ของ Meta เป็นงานของบอท
//   echo จากคนในกล่องข้อความเพจ (ไม่มี app_id ของเรา) = แอดมินตอบเอง → บอทเงียบ 2 ชม. สำหรับลูกค้าคนนั้น
//   echo ที่บอทส่งเอง → ข้าม
export type FbAction =
  | { type: "handoff"; user: string }
  | { type: "welcome"; user: string }
  | { type: "message"; user: string; kind: "text" | "media"; text: string }
  | null;

export function fbAction(m: FbMessaging, ourAppId: string): FbAction {
  if (m.message?.is_echo) {
    const user = fbUser(m.recipient?.id);
    if (!user || !ourAppId) return null; // ไม่รู้ app id ของเรา = แยกไม่ออกว่าใครส่ง → ไม่ทำอะไร
    return m.message.app_id != null && String(m.message.app_id) === ourAppId ? null : { type: "handoff", user };
  }
  const user = fbUser(m.sender?.id);
  if (!user) return null;
  if (m.postback) {
    // ปุ่ม "เริ่มต้นใช้งาน" → ทักทาย; ปุ่มอื่น ใช้ชื่อปุ่มเป็นข้อความ
    if (/^(GET_STARTED|get_started)$/.test(m.postback.payload ?? "")) return { type: "welcome", user };
    const t = (m.postback.title ?? "").trim();
    return t ? { type: "message", user, kind: "text", text: t } : null;
  }
  if (!m.message || m.message.sticker_id != null) return null; // สติกเกอร์/ปุ่มไลก์: เงียบ
  const text = (m.message.text ?? "").trim();
  if (text) return { type: "message", user, kind: "text", text };
  const media = (m.message.attachments ?? []).some(a => a.type === "image" || a.type === "file");
  return media ? { type: "message", user, kind: "media", text: "" } : null; // สติกเกอร์/ไลก์: เงียบ
}
