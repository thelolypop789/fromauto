-- เป้าจำนวนข้อรายวิชาสำหรับตัวสร้างข้อสอบ (prep-gen-questions) + คำสั่งเพิ่มเติมรายวิชา
-- เดิม gen_goal = 3 × จำนวนข้อสอบจำลอง (~300 ข้อต่อวิชาเอก) — เอกที่คนใช้/จ่ายเยอะต้องการมากกว่านั้น
-- เจ้าของสั่ง 9 ธ.ค. 69 จากข้อมูลผู้ใช้สาย สอศ.: ELEC (จ่าย 13 คน มีคนทำครบคลัง) / BIZIT (ผู้ใช้มากสุด) → 400,
-- ELN (คลัง 100 = สอบจำลองได้ชุดเดิมทุกครั้ง) / CONS (100 ข้อ ตอบถูก 91% ง่ายไป) → 250
-- ข้อที่สร้างของ 4 วิชานี้เข้าคิว "ข้อสอบรอตรวจ" ทุกข้อ (review_topics)

create table if not exists prep.gen_targets (
  topic  text primary key references prep.topics(code),
  target int  not null check (target between 20 and 2000),
  hint   text,                       -- คำสั่งเพิ่มเติมในพรอมต์ เช่น ให้ยากขึ้น
  updated_at timestamptz not null default now()
);
alter table prep.gen_targets enable row level security;
revoke all on prep.gen_targets from anon, authenticated;

create or replace function prep.gen_goal(p_subtopic text)
returns integer language sql stable set search_path to '' as $$
  select (round(coalesce((select g.target from prep.gen_targets g where g.topic = s.topic),
                         3 * greatest(coalesce((select max(m.n) from prep.mock_quota m where m.topic = s.topic), 100), 20))
                * s.weight::numeric / (select sum(w.weight) from prep.subtopics w where w.topic = s.topic)))::int
    from prep.subtopics s where s.code = p_subtopic
$$;

create or replace function public.prep_gen_work(p_subtopic text, p_force boolean default false)
returns jsonb language plpgsql stable security definer set search_path to '' as $function$
declare s prep.subtopics; g prep.gen_settings; t prep.topics; have int; goal int;
begin
  select * into s from prep.subtopics where code = p_subtopic;
  if not found then return null; end if;
  select * into g from prep.gen_settings where id = 1;
  if not p_force and not (g.enabled and s.topic = any (g.topics)) then return null; end if;
  select * into t from prep.topics where code = s.topic;
  select count(*) into have from prep.questions q where q.subtopic = s.code and q.status in ('approved', 'review');
  goal := prep.gen_goal(s.code);
  return jsonb_build_object(
    'subtopic', s.code, 'topic', s.topic, 'major', t.name, 'grp', t.grp, 'track', coalesce(t.track, 'obec'),
    'name', s.name, 'kind', s.kind, 'keywords', s.keywords, 'need', greatest(goal - have, 0),
    'hint', (select x.hint from prep.gen_targets x where x.topic = s.topic),
    'stems', coalesce((select jsonb_agg(left(regexp_replace(q.stem, '\s+', ' ', 'g'), 90))
                         from (select stem from prep.questions where subtopic = s.code and status in ('approved', 'review')
                                order by id desc limit 60) q), '[]'::jsonb),
    'sibling_names', coalesce((select jsonb_agg(o.name order by o.sort) from prep.subtopics o where o.topic = s.topic and o.code <> s.code), '[]'::jsonb));
end $function$;

insert into prep.gen_targets (topic, target, hint) values
  ('B3-V-ELEC', 400, null),
  ('B3-V-BIZIT', 400, null),
  ('B3-V-ELN', 250, null),
  ('B3-V-CONS', 250, 'ข้อสอบเดิมของวิชานี้ง่ายเกินไป (ผู้ใช้ตอบถูกราว 90%) ชุดนี้ให้อย่างน้อย 70% เป็นระดับประยุกต์/คำนวณหรือวิเคราะห์ ใช้สถานการณ์หน้างานก่อสร้างจริงที่ต้องคิดหลายขั้น ตัวลวงต้องเป็นความเข้าใจผิดที่พบบ่อยของช่าง')
on conflict (topic) do update set target = excluded.target, hint = excluded.hint, updated_at = now();

update prep.gen_settings set
  topics = array['B3-V-ELEC', 'B3-V-BIZIT', 'B3-V-ELN', 'B3-V-CONS'],
  review_topics = (select array_agg(distinct x order by x) from unnest(review_topics || array['B3-V-ELN', 'B3-V-CONS']) x),
  enabled = true, updated_at = now()
where id = 1;
