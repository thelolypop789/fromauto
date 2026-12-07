-- สถิติ Reels: เก็บรวมใน prep.fb_post_stats แยกด้วย kind ('post' | 'reel'); fb_post_id ของ reel = video id
alter table prep.fb_post_stats add column if not exists kind text not null default 'post';

create or replace function public.prep_fb_save_insights(p_page jsonb, p_posts jsonb, p_errors jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into prep.fb_page_daily as t (day, metrics, fetched_at)
  select (r->>'day')::date, coalesce(r->'metrics', '{}'), now()
    from jsonb_array_elements(coalesce(p_page, '[]')) r
   where r->>'day' ~ '^\d{4}-\d{2}-\d{2}$'
  on conflict (day) do update set metrics = t.metrics || excluded.metrics, fetched_at = now();

  insert into prep.fb_post_stats as t (fb_post_id, kind, created_time, message, permalink, stats, fetched_at)
  select r->>'fb_post_id', case when r->>'kind' = 'reel' then 'reel' else 'post' end,
         (r->>'created_time')::timestamptz, left(r->>'message', 2000), r->>'permalink', coalesce(r->'stats', '{}'), now()
    from jsonb_array_elements(coalesce(p_posts, '[]')) r
   where coalesce(r->>'fb_post_id', '') <> ''
  on conflict (fb_post_id) do update
     set kind = excluded.kind, stats = excluded.stats, message = excluded.message, permalink = excluded.permalink, fetched_at = now();

  insert into prep.fb_insights_runs (days, posts, errors)
  values (jsonb_array_length(coalesce(p_page, '[]')), jsonb_array_length(coalesce(p_posts, '[]')), coalesce(p_errors, '{}'));
  delete from prep.fb_insights_runs where ran_at < now() - interval '60 days';
end $$;
revoke execute on function public.prep_fb_save_insights(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.prep_fb_save_insights(jsonb, jsonb, jsonb) to service_role;
