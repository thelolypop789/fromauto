-- แชทบอท Messenger ของเพจ Facebook (prep-line-bot รับ webhook ของ Meta ด้วย): ใช้ session / คิวรวบข้อความ / log
-- ชุดเดียวกับ LINE โดยเก็บผู้ใช้ Messenger เป็น 'fb:<PSID>' ในคอลัมน์ line_user เดิม (ไม่ต้องสร้างตารางซ้ำ)
-- chat_log ของ Messenger ใช้ channel = 'messenger' → สรุปรายวัน/หน้าแชทลูกค้าแยกช่องทางได้
-- Additive: ขยาย check constraint + แทนที่ฟังก์ชันเดิม 3 ตัว (สิทธิ์เดิมคงอยู่: service_role / admin เท่านั้น)

alter table prep.line_chats drop constraint line_chats_line_user_id_check;
alter table prep.line_chats add constraint line_chats_line_user_id_check
  check (line_user_id ~ '^(U[0-9a-f]{32}|fb:[0-9]{5,32})$');
alter table prep.line_pending drop constraint line_pending_line_user_check;
alter table prep.line_pending add constraint line_pending_line_user_check
  check (line_user ~ '^(U[0-9a-f]{32}|fb:[0-9]{5,32})$');

alter table prep.chat_log drop constraint chat_log_line_user_check;
alter table prep.chat_log add constraint chat_log_line_user_check
  check (line_user ~ '^(U[0-9a-f]{32}|fb:[0-9]{5,32})$');
alter table prep.chat_log drop constraint chat_log_channel_check;
alter table prep.chat_log add constraint chat_log_channel_check check (channel in ('line', 'app', 'messenger'));
alter table prep.chat_log drop constraint chat_log_check;
alter table prep.chat_log add constraint chat_log_check
  check ((channel in ('line', 'messenger')) = (line_user is not null) and (channel = 'app') = (user_id is not null)
         and (channel = 'messenger') = coalesce(line_user like 'fb:%', false));

create or replace function public.prep_line_session_save(p_user text, p_turns jsonb, p_handoff boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare h jsonb; t jsonb := prep.chat_turns(p_turns);
begin
  select case when last_at > now() - interval '30 minutes' then history else '[]'::jsonb end into h
    from prep.line_chats where line_user_id = p_user;
  h := prep.chat_keep12(coalesce(h, '[]'::jsonb) || t);
  insert into prep.line_chats (line_user_id, history, last_at, handoff_until)
  values (p_user, h, now(), case when p_handoff then now() + interval '2 hours' end)
  on conflict (line_user_id) do update
    set history = excluded.history, last_at = now(),
        handoff_until = case when p_handoff then excluded.handoff_until else prep.line_chats.handoff_until end;
  insert into prep.chat_log (channel, line_user, role, content, src)
  select case when p_user like 'fb:%' then 'messenger' else 'line' end, p_user, e->>'role', e->>'content', e->>'src'
    from jsonb_array_elements(t) e;
  delete from prep.line_chats where last_at < now() - interval '30 days';
end $$;

create or replace function public.prep_chat_day(p_day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a timestamptz := p_day::timestamp at time zone 'Asia/Bangkok'; b timestamptz := a + interval '1 day'; r jsonb;
begin
  delete from prep.chat_log where created_at < now() - interval '90 days';
  select jsonb_build_object(
    'stats', jsonb_build_object(
      'conversations', count(distinct coalesce(line_user, user_id::text)),
      'line_conversations', count(distinct line_user) filter (where channel = 'line'),
      'messenger_conversations', count(distinct line_user) filter (where channel = 'messenger'),
      'app_conversations', count(distinct user_id),
      'messages', count(*) filter (where role = 'user'),
      'ai', count(*) filter (where src = 'ai'),
      'preset', count(*) filter (where src like 'preset:%'),
      'handoff', count(*) filter (where src = 'handoff' or src = 'preset:admin'),
      'fallback', count(*) filter (where src = 'fallback'),
      'slip', count(*) filter (where src = 'slip')),
    'conversations', coalesce((
      select jsonb_agg(c order by c->>'first') from (
        select jsonb_build_object('channel', min(channel), 'first', min(created_at),
                 'turns', jsonb_agg(jsonb_build_object('role', role, 'content', left(content, 800), 'src', src) order by id)) c
          from prep.chat_log where created_at >= a and created_at < b
         group by coalesce(line_user, user_id::text)) x), '[]'::jsonb))
    into r
    from prep.chat_log where created_at >= a and created_at < b;
  return r;
end $$;

create or replace function public.prep_admin_chat_day(p_day date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a timestamptz := p_day::timestamp at time zone 'Asia/Bangkok'; b timestamptz := a + interval '1 day';
begin
  perform prep.require_admin();
  return coalesce((
    select jsonb_agg(c order by c->>'last' desc) from (
      select jsonb_build_object(
               'channel', min(l.channel),
               'who', coalesce(min(u.email),
                               case when min(l.channel) = 'messenger' then 'Messenger …' || right(min(l.line_user), 6)
                                    else 'LINE ' || left(min(l.line_user), 9) || '…' end),
               'last', max(l.created_at),
               'turns', jsonb_agg(jsonb_build_object('role', l.role, 'content', l.content, 'src', l.src, 'at', l.created_at) order by l.id)) c
        from prep.chat_log l left join auth.users u on u.id = l.user_id
       where l.created_at >= a and l.created_at < b
       group by coalesce(l.line_user, l.user_id::text)) x), '[]'::jsonb);
end $$;
