-- โปรปีใหม่: เปิดขายแพ็กครบทุกภาคแบบตลอดชีพ (term = 'lifetime') 379 บาท
-- เริ่ม 30 ธ.ค. 2569 00:00 น. ถึง 5 ม.ค. 2570 23:59 น. (เวลาไทย) แล้วปิดเอง
-- * เฉพาะแพ็กครบทุกภาค (ภาค ข + วิชาเอก ไม่เปิดแบบตลอดชีพ) · ลูกค้าเก่าจ่ายส่วนต่างตาม prep.quote เดิม
-- * ราคาเปิด/ปิดตรงเวลาด้วย pg_cron และทริกเกอร์ที่ prep.orders กันคำสั่งซื้อนอกช่วงอีกชั้น
-- * คำสั่งซื้อที่ส่งก่อนเวลาปิดยังอนุมัติได้ตามปกติ

create or replace function prep.lifetime_on_sale() returns boolean
language sql stable set search_path = '' as $$
  select now() >= timestamptz '2026-12-30 00:00:00+07' and now() < timestamptz '2027-01-06 00:00:00+07'
$$;
revoke execute on function prep.lifetime_on_sale() from public;

create or replace function prep.lifetime_cutoff() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.term = 'lifetime' and not (now() >= timestamptz '2026-12-30 00:00:00+07' and now() < timestamptz '2027-01-06 00:00:00+07') then
    raise exception 'lifetime_closed';
  end if;
  return new;
end $$;
revoke execute on function prep.lifetime_cutoff() from public;

create or replace function prep.sync_lifetime_sale() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update prep.prices set active = prep.lifetime_on_sale() where package = 'ALL' and term = 'lifetime';
  if now() >= timestamptz '2027-01-06 00:00:00+07' then
    perform cron.unschedule(jobname) from cron.job where jobname in ('prep-lifetime-open', 'prep-lifetime-close');
  end if;
end $$;
revoke execute on function prep.sync_lifetime_sale() from public;

update prep.prices set amount = 379 where package = 'ALL' and term = 'lifetime';
select prep.sync_lifetime_sale();
select cron.schedule('prep-lifetime-open',  '0 17 29 12 *', 'select prep.sync_lifetime_sale()');   -- 17:00 UTC = 00:00 ไทย 30 ธ.ค.
select cron.schedule('prep-lifetime-close', '0 17 5 1 *',   'select prep.sync_lifetime_sale()');   -- 17:00 UTC = 00:00 ไทย 6 ม.ค.
