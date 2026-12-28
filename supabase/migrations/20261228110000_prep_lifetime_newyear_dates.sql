-- เปลี่ยนช่วงโปรแพ็กตลอดชีพ 379 บาท: เปิดทันที (28 ธ.ค. 2569) ถึง 4 ม.ค. 2570 23:59 น. (เวลาไทย)
-- แทนช่วงเดิมใน 20261228100000_prep_lifetime_newyear.sql (30 ธ.ค. – 5 ม.ค.)
create or replace function prep.lifetime_on_sale() returns boolean
language sql stable set search_path = '' as $$
  select now() >= timestamptz '2026-12-28 00:00:00+07' and now() < timestamptz '2027-01-05 00:00:00+07'
$$;
revoke execute on function prep.lifetime_on_sale() from public;

create or replace function prep.lifetime_cutoff() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.term = 'lifetime' and not (now() >= timestamptz '2026-12-28 00:00:00+07' and now() < timestamptz '2027-01-05 00:00:00+07') then
    raise exception 'lifetime_closed';
  end if;
  return new;
end $$;
revoke execute on function prep.lifetime_cutoff() from public;

create or replace function prep.sync_lifetime_sale() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update prep.prices set active = prep.lifetime_on_sale() where package = 'ALL' and term = 'lifetime';
  if now() >= timestamptz '2027-01-05 00:00:00+07' then
    perform cron.unschedule(jobname) from cron.job where jobname in ('prep-lifetime-open', 'prep-lifetime-close');
  end if;
end $$;
revoke execute on function prep.sync_lifetime_sale() from public;

select cron.unschedule(jobname) from cron.job where jobname = 'prep-lifetime-open';
select cron.schedule('prep-lifetime-close', '0 17 4 1 *', 'select prep.sync_lifetime_sale()');   -- 17:00 UTC = 00:00 ไทย 5 ม.ค.
select prep.sync_lifetime_sale();
