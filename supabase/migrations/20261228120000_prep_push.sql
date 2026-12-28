-- แจ้งเตือนขึ้นหน้าจอโทรศัพท์ (Web Push) ของ /prep
--   prep.push_subs    : เครื่องที่ผู้ใช้กดอนุญาต (1 แถวต่อเครื่อง)
--   prep.push_outbox  : คิวส่ง 1 แถวต่อคน — edge function prep-push ดึงไปส่ง
--   prep.push_campaigns : ข้อความที่แอดมินส่งเอง
-- กุญแจ VAPID สร้างโดย prep-push ครั้งแรก (action init) เก็บใน vault: push_vapid_public / push_vapid_private
create table prep.push_subs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  ua text,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  last_ok_at timestamptz
);
create index push_subs_user on prep.push_subs(user_id);
create table prep.push_campaigns (
  id bigint generated always as identity primary key,
  title text not null, body text not null, url text not null, audience text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  targets int not null default 0
);
create table prep.push_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  campaign_id bigint references prep.push_campaigns(id) on delete cascade,
  title text not null, body text not null, url text not null default '/prep', tag text,
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed')),
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index push_outbox_queued on prep.push_outbox(id) where status = 'queued';
create index push_outbox_campaign on prep.push_outbox(campaign_id);
create index push_outbox_user on prep.push_outbox(user_id);
alter table prep.push_subs enable row level security;
alter table prep.push_campaigns enable row level security;
alter table prep.push_outbox enable row level security;
revoke all on prep.push_subs, prep.push_campaigns, prep.push_outbox from public, anon, authenticated;

-- ปลุก prep-push ให้ส่งคิว (http_post ทำงานหลัง commit)
create function prep.push_kick() returns void language plpgsql security definer set search_path to '' as $$
begin
  perform net.http_post(
    url := 'https://diprxrkddsqmzzihjjwi.supabase.co/functions/v1/prep-push',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-ops-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ops_secret')),
    body := '{"action":"drain"}'::jsonb,
    timeout_milliseconds := 60000);
end $$;

-- เก็บตกรายการที่ปลุกแล้วไม่สำเร็จ; เกิน 1 วันถือว่าเก่าไป ไม่ส่ง; 'sending' ค้าง = ไม่รู้ผล ไม่ส่งซ้ำ
create function prep.push_tick() returns void language plpgsql security definer set search_path to '' as $$
begin
  update prep.push_outbox set status = 'failed', done_at = now()
   where (status = 'queued' and created_at < now() - interval '1 day') or (status = 'sending' and created_at < now() - interval '1 day');
  if exists (select 1 from prep.push_outbox where status = 'queued' and created_at < now() - interval '1 minute') then
    perform prep.push_kick();
  end if;
end $$;
select cron.schedule('prep-push-tick', '*/5 * * * *', 'select prep.push_tick()');

-- ผลตรวจสลิป → แจ้งเจ้าของออเดอร์ (ถ้าเปิดแจ้งเตือนไว้) — ผิดพลาดตรงนี้ต้องไม่ทำให้การอนุมัติล้ม
create function prep.push_order_reviewed() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  begin
    if exists (select 1 from prep.push_subs where user_id = new.user_id) then
      insert into prep.push_outbox (user_id, title, body, url, tag)
      values (new.user_id,
        case when new.status = 'approved' then 'สลิปผ่านแล้ว เปิดสิทธิ์ให้เรียบร้อย' else 'สลิปยังไม่ผ่าน แตะเพื่อดูรายละเอียด' end,
        case when new.status = 'rejected' then left(coalesce(new.admin_note, 'เปิดหน้าซื้อแพ็กเพื่อดูสถานะและส่งใหม่ได้ครับ'), 180)
             when new.package = 'PLAN' then 'แผนการสอนพร้อมโหลดแล้วครับ'
             when new.seats > 1 then 'คีย์ของกลุ่มพร้อมแล้ว แตะเพื่อดูคีย์'
             else 'แพ็กพร้อมใช้งานแล้ว เข้าไปซ้อมได้เลยครับ' end,
        case when new.package = 'PLAN' then '/prep/plans'
             when new.status = 'rejected' or new.seats > 1 then '/prep/buy' else '/prep' end,
        'order-' || new.id);
      perform prep.push_kick();
    end if;
  exception when others then raise warning 'push_order_reviewed: %', sqlerrm;
  end;
  return null;
