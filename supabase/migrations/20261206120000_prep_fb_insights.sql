-- สถิติเพจ Facebook (อ่านอย่างเดียว): prep-fb-agent action "insights" ดึงจาก Graph API ด้วย FB_PAGE_TOKEN เดิม
-- แล้วบันทึกที่นี่ทุกคืน เพื่อให้เจ้าของ/Claude เทียบโพสต์กับยอดสมัคร-ยอดขายในแอปได้
-- Additive only: 2 ตาราง (RLS เปิด ไม่มี policy = อ่านได้เฉพาะ service_role/postgres), 1 ฟังก์ชันบันทึก (service_role), 1 cron
create table if not exists prep.fb_page_daily (
  day        date primary key,               -- วันตามเวลาไทย
  metrics    jsonb not null default '{}',    -- { page_impressions_unique: n, page_post_engagements: n, followers_count: n, ... }
  fetched_at timestamptz not null default now()
);
create table if not exists prep.fb_post_stats (
  fb_post_id   text primary key,             -- ตรงกับ prep.fb_posts.fb_post_id เมื่อเป็นโพสต์จากคิว
  created_time timestamptz,
  message      text,
  permalink    text,
  stats        jsonb not null default '{}',  -- { post_impressions_unique, post_clicks, reactions, comments, shares, ... } (ยอดสะสม)
  fetched_at   timestamptz not null default now()
);
create table if not exists prep.fb_insights_runs (
  id      bigint generated always as identity primary key,
  ran_at  timestamptz not null default now(),
  days    int not null,
  posts   int not null,
  errors  jsonb not null default '{}'        -- metric ที่ Facebook ปฏิเสธ (สิทธิ์ไม่พอ/ถูกเลิกใช้) เพื่อดูว่า token ขาดอะไร
);
alter table prep.fb_page_daily enable row level security;
alter table prep.fb_post_stats enable row level security;
alter table prep.fb_insights_runs enable row level security;
revoke all on prep.fb_page_daily, prep.fb_post_stats, prep.fb_insights_runs from public, anon, authenticated;

create or replace function public.prep_fb_save_insights(p_page jsonb, p_posts jsonb, p_errors jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into prep.fb_page_daily as t (day, metrics, fetched_at)
  select (r->>'day')::date, coalesce(r->'metrics', '{}'), now()
    from jsonb_array_elements(coalesce(p_page, '[]')) r
   where r->>'day' ~ '^\d{4}-\d{2}-\d{2}$'
  on conflict (day) do update set metrics = t.metrics || excluded.metrics, fetched_at = now();

  insert into prep.fb_post_stats as t (fb_post_id, created_time, message, permalink, stats, fetched_at)
  select r->>'fb_post_id', (r->>'created_time')::timestamptz, left(r->>'message', 2000), r->>'permalink',
         coalesce(r->'stats', '{}'), now()
    from jsonb_array_elements(coalesce(p_posts, '[]')) r
   where coalesce(r->>'fb_post_id', '') <> ''
  on conflict (fb_post_id) do update
     set stats = excluded.stats, message = excluded.message, permalink = excluded.permalink, fetched_at = now();

  insert into prep.fb_insights_runs (days, posts, errors)
  values (jsonb_array_length(coalesce(p_page, '[]')), jsonb_array_length(coalesce(p_posts, '[]')), coalesce(p_errors, '{}'));
  delete from prep.fb_insights_runs where ran_at < now() - interval '60 days';
end $$;
revoke execute on function public.prep_fb_save_insights(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.prep_fb_save_insights(jsonb, jsonb, jsonb) to service_role;

-- cron ทุกคืน 23:40 น. (16:40 UTC) ไม่ขึ้นกับสวิตช์โพสต์อัตโนมัติ เพราะเป็นการอ่านอย่างเดียว
create or replace function prep.fb_insights_tick() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://diprxrkddsqmzzihjjwi.supabase.co/functions/v1/prep-fb-agent',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'fb_cron_secret')),
    body := '{"action":"insights","days":3}'::jsonb,
    timeout_milliseconds := 120000);
end $$;
revoke execute on function prep.fb_insights_tick() from public;

select cron.schedule('prep-fb-insights', '40 16 * * *', 'select prep.fb_insights_tick()');
