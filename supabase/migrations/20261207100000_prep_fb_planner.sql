-- โพสต์เพจผ่านแพลนเนอร์ของ Facebook: โพสต์ที่อนุมัติแล้วและเวลาโพสต์ยังห่าง ≥ 12 นาที ถูกส่งไปตั้งเวลาใน Facebook ทันที
-- (published=false + scheduled_publish_time) จึงเห็น/เลื่อน/ลบได้ใน Meta Business Suite → Planner
--
-- สถานะใหม่:
--   fb_scheduled  = ตั้งเวลาใน Facebook แล้ว (มี fb_post_id) — Facebook เป็นคนโพสต์เอง แม้ปิดสวิตช์หลักก็ตาม
--   unscheduling  = แอดมินดึงกลับ/ยกเลิก รอฟังก์ชันลบโพสต์ที่ตั้งเวลาไว้ใน Facebook แล้วไปเป็น unschedule_to
-- เมื่อถึงเวลา ฟังก์ชันเช็กกับ Facebook: ขึ้นแล้ว → posted (แล้วค่อยคอมเมนต์ตามเดิม), ถูกเลื่อนในแพลนเนอร์ → อัปเดต
-- scheduled_at, ถูกลบในแพลนเนอร์ → cancelled
-- โพสต์ที่เวลาใกล้กว่า 12 นาทีหรือไกลกว่า 70 วัน ยังโพสต์ตรงแบบเดิมเมื่อถึงเวลา
alter table prep.fb_posts drop constraint fb_posts_status_check;
alter table prep.fb_posts add constraint fb_posts_status_check
  check (status in ('draft', 'scheduled', 'posting', 'fb_scheduled', 'unscheduling', 'posted', 'failed', 'cancelled'));
alter table prep.fb_posts add column if not exists unschedule_to text check (unschedule_to in ('draft', 'cancelled'));
-- ตั้งเวลาใน Facebook ไม่สำเร็จ → ไม่ลองซ้ำ ให้โพสต์ตรงเมื่อถึงเวลาแบบเดิม (ล้างเมื่อแอดมินแก้/อนุมัติใหม่)
alter table prep.fb_posts add column if not exists planner_skip boolean not null default false;

-- ---------- claim ----------
create or replace function public.prep_fb_claim() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  st        prep.fb_settings;
  room      int;
  posts_    jsonb;
  sched_    jsonb := '[]'::jsonb;
  checks_   jsonb;
  unsched_  jsonb;
  comments_ jsonb;
  r         record;
