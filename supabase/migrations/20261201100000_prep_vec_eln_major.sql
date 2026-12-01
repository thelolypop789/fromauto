-- วิชาเอก สอศ. ใหม่: ช่างอิเล็กทรอนิกส์ (B3-V-ELN) — ระลอกที่ 2 เอก สอศ. (เจ้าของสั่ง 1 ธ.ค. 69) เปิดพร้อมข้อสอบ 100 ข้อ
-- (scripts/prep/vec_eln_bank_2026_12.py)
insert into prep.topics (code, section, grp, name, sort, track) values
  ('B3-V-ELN', 'B', 'B3', 'ช่างอิเล็กทรอนิกส์', 119, 'vec')
on conflict (code) do nothing;

insert into prep.subtopics (code, topic, name, kind, weight, sort, keywords) values
  ('B3-V-ELN-CIRC', 'B3-V-ELN', 'วงจรไฟฟ้าและอิเล็กทรอนิกส์พื้นฐาน', 'content', 14, 1, 'กฎของโอห์ม อนุกรม ขนาน แถบสี กำลังไฟฟ้า แบ่งแรงดัน ตัวเก็บประจุ RC RMS รีแอกแตนซ์ เคอร์ชอฟฟ์'),
  ('B3-V-ELN-SEMI', 'B3-V-ELN', 'อุปกรณ์สารกึ่งตัวนำ', 'content', 14, 2, 'ไดโอด LED ซีเนอร์ บริดจ์ กรองแรงดัน BJT MOSFET flyback LDR SCR NTC'),
  ('B3-V-ELN-AMP',  'B3-V-ELN', 'วงจรขยายและออปแอมป์', 'content', 12, 3, 'inverting non-inverting voltage follower common emitter comparator dB clipping filter class A 7805 coupling'),
  ('B3-V-ELN-DIGI', 'B3-V-ELN', 'ระบบดิจิทัล', 'content', 14, 4, 'เลขฐาน ลอจิกเกต XOR NAND เดอมอร์แกน flip-flop counter 7-segment two complement MUX ADC TTL'),
  ('B3-V-ELN-MCU',  'B3-V-ELN', 'ไมโครคอนโทรลเลอร์และ IoT', 'content', 12, 5, 'Arduino analogRead PWM duty cycle pull-up I2C UART MQTT debounce level shift รีเลย์'),
  ('B3-V-ELN-MEAS', 'B3-V-ELN', 'เครื่องมือวัดทางอิเล็กทรอนิกส์', 'content', 8, 6, 'มัลติมิเตอร์ ออสซิลโลสโคป time/div volt/div probe x10 function generator'),
  ('B3-V-ELN-COMM', 'B3-V-ELN', 'ระบบสื่อสาร', 'content', 8, 7, 'ความยาวคลื่น AM FM fiber optic ไดโพล parity bluetooth ทีวีดิจิทัล 5G'),
  ('B3-V-ELN-SAFE', 'B3-V-ELN', 'ความปลอดภัยและงานบัดกรี', 'content', 6, 8, 'ESD รอยบัดกรี คายประจุ ควันฟลักซ์ เครื่องตัดไฟรั่ว สายไฟชำรุด'),
  ('B3-V-ELN-PED',  'B3-V-ELN', 'การจัดการเรียนรู้วิชาชีพช่างอิเล็กทรอนิกส์', 'pedagogy', 12, 9, 'ทดลอง โครงงาน รูบริก โปรแกรมจำลอง troubleshooting ทวิภาคี ฐานสมรรถนะ')
on conflict (code) do nothing;