end $$;
create trigger orders_push_reviewed after update of status on prep.orders for each row
  when (old.status = 'pending' and new.status in ('approved', 'rejected')) execute function prep.push_order_reviewed();

-- ===== ผู้ใช้ =====
create function public.prep_push_key() returns text language sql stable security definer set search_path to '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'push_vapid_public';
$$;

-- endpoint รับเฉพาะบริการ push ของเบราว์เซอร์จริง: เซิร์ฟเวอร์จะยิงไปที่ URL นี้
create function public.prep_push_save(p_endpoint text, p_p256dh text, p_auth text, p_ua text default null)
returns boolean language plpgsql security definer set search_path to '' as $$
declare u uuid := prep.uid();
begin
  if length(coalesce(p_endpoint, '')) > 1000
     or coalesce(p_endpoint, '') !~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)+push\.apple\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)/'
     or coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]{80,100}$' or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]{16,40}$' then
    raise exception 'bad_input';
  end if;
  insert into prep.push_subs (user_id, endpoint, p256dh, auth, ua) values (u, p_endpoint, p_p256dh, p_auth, left(p_ua, 200))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, ua = excluded.ua, seen_at = now();
  delete from prep.push_subs where user_id = u
     and id not in (select id from prep.push_subs where user_id = u order by seen_at desc, id desc limit 10);
  return true;
end $$;

create function public.prep_push_remove(p_endpoint text) returns boolean language plpgsql security definer set search_path to '' as $$
declare u uuid := prep.uid();
begin
  delete from prep.push_subs where endpoint = p_endpoint and user_id = u;
  return found;
end $$;

-- ===== แอดมิน =====
create function prep.push_targets(p_audience text, p_admin uuid) returns setof uuid language sql stable security definer set search_path to '' as $$
  with s as (select distinct user_id from prep.push_subs),
  e as (select s.user_id, x.package, x.expires_at from s join prep.entitlements x on x.user_id = s.user_id
         where x.revoked_at is null and (x.expires_at is null or x.expires_at > now()))
  select s.user_id from s where case p_audience
    when 'me' then s.user_id = p_admin
    when 'all' then true
    when 'free' then not exists (select 1 from e where e.user_id = s.user_id)
    when 'no_lifetime' then not exists (select 1 from e where e.user_id = s.user_id and e.package = 'ALL' and e.expires_at is null)
    when 'expiring' then exists (select 1 from e where e.user_id = s.user_id group by e.user_id
                                  having bool_and(e.expires_at is not null) and max(e.expires_at) < now() + interval '14 days')
    else false end;
$$;

create function public.prep_admin_push_info() returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare a uuid := prep.require_admin();
begin
  return jsonb_build_object(
    'devices', (select count(*) from prep.push_subs),
    'counts', (select jsonb_object_agg(k, (select count(*) from prep.push_targets(k, a))) from unnest(array['me','all','free','no_lifetime','expiring']) k),
    'history', coalesce((select jsonb_agg(to_jsonb(h) order by h.id desc) from (
      select c.id, c.title, c.body, c.url, c.audience, c.created_at, c.targets,
             (select count(*) from prep.push_outbox o where o.campaign_id = c.id and o.status = 'sent') sent,
             (select count(*) from prep.push_outbox o where o.campaign_id = c.id and o.status = 'failed') failed
        from prep.push_campaigns c order by c.id desc limit 20) h), '[]'::jsonb));
end $$;

