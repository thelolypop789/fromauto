-- วิชาเอก สอศ. ใหม่: การโรงแรม (B3-V-HOTEL) — ระลอกแรกเอก สอศ. (เจ้าของสั่ง 30 พ.ย. 69) เปิดพร้อมข้อสอบ 100 ข้อ
-- (scripts/prep/vec_hotel_bank_2026_12.py)
insert into prep.topics (code, section, grp, name, sort, track) values
  ('B3-V-HOTEL', 'B', 'B3', 'การโรงแรม', 118, 'vec')
on conflict (code) do nothing;

insert into prep.subtopics (code, topic, name, kind, weight, sort, keywords) values
  ('B3-V-HOTEL-FO',   'B3-V-HOTEL', 'งานบริการส่วนหน้า', 'content', 16, 1, 'walk-in no-show guaranteed reservation overbooking ประเภทห้อง night audit check-in concierge PMS upselling'),
  ('B3-V-HOTEL-HK',   'B3-V-HOTEL', 'งานแม่บ้านและห้องพัก', 'content', 14, 2, 'สถานะห้อง VC VD OC OOO DND turndown lost and found par stock ลำดับทำความสะอาด amenities'),
  ('B3-V-HOTEL-FB',   'B3-V-HOTEL', 'งานบริการอาหารและเครื่องดื่ม', 'content', 16, 3, 'mise en place a la carte table d hote american french russian service จัดโต๊ะ แพ้อาหาร ไวน์ ห้องเย็น MICE'),
  ('B3-V-HOTEL-SVC',  'B3-V-HOTEL', 'จิตบริการและการสื่อสาร', 'content', 14, 4, 'LAST ข้อร้องเรียน personalized service moment of truth ภาษาอังกฤษ รับโทรศัพท์ บุคลิกภาพ ความลับของแขก'),
  ('B3-V-HOTEL-REV',  'B3-V-HOTEL', 'การจัดการและรายได้ห้องพัก', 'content', 10, 5, 'occupancy ADR RevPAR revenue management OTA direct booking แผนกสร้างรายได้'),
  ('B3-V-HOTEL-SAFE', 'B3-V-HOTEL', 'ความปลอดภัยและสุขอนามัย', 'content', 10, 6, 'PASS หนีไฟ จุดรวมพล ปฐมพยาบาล CPR AED HACCP คีย์การ์ด กุญแจสำรอง'),
  ('B3-V-HOTEL-TOUR', 'B3-V-HOTEL', 'การท่องเที่ยวและวัฒนธรรม', 'content', 8, 7, 'ท่องเที่ยวเชิงนิเวศ ท่องเที่ยวโดยชุมชน มารยาทไทย ฮาลาล โรงแรมสีเขียว'),
  ('B3-V-HOTEL-PED',  'B3-V-HOTEL', 'การจัดการเรียนรู้วิชาชีพการโรงแรม', 'pedagogy', 12, 8, 'สถานการณ์จำลอง ห้องปฏิบัติการ รูบริก ทวิภาคี ASEAN MRA ภาษาเพื่อวิชาชีพ สะท้อนคิด')
on conflict (code) do nothing;