begin
  select * into st from prep.fb_settings where id = 1;
  update prep.fb_posts
     set status = 'failed', error = 'ไม่ทราบผลการโพสต์/ตั้งเวลา (ฟังก์ชันหยุดกลางทาง) ตรวจที่เพจและแพลนเนอร์ก่อนว่ามีโพสต์นี้แล้วหรือยัง', updated_at = now()
   where status = 'posting' and updated_at < now() - interval '15 minutes';
  update prep.fb_posts
     set comment_status = 'failed', error = 'ไม่ทราบผลการคอมเมนต์ (ฟังก์ชันหยุดกลางทาง) ตรวจที่เพจก่อนว่าคอมเมนต์ขึ้นแล้วหรือยัง', updated_at = now()
   where comment_status = 'commenting' and updated_at < now() - interval '15 minutes';

  -- ทำเสมอแม้ปิดสวิตช์: ยกเลิกที่แอดมินสั่ง และเช็กโพสต์ที่ Facebook น่าจะโพสต์ไปแล้ว (อ่านอย่างเดียว)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'fb_post_id', fb_post_id) order by id), '[]'::jsonb) into unsched_
    from (select id, fb_post_id from prep.fb_posts where status = 'unscheduling' order by id limit 10) x;
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'fb_post_id', fb_post_id) order by id), '[]'::jsonb) into checks_
    from (select id, fb_post_id from prep.fb_posts where status = 'fb_scheduled' and scheduled_at <= now() - interval '1 minute'
           order by scheduled_at, id limit 10) x;

  if not st.enabled then
    return jsonb_build_object('enabled', false, 'posts', '[]'::jsonb, 'schedule', '[]'::jsonb, 'checks', checks_,
                              'unschedule', unsched_, 'comments', '[]'::jsonb);
  end if;

  -- ตั้งเวลาล่วงหน้า (สูงสุด 5 ต่อรอบ) ไม่เกิน daily_limit ในช่วง 24 ชม. ก่อนเวลาโพสต์นั้น
  for r in select id from prep.fb_posts
            where status = 'scheduled' and not planner_skip
              and scheduled_at > now() + interval '12 minutes' and scheduled_at < now() + interval '70 days'
            order by scheduled_at, id limit 5 for update skip locked loop
    if (select count(*) from prep.fb_posts o, prep.fb_posts me
         where me.id = r.id and o.id <> r.id and o.status in ('posting', 'fb_scheduled', 'posted')
           and coalesce(o.posted_at, o.scheduled_at) > me.scheduled_at - interval '24 hours'
           and coalesce(o.posted_at, o.scheduled_at) <= me.scheduled_at) >= st.daily_limit then
      continue;
    end if;
    update prep.fb_posts p set status = 'posting', updated_at = now() where p.id = r.id;
    sched_ := sched_ || (select jsonb_build_object('id', id, 'caption', caption, 'image_path', image_path, 'extra_images', extra_images,
                                                    'publish_at', extract(epoch from scheduled_at)::bigint)
                           from prep.fb_posts where id = r.id);
  end loop;

  room := greatest(0, least(3, st.daily_limit - (select count(*) from prep.fb_posts
            where status in ('posting', 'posted') and coalesce(posted_at, updated_at) > now() - interval '24 hours')));
  with c as (
    select id from prep.fb_posts where status = 'scheduled' and scheduled_at <= now()
     order by scheduled_at, id limit room for update skip locked),
  u as (
    update prep.fb_posts p set status = 'posting', updated_at = now() from c where p.id = c.id
    returning p.id, p.caption, p.image_path, p.extra_images)
  select coalesce(jsonb_agg(to_jsonb(u) order by u.id), '[]'::jsonb) into posts_ from u;

  with c as (
    select id from prep.fb_posts
     where status = 'posted' and comment_status = 'pending' and comment_text is not null
       and posted_at + make_interval(mins => comment_delay_min) <= now()
     order by posted_at, id limit 5 for update skip locked),
  u as (
    update prep.fb_posts p set comment_status = 'commenting', updated_at = now() from c where p.id = c.id
    returning p.id, p.fb_post_id, p.comment_text as text, p.comment_image_path as image_path)
  select coalesce(jsonb_agg(to_jsonb(u) order by u.id), '[]'::jsonb) into comments_ from u;

  return jsonb_build_object('enabled', true, 'posts', posts_, 'schedule', sched_, 'checks', checks_,
                            'unschedule', unsched_, 'comments', comments_);
end $$;

-- ตั้งเวลาใน Facebook สำเร็จ
create or replace function public.prep_fb_scheduled_done(p_id int, p_fb_post_id text) returns void
language sql security definer set search_path = '' as $$
  update prep.fb_posts set status = 'fb_scheduled', fb_post_id = p_fb_post_id, error = null, updated_at = now()
   where id = p_id and status = 'posting';
$$;

-- ตั้งเวลาใน Facebook ไม่สำเร็จ (Facebook ปฏิเสธ จึงไม่มีโพสต์ค้างในแพลนเนอร์): กลับไปรอโพสต์ตรงตามเวลา
create or replace function public.prep_fb_schedule_failed(p_id int, p_error text) returns void
language sql security definer set search_path = '' as $$
  update prep.fb_posts
     set status = 'scheduled', planner_skip = true, updated_at = now(),
         error = left('ตั้งเวลาในแพลนเนอร์ไม่สำเร็จ จะโพสต์ตรงเมื่อถึงเวลาแทน: ' || coalesce(p_error, ''), 500)
   where id = p_id and status = 'posting';
$$;

