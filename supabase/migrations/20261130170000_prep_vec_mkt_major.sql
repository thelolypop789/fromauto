-- วิชาเอก สอศ. ใหม่: การตลาด (B3-V-MKT) — ระลอกแรกเอก สอศ. (เจ้าของสั่ง 30 พ.ย. 69) เปิดพร้อมข้อสอบ 100 ข้อ
-- (scripts/prep/vec_mkt_bank_2026_12.py)
insert into prep.topics (code, section, grp, name, sort, track) values
  ('B3-V-MKT', 'B', 'B3', 'การตลาด', 117, 'vec')
on conflict (code) do nothing;

insert into prep.subtopics (code, topic, name, kind, weight, sort, keywords) values
  ('B3-V-MKT-MIX',   'B3-V-MKT', 'หลักการตลาดและส่วนประสมการตลาด', 'content', 14, 1, '4P 7P STP วงจรชีวิตผลิตภัณฑ์ SWOT ตราสินค้า การตั้งราคา'),
  ('B3-V-MKT-CB',    'B3-V-MKT', 'พฤติกรรมผู้บริโภคและการวิจัยตลาด', 'content', 12, 2, 'มาสโลว์ กระบวนการตัดสินใจซื้อ ข้อมูลปฐมภูมิ แบบสอบถาม กลุ่มตัวอย่าง กลุ่มอ้างอิง รีวิว'),
  ('B3-V-MKT-SALE',  'B3-V-MKT', 'การขายและการบริการลูกค้า', 'content', 12, 3, 'ขั้นตอนการขาย ข้อโต้แย้ง up-selling cross-selling CRM สะสมแต้ม ปิดการขาย บริการหลังการขาย'),
  ('B3-V-MKT-DIGI',  'B3-V-MKT', 'การตลาดดิจิทัล', 'content', 15, 4, 'SEO CTR conversion content marketing influencer targeting omnichannel KPI A/B test PDPA reach live commerce'),
  ('B3-V-MKT-DIST',  'B3-V-MKT', 'การค้าปลีกและการจัดจำหน่าย', 'content', 12, 5, 'ช่องทางจัดจำหน่าย คนกลาง FIFO planogram impulse buying จุดสั่งซื้อซ้ำ POS ต้นทุนขาย dropship'),
  ('B3-V-MKT-PROMO', 'B3-V-MKT', 'การโฆษณาและการส่งเสริมการตลาด', 'content', 11, 6, 'AIDA ส่งเสริมการขาย PR สื่อ ณ จุดขาย ปากต่อปาก IMC โฆษณาเกินจริง'),
  ('B3-V-MKT-BIZ',   'B3-V-MKT', 'ผู้ประกอบการและคณิตศาสตร์ธุรกิจ', 'content', 12, 7, 'จุดคุ้มทุน ภาษีมูลค่าเพิ่ม ต้นทุนคงที่ แผนธุรกิจ อัตรากำไร แฟรนไชส์ CSR สคบ. ฉลาก จริยธรรม'),
  ('B3-V-MKT-PED',   'B3-V-MKT', 'การจัดการเรียนรู้วิชาชีพการตลาด', 'pedagogy', 12, 8, 'บทบาทสมมติ ตลาดนัด รูบริก กรณีศึกษา ทวิภาคี โครงการกับชุมชน ฐานสมรรถนะ')
on conflict (code) do nothing;
