-- คิวโพสต์ Facebook รองรับวิดีโอ (ลงเป็น Reels): คอลัมน์ video_path (ไฟล์ mp4 ใน bucket fb-media)
-- โพสต์ที่มีวิดีโอใช้ข้อความเป็นคำบรรยาย Reel ใส่รูปพร้อมกันไม่ได้ (Reel มีได้แค่วิดีโอ)
-- ตั้งเวลาในแพลนเนอร์ได้ไม่เกิน 29 วันล่วงหน้า (ข้อจำกัดของ Reels API) — ระบบส่งไปตั้งเวลาเมื่อเหลือไม่เกิน 28 วัน
-- Additive: 1 คอลัมน์ + แทนที่ฟังก์ชันเดิม 3 ตัว (สิทธิ์เดิมคงอยู่)

alter table prep.fb_posts add column if not exists video_path text
  check (video_path ~ '^[A-Za-z0-9._/-]{1,200}\.(mp4|mov)$' and video_path not like '%..%' and video_path not like '/%');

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

  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'fb_post_id', fb_post_id, 'video', video_path is not null) order by id), '[]'::jsonb) into unsched_
    from (select id, fb_post_id, video_path from prep.fb_posts where status = 'unscheduling' order by id limit 10) x;
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'fb_post_id', fb_post_id, 'video', video_path is not null) order by id), '[]'::jsonb) into checks_
    from (select id, fb_post_id, video_path from prep.fb_posts where status = 'fb_scheduled' and scheduled_at <= now() - interval '1 minute'
           order by scheduled_at, id limit 10) x;

  if not st.enabled then
    return jsonb_build_object('enabled', false, 'posts', '[]'::jsonb, 'schedule', '[]'::jsonb, 'checks', checks_,
                              'unschedule', unsched_, 'comments', '[]'::jsonb);
  end if;

  -- วิดีโอใช้เวลาอัปโหลด: ส่งตั้งเวลารอบละไม่เกิน 2 คลิป (รวมโพสต์ไม่เกิน 5)
  for r in select id from prep.fb_posts
            where status = 'scheduled' and not planner_skip
              and scheduled_at > now() + interval '12 minutes'
              and scheduled_at < now() + case when video_path is null then interval '70 days' else interval '28 days' end
            order by scheduled_at, id limit 5 for update skip locked loop
    if (select count(*) from prep.fb_posts o, prep.fb_posts me
         where me.id = r.id and o.id <> r.id and o.status in ('posting', 'fb_scheduled', 'posted')
           and coalesce(o.posted_at, o.scheduled_at) > me.scheduled_at - interval '24 hours'
           and coalesce(o.posted_at, o.scheduled_at) <= me.scheduled_at) >= st.daily_limit then
      continue;
    end if;
    if (select video_path is not null from prep.fb_posts where id = r.id)
       and (select count(*) from jsonb_array_elements(sched_) e where e->>'video_path' is not null) >= 2 then
      continue;
    end if;
    update prep.fb_posts p set status = 'posting', updated_at = now() where p.id = r.id;
    sched_ := sched_ || (select jsonb_build_object('id', id, 'caption', caption, 'image_path', image_path, 'extra_images', extra_images,
                                                    'video_path', video_path, 'title', title,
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
    returning p.id, p.caption, p.image_path, p.extra_images, p.video_path, p.title)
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

create or replace function public.prep_admin_fb_set_status(p_ids int[], p_status text) returns int
language plpgsql security definer set search_path = '' as $$
declare n int; m int;
begin
  perform prep.require_admin();
  if p_status not in ('draft', 'scheduled', 'cancelled') then raise exception 'bad_status'; end if;
  if p_status = 'scheduled' and exists (
       select 1 from prep.fb_posts where id = any (p_ids) and status in ('draft', 'failed', 'cancelled')
         and (scheduled_at is null or (image_path is null and video_path is null and length(trim(caption)) = 0))) then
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
  if p_status in ('draft', 'cancelled') then
    update prep.fb_posts set status = 'unscheduling', unschedule_to = p_status, updated_at = now()
     where id = any (p_ids) and status = 'fb_scheduled';
    get diagnostics m = row_count;
    n := n + m;
  end if;
  return n;
end $$;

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
  vid    text := nullif(p_post ->> 'video_path', '');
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
  if vid is not null and (vid !~ '^[A-Za-z0-9._/-]{1,200}\.(mp4|mov)$' or vid like '%..%' or vid like '/%') then raise exception 'bad_path'; end if;
  if cardinality(extra) > 9 then raise exception 'too_many_images'; end if;
  if exists (select 1 from unnest(extra) x where x !~ '^[A-Za-z0-9._/-]{1,200}$' or x like '%..%' or x like '/%') then raise exception 'bad_path'; end if;
  if img is null and cardinality(extra) > 0 then img := extra[1]; extra := extra[2:]; end if;
  if vid is not null and img is not null then raise exception 'video_with_images'; end if;
  if length(trim(cap)) = 0 and img is null and vid is null then raise exception 'empty_post'; end if;

  if id_ is null then
    insert into prep.fb_posts (title, caption, image_path, extra_images, video_path, comment_text, comment_image_path, comment_delay_min, scheduled_at)
    values (trim(p_post ->> 'title'), cap, img, extra, vid, ctext, cimg, delay, at_)
    returning prep.fb_posts.id into id_;
    return id_;
  end if;

  select * into cur from prep.fb_posts where prep.fb_posts.id = id_ for update;
  if not found then raise exception 'not_found'; end if;
  if cur.status in ('posting', 'posted', 'fb_scheduled', 'unscheduling') then raise exception 'locked'; end if;
  update prep.fb_posts
     set title = trim(p_post ->> 'title'), caption = cap, image_path = img, extra_images = extra, video_path = vid, comment_text = ctext,
         comment_image_path = cimg, comment_delay_min = delay, scheduled_at = at_, planner_skip = false, updated_at = now()
   where prep.fb_posts.id = id_;
  return id_;
end $$;