-- ผลการเช็กโพสต์ที่ตั้งเวลาไว้: p_state = 'published' (p_when = เวลาที่ขึ้น) | 'moved' (p_when = เวลาใหม่ในแพลนเนอร์) | 'gone'
create or replace function public.prep_fb_check_result(p_id int, p_state text, p_when timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_state = 'published' then
    update prep.fb_posts
       set status = 'posted', posted_at = coalesce(p_when, now()), error = null, updated_at = now(),
           comment_status = case when comment_text is not null then 'pending' else 'none' end
     where id = p_id and status = 'fb_scheduled';
  elsif p_state = 'moved' and p_when is not null then
    update prep.fb_posts set scheduled_at = p_when, updated_at = now() where id = p_id and status = 'fb_scheduled';
  elsif p_state = 'gone' then
    update prep.fb_posts
       set status = 'cancelled', comment_status = 'none', fb_post_id = null, updated_at = now(),
           error = 'โพสต์ที่ตั้งเวลาไว้ไม่อยู่ใน Facebook แล้ว (น่าจะถูกลบในแพลนเนอร์)'
     where id = p_id and status = 'fb_scheduled';
  end if;
end $$;

-- ลบโพสต์ที่ตั้งเวลาไว้ใน Facebook แล้ว (p_ok) หรือลบไม่ได้ (กลับไป fb_scheduled พร้อมเหตุผล ให้เช็กตามรอบปกติ)
create or replace function public.prep_fb_unscheduled(p_id int, p_ok boolean, p_error text) returns void
language sql security definer set search_path = '' as $$
  update prep.fb_posts
     set status = case when p_ok then coalesce(unschedule_to, 'cancelled') else 'fb_scheduled' end,
         fb_post_id = case when p_ok then null else fb_post_id end,
         comment_status = case when p_ok then 'none' else comment_status end,
         unschedule_to = null,
         error = case when p_ok then null else left('ยกเลิกในแพลนเนอร์ไม่สำเร็จ: ' || coalesce(p_error, ''), 500) end,
         updated_at = now()
   where id = p_id and status = 'unscheduling';
$$;

do $$
declare f text;
begin
  for f in select unnest(array['public.prep_fb_scheduled_done(int,text)', 'public.prep_fb_check_result(int,text,timestamptz)',
                               'public.prep_fb_unscheduled(int,boolean,text)', 'public.prep_fb_schedule_failed(int,text)']) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- ---------- admin: ดึงกลับ/ยกเลิกโพสต์ที่ตั้งเวลาใน Facebook แล้ว ----------
create or replace function public.prep_admin_fb_set_status(p_ids int[], p_status text) returns int
language plpgsql security definer set search_path = '' as $$
declare n int; m int;
begin
  perform prep.require_admin();
  if p_status not in ('draft', 'scheduled', 'cancelled') then raise exception 'bad_status'; end if;
  if p_status = 'scheduled' and exists (
       select 1 from prep.fb_posts where id = any (p_ids) and status in ('draft', 'failed', 'cancelled')
         and (scheduled_at is null or (image_path is null and length(trim(caption)) = 0))) then
    raise exception 'incomplete';
  end if;
  if p_status = 'scheduled' and exists (
       select 1 from prep.fb_posts where id = any (p_ids) and status in ('draft', 'failed', 'cancelled')
         and scheduled_at < now() - interval '5 minutes') then
    raise exception 'in_past';
  end if;
  update prep.fb_posts
     set status = p_status,
         planner_skip = false,
         error = case when p_status in ('draft', 'scheduled') then null else error end,
         comment_status = case when comment_text is not null and p_status = 'scheduled' then 'pending'
                               when p_status in ('draft', 'cancelled') then 'none' else comment_status end,
         updated_at = now()
   where id = any (p_ids)
     and status in ('draft', 'scheduled', 'failed', 'cancelled')
     and not (p_status = 'scheduled' and status = 'scheduled');
  get diagnostics n = row_count;
  -- ตั้งเวลาใน Facebook แล้ว: ต้องลบที่ Facebook ก่อน (ฟังก์ชันทำในรอบถัดไป ภายใน ~10 นาที)
  if p_status in ('draft', 'cancelled') then
    update prep.fb_posts set status = 'unscheduling', unschedule_to = p_status, updated_at = now()
     where id = any (p_ids) and status = 'fb_scheduled';
    get diagnostics m = row_count;
    n := n + m;
  end if;
  return n;
end $$;

-- แก้ไขไม่ได้ระหว่างอยู่ใน Facebook (แก้ในแพลนเนอร์ หรือดึงกลับเป็นร่างก่อน)
create or replace function public.prep_admin_fb_save(p_post jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  id_    int := nullif(p_post ->> 'id', '')::int;
  cur    prep.fb_posts;
  cap    text := coalesce(p_post ->> 'caption', '');
  ctext  text := nullif(trim(coalesce(p_post ->> 'comment_text', '')), '');
  delay  int  := coalesce(nullif(p_post ->> 'comment_delay_min', '')::int, 150);
  at_    timestamptz := nullif(p_post ->> 'scheduled_at', '')::timestamptz;
  img    text := nullif(p_post ->> 'image_path', '');
  cimg   text := nullif(p_post ->> 'comment_image_path', '');
  extra  text[] := coalesce((select array_agg(x) from jsonb_array_elements_text(
                     case when jsonb_typeof(p_post -> 'extra_images') = 'array' then p_post -> 'extra_images' else '[]'::jsonb end) x
                     where x <> ''), '{}');
begin
  perform prep.require_admin();
  if length(trim(coalesce(p_post ->> 'title', ''))) = 0 then raise exception 'empty_title'; end if;
  if length(cap) > 8000 or length(coalesce(ctext, '')) > 8000 then raise exception 'too_long'; end if;
  if delay < 0 or delay > 1440 then raise exception 'bad_delay'; end if;
  if img is not null and (img !~ '^[A-Za-z0-9._/-]{1,200}$' or img like '%..%' or img like '/%') then raise exception 'bad_path'; end if;
  if cimg is not null and (cimg !~ '^[A-Za-z0-9._/-]{1,200}$' or cimg like '%..%' or cimg like '/%') then raise exception 'bad_path'; end if;
  if cardinality(extra) > 9 then raise exception 'too_many_images'; end if;
  if exists (select 1 from unnest(extra) x where x !~ '^[A-Za-z0-9._/-]{1,200}$' or x like '%..%' or x like '/%') then raise exception 'bad_path'; end if;
  if img is null and cardinality(extra) > 0 then img := extra[1]; extra := extra[2:]; end if;
  if length(trim(cap)) = 0 and img is null then raise exception 'empty_post'; end if;

  if id_ is null then
    insert into prep.fb_posts (title, caption, image_path, extra_images, comment_text, comment_image_path, comment_delay_min, scheduled_at)
    values (trim(p_post ->> 'title'), cap, img, extra, ctext, cimg, delay, at_)
    returning prep.fb_posts.id into id_;
    return id_;
  end if;

  select * into cur from prep.fb_posts where prep.fb_posts.id = id_ for update;
  if not found then raise exception 'not_found'; end if;
  if cur.status in ('posting', 'posted', 'fb_scheduled', 'unscheduling') then raise exception 'locked'; end if;
  update prep.fb_posts
     set title = trim(p_post ->> 'title'), caption = cap, image_path = img, extra_images = extra, comment_text = ctext,
         comment_image_path = cimg, comment_delay_min = delay, scheduled_at = at_, planner_skip = false, updated_at = now()
   where prep.fb_posts.id = id_;
  return id_;
end $$;

-- cron: เดิมไม่ยิงเลยเมื่อปิดสวิตช์ ตอนนี้ยิงด้วยถ้ามีงานในแพลนเนอร์ (ถอน/เช็กผล) เพราะ Facebook โพสต์เองแม้ปิดสวิตช์
create or replace function prep.fb_tick() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce((select enabled from prep.fb_settings where id = 1), false)
     and not exists (select 1 from prep.fb_posts
                      where status = 'unscheduling' or (status = 'fb_scheduled' and scheduled_at <= now())) then
    return;
  end if;
  perform net.http_post(
    url := 'https://diprxrkddsqmzzihjjwi.supabase.co/functions/v1/prep-fb-agent',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'fb_cron_secret')),
    body := '{"action":"tick"}'::jsonb,
    timeout_milliseconds := 55000);
end $$;
revoke execute on function prep.fb_tick() from public;
