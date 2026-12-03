-- หมวดย่อยใหม่ใต้ B2-VECACT: นโยบายการจัดการอาชีวศึกษาของ สอศ. (เช่น "5+6 นโยบายเสริมพลัง" ปีงบประมาณ 2570)
-- เจ้าของส่งอินโฟกราฟิกมา 3 ธ.ค. 69 ให้ออกข้อสอบ (scripts/prep/vec_policy2570_bank_2026_12.py)
insert into prep.subtopics (code, topic, name, kind, weight, sort, keywords) values
  ('B2-VECACT-POLICY', 'B2-VECACT', 'นโยบายการจัดการอาชีวศึกษา (สอศ.)', 'content', 20, 3,
   'นโยบายการจัดการอาชีวศึกษา ปีงบประมาณ 2570 5+6 นโยบายเสริมพลัง All for Education VEC White Paper 55:45')
on conflict (code) do nothing;
