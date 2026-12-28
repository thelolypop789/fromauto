-- แก้อักษรต่างภาษา (เกาหลี/รัสเซีย/อาหรับ/ฮินดี/ญี่ปุ่น/จีน) ที่หลุดอยู่ในข้อสอบเดิม 16 ข้อ เฉลยไม่เปลี่ยน
update prep.questions set explanation = replace(explanation, 'คูลलेंट', 'คูลแลนต์') where id = 2785;
update prep.questions set choices = replace(choices::text, 'เสาวรสภانجรี', 'เสาวรจนี')::jsonb where id = 4007;
update prep.questions set explanation = replace(explanation, 'วัน-เฉ-ลิม-พระ-ชน-มพَرْ-พะ-ษา', 'วัน-ฉะ-เหลิม-พระ-ชน-มะ-พัน-สา') where id = 4296;
update prep.questions set explanation = replace(explanation, 'ติดสцепชัน', 'ยึดเกาะถนน') where id = 11185;
update prep.questions set explanation = replace(explanation, 'поэтому', 'ดังนั้น') where id = 12887;
update prep.questions set explanation = replace(explanation, 'นำกระแส منطิกเมื่อ', 'นำกระแสทางลอจิกเมื่อ') where id = 12286;
update prep.questions set explanation = replace(replace(explanation, 'определяется โดย', 'ถูกกำหนดโดย'), 'ความละเอียดละเอียด', 'ความละเอียด') where id = 13003;
update prep.questions set explanation = replace(explanation, 'จุดแวะ промежуточный', 'จุดแวะ') where id = 18521;
update prep.questions set explanation = replace(explanation, 'ยังไม่สุกดิบอยู่ 내부', 'ยังดิบอยู่ภายใน') where id = 18941;
update prep.questions set explanation = replace(explanation, 'ชำรุด هنگامตรวจรับ', 'ชำรุดขณะตรวจรับ') where id = 18808;
update prep.questions set stem = replace(stem, 'แต่ 배경ด้านหลัง', 'แต่พื้นหลัง') where id = 19130;
update prep.questions set choices = replace(choices::text, 'บジェットโฆษณา', 'งบโฆษณา')::jsonb where id = 11409;
update prep.questions set choices = replace(choices::text, '施工จริง', 'ก่อสร้างจริง')::jsonb where id = 18099;
update prep.questions set stem = replace(stem, '條件ใด', 'เงื่อนไขใด') where id = 12259;
update prep.questions set explanation = replace(explanation, 'โลหะ磁性', 'โลหะที่แม่เหล็กดูดติด') where id = 12256;
update prep.questions set explanation = replace(explanation, 'ไฟล์宿主', 'ไฟล์พาหะ') where id = 12305;
update prep.questions set content_hash = prep.content_hash(trim(stem), choices) where id in (4007, 11409, 12259, 18099, 19130);