create function public.prep_admin_push_send(p_title text, p_body text, p_url text, p_audience text) returns int
language plpgsql security definer set search_path to '' as $$
declare a uuid := prep.require_admin(); cid bigint; n int; t text := trim(coalesce(p_title, '')); b text := trim(coalesce(p_body, ''));
begin
  if t = '' or b = '' or length(t) > 80 or length(b) > 240 or coalesce(p_url, '') !~ '^/prep([/?][^\s]*)?$'
     or coalesce(p_audience, '') not in ('me', 'all', 'free', 'no_lifetime', 'expiring') then raise exception 'bad_input'; end if;
  -- กันกดซ้ำ: ข้อความเดียวกัน กลุ่มเดียวกัน ภายใน 10 นาที
  perform pg_advisory_xact_lock(hashtext('prep_push_send'));
  if p_audience <> 'me' and exists (select 1 from prep.push_campaigns where title = t and body = b and audience = p_audience
       and created_at > now() - interval '10 minutes') then raise exception 'push_duplicate'; end if;
  insert into prep.push_campaigns (title, body, url, audience, created_by) values (t, b, p_url, p_audience, a) returning id into cid;
  insert into prep.push_outbox (user_id, campaign_id, title, body, url, tag)
  select x, cid, t, b, p_url, 'c-' || cid from prep.push_targets(p_audience, a) x;
  get diagnostics n = row_count;
  update prep.push_campaigns set targets = n where id = cid;
  if n > 0 then perform prep.push_kick(); end if;
  return n;
end $$;

-- ===== prep-push (service_role เท่านั้น) =====
create function public.prep_push_keys() returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('pub', (select decrypted_secret from vault.decrypted_secrets where name = 'push_vapid_public'),
                            'priv', (select decrypted_secret from vault.decrypted_secrets where name = 'push_vapid_private'));
$$;
create function public.prep_push_keys_init(p_pub text, p_priv text) returns boolean language plpgsql security definer set search_path to '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('prep_push_keys'));
  if exists (select 1 from vault.secrets where name in ('push_vapid_public', 'push_vapid_private')) then return false; end if;
  perform vault.create_secret(p_pub, 'push_vapid_public', 'Web Push public key (prep-push)');
  perform vault.create_secret(p_priv, 'push_vapid_private', 'Web Push private key (prep-push)');
  return true;
end $$;
create function public.prep_push_claim(p_limit int default 100) returns jsonb language plpgsql security definer set search_path to '' as $$
declare r jsonb;
begin
  with c as (select id from prep.push_outbox where status = 'queued' order by id limit least(p_limit, 200) for update skip locked),
  u as (update prep.push_outbox o set status = 'sending' from c where o.id = c.id returning o.*)
  select jsonb_agg(jsonb_build_object('id', u.id, 'title', u.title, 'body', u.body, 'url', u.url, 'tag', u.tag,
    'subs', coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'keys', jsonb_build_object('p256dh', s.p256dh, 'auth', s.auth)))
                        from prep.push_subs s where s.user_id = u.user_id), '[]'::jsonb))) into r from u;
  return coalesce(r, '[]'::jsonb);
end $$;
create function public.prep_push_done(p_sent bigint[], p_failed bigint[], p_ok text[], p_dead text[]) returns void
language plpgsql security definer set search_path to '' as $$
begin
  update prep.push_outbox set status = 'sent', done_at = now() where id = any(p_sent);
  update prep.push_outbox set status = 'failed', done_at = now() where id = any(p_failed);
  update prep.push_subs set last_ok_at = now() where endpoint = any(p_ok);
  delete from prep.push_subs where endpoint = any(p_dead);
end $$;

do $$ declare f text; begin
  foreach f in array array['prep.push_kick()', 'prep.push_tick()', 'prep.push_order_reviewed()', 'prep.push_targets(text, uuid)',
    'public.prep_push_key()', 'public.prep_push_save(text, text, text, text)', 'public.prep_push_remove(text)', 'public.prep_admin_push_info()',
    'public.prep_admin_push_send(text, text, text, text)', 'public.prep_push_keys()', 'public.prep_push_keys_init(text, text)',
    'public.prep_push_claim(int)', 'public.prep_push_done(bigint[], bigint[], text[], text[])'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['public.prep_push_key()', 'public.prep_push_save(text, text, text, text)', 'public.prep_push_remove(text)',
    'public.prep_admin_push_info()', 'public.prep_admin_push_send(text, text, text, text)'] loop
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array['public.prep_push_keys()', 'public.prep_push_keys_init(text, text)', 'public.prep_push_claim(int)',
    'public.prep_push_done(bigint[], bigint[], text[], text[])'] loop
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
