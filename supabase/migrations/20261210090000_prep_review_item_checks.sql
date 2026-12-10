-- อนุมัติข้อในคิว "ข้อสอบรอตรวจ" = เจ้าของตรวจข้อนี้แล้ว → บันทึก prep.item_checks ด้วย (เหมือน prep_admin_item_ok)
-- เดิมข้อที่เอเจนต์ส่งเข้าคิวแล้วเจ้าของกดอนุมัติ วนกลับมาเป็น "เฉลยน่าสงสัย" ในคืนถัดไป (job quality #254: 7 ข้อ)
-- ข้อจะกลับมาอีกเมื่อมีคนตอบเพิ่ม 50% ตามกติกาเดิมของ prep.item_suspect
-- ตัวฟังก์ชันเหมือนเวอร์ชันที่รันอยู่ใน production ทุกบรรทัด เพิ่มแค่ insert item_checks ตอนสถานะเป็น approved
create or replace function public.prep_admin_update_question(p_id integer, p_status text DEFAULT NULL::text, p_stem text DEFAULT NULL::text, p_choices jsonb DEFAULT NULL::jsonb, p_answer integer DEFAULT NULL::integer, p_explanation text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid := prep.require_admin();
begin
  update prep.questions
     set status      = coalesce(p_status, status),
         stem        = coalesce(p_stem, stem),
         choices     = coalesce(p_choices, choices),
         answer      = coalesce(p_answer::smallint, answer),
         explanation = coalesce(p_explanation, explanation)
   where id = p_id;
  if p_status = 'approved' and found then
    insert into prep.item_checks (question_id, n_at, checked_by)
    values (p_id, coalesce((select n from prep.question_stats where question_id = p_id), 0), u)
    on conflict (question_id) do update set n_at = excluded.n_at, checked_by = excluded.checked_by, checked_at = now();
  end if;
  update prep.reports set status = 'fixed' where question_id = p_id and status = 'open';
end $function$;

revoke execute on function public.prep_admin_update_question(integer, text, text, jsonb, integer, text) from public, anon;
grant execute on function public.prep_admin_update_question(integer, text, text, jsonb, integer, text) to authenticated;
