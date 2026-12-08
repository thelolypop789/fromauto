-- Third exam track: ครูผู้ช่วย กรุงเทพมหานคร ('bkk'), next to สพฐ. ('obec') and สอศ. ('vec').
-- Syllabus: หลักสูตรการสอบแข่งขันฯ ตำแหน่งครูผู้ช่วย กทม. (มติ ก.ก. ครั้งที่ 10/2556, แก้ไขโดยมติ ก.ก. ครั้งที่ 3/2568),
-- แนบท้ายประกาศสำนักงาน ก.ก. 7 ต.ค. 2568 — details and the mapping below: docs/prep-bkk-blueprint.md
--
-- The กทม. exam regroups content: ภาค ก = ความรอบรู้ 75 · ความสามารถทั่วไป 50 · วิชาชีพครู 75,
-- ภาค ข = วิชาการศึกษา 100 · วิชาเอก 100 (ภาค ค not practised). Most topics are shared with สพฐ., but a กทม. user sees
-- several ภาค ข topics (กฎหมายการศึกษา, มาตรฐานวิชาชีพ) inside ภาค ก. So for 'bkk':
--   prep.track_topics   which topics the exam uses, and their section/group as that exam sees them
--   prep.topics_for()   the topic list of an exam (obec/vec: as before = track null or own track)
--   prep.topic_section() the section a package check uses (ภาค ก package covers the กทม. ภาค ก topics)
-- Packages stay the same (ก / ข+เอก / ครบ).

alter table prep.profiles drop constraint if exists profiles_track_check;
alter table prep.profiles add constraint profiles_track_check check (track in ('obec', 'vec', 'bkk'));
alter table prep.topics drop constraint if exists topics_track_check;
alter table prep.topics add constraint topics_track_check check (track in ('obec', 'vec', 'bkk'));
alter table prep.mock_quota drop constraint if exists mock_quota_track_check;
alter table prep.mock_quota add constraint mock_quota_track_check check (track in ('obec', 'vec', 'bkk'));

-- Mock subjects: null track = the สพฐ./สอศ. set (as before); 'bkk' = the กทม. set.
alter table prep.mock_subjects add column if not exists track text check (track in ('bkk'));
alter table prep.mock_subjects add column if not exists free_trial boolean not null default false;
alter table prep.mock_subjects add column if not exists needs_major boolean not null default false;
update prep.mock_subjects set free_trial = true where code = 'A-ENG';
update prep.mock_subjects set needs_major = true where code = 'B-MAJOR';

create table if not exists prep.track_topics (
  track   text not null check (track in ('bkk')),
  topic   text not null references prep.topics(code) on delete cascade,
  section text not null check (section in ('A', 'B')),
  grp     text not null,
  sort    int  not null,
  primary key (track, topic)
);
alter table prep.track_topics enable row level security;   -- read only through the security-definer RPCs

-- New กทม. groups as the app shows them: K1 ความรอบรู้ · K2 ความสามารถทั่วไป · K3 วิชาชีพครู (ภาค ก), B1 วิชาการศึกษา · B3 วิชาเอก (ภาค ข)
insert into prep.topics (code, section, grp, name, sort, track) values
  ('A3-BMA-ADMIN',  'A', 'A3', 'พ.ร.บ.ระเบียบบริหารราชการกรุงเทพมหานคร', 57, 'bkk'),
  ('A3-BMA-CIVIL',  'A', 'A3', 'พ.ร.บ.ระเบียบข้าราชการกรุงเทพมหานครและบุคลากรกรุงเทพมหานคร', 58, 'bkk'),
  ('A3-CULTURE',    'A', 'A3', 'วัฒนธรรมไทยและขนบธรรมเนียมประเพณีท้องถิ่น', 59, 'bkk'),
  ('B1-DISCIPLINE', 'B', 'B1', 'วินัยและการรักษาวินัย', 67, 'bkk'),
  ('B2-BMA-POLICY', 'B', 'B2', 'นโยบายการศึกษาของกรุงเทพมหานคร', 78, 'bkk'),
  ('B2-DISABLED',   'B', 'B2', 'พ.ร.บ.การจัดการศึกษาสำหรับคนพิการ', 79, 'bkk')
on conflict (code) do nothing;

insert into prep.subtopics (code, topic, name, kind, weight, sort, keywords) values
  ('A3-BMA-ADMIN-ORG',     'A3-BMA-ADMIN', 'ฐานะของกรุงเทพมหานครและการจัดระเบียบบริหาร', 'content', 15, 1, 'ราชการส่วนท้องถิ่น นิติบุคคล สภากรุงเทพมหานคร ผู้ว่าราชการกรุงเทพมหานคร'),
  ('A3-BMA-ADMIN-COUNCIL', 'A3-BMA-ADMIN', 'สภากรุงเทพมหานคร', 'content', 25, 2, 'สมาชิกสภากรุงเทพมหานคร ส.ก. การเลือกตั้ง วาระ ประธานสภา สมัยประชุม'),
  ('A3-BMA-ADMIN-GOV',     'A3-BMA-ADMIN', 'ผู้ว่าราชการกรุงเทพมหานครและฝ่ายบริหาร', 'content', 25, 3, 'ผู้ว่าราชการกรุงเทพมหานคร รองผู้ว่า ปลัดกรุงเทพมหานคร การพ้นจากตำแหน่ง'),
  ('A3-BMA-ADMIN-DIST',    'A3-BMA-ADMIN', 'ส่วนราชการ เขต และสภาเขต', 'content', 15, 4, 'สำนักงานเขต ผู้อำนวยการเขต สภาเขต สมาชิกสภาเขต'),
  ('A3-BMA-ADMIN-POWER',   'A3-BMA-ADMIN', 'อำนาจหน้าที่ ข้อบัญญัติ และการกำกับดูแล', 'content', 20, 5, 'อำนาจหน้าที่ ข้อบัญญัติกรุงเทพมหานคร งบประมาณ รัฐมนตรีว่าการกระทรวงมหาดไทย'),
  ('A3-BMA-CIVIL-KK',      'A3-BMA-CIVIL', 'ก.ก. และองค์กรบริหารงานบุคคล', 'content', 35, 1, 'คณะกรรมการข้าราชการกรุงเทพมหานคร อ.ก.ก. สำนักงาน ก.ก.'),
  ('A3-BMA-CIVIL-TYPE',    'A3-BMA-CIVIL', 'ประเภทข้าราชการและบุคลากรกรุงเทพมหานคร', 'content', 30, 2, 'ข้าราชการกรุงเทพมหานครสามัญ ข้าราชการครูและบุคลากรทางการศึกษากรุงเทพมหานคร ลูกจ้าง'),
  ('A3-BMA-CIVIL-HR',      'A3-BMA-CIVIL', 'การบริหารงานบุคคลและวินัย', 'content', 35, 3, 'บรรจุ แต่งตั้ง วินัย อุทธรณ์ ร้องทุกข์'),
  ('A3-CULTURE-FEST',      'A3-CULTURE', 'ประเพณีและเทศกาลไทย', 'content', 35, 1, 'สงกรานต์ ลอยกระทง เข้าพรรษา ทอดกฐิน ประเพณีสี่ภาค'),
  ('A3-CULTURE-BKK',       'A3-CULTURE', 'กรุงเทพมหานครและวัฒนธรรมท้องถิ่น', 'content', 30, 2, 'กรุงรัตนโกสินทร์ เสาชิงช้า ชุมชนเก่า ย่านเก่า'),
  ('A3-CULTURE-ART',       'A3-CULTURE', 'ศิลปวัฒนธรรม ภูมิปัญญา และค่านิยมไทย', 'content', 35, 3, 'มรดกทางวัฒนธรรม ภูมิปัญญาท้องถิ่น มารยาทไทย ยูเนสโก'),
  ('B1-DISCIPLINE-DUTY',   'B1-DISCIPLINE', 'วินัยข้าราชการครู: สิ่งที่ต้องทำและข้อห้าม', 'content', 40, 1, 'วินัยไม่ร้ายแรง วินัยร้ายแรง ข้อห้าม'),
  ('B1-DISCIPLINE-PEN',    'B1-DISCIPLINE', 'โทษทางวินัยและการดำเนินการทางวินัย', 'content', 35, 2, 'ภาคทัณฑ์ ตัดเงินเดือน ลดเงินเดือน ปลดออก ไล่ออก สอบสวน'),
  ('B1-DISCIPLINE-KEEP',   'B1-DISCIPLINE', 'การรักษาวินัย อุทธรณ์ และร้องทุกข์', 'content', 25, 3, 'ผู้บังคับบัญชา เสริมสร้างวินัย อุทธรณ์ ร้องทุกข์'),
  ('B2-BMA-POLICY-EDU',    'B2-BMA-POLICY', 'นโยบายและมาตรการด้านการศึกษาของ กทม.', 'content', 60, 1, 'นโยบาย 9 ดี เรียนดี โรงเรียนสังกัดกรุงเทพมหานคร'),
  ('B2-BMA-POLICY-ORG',    'B2-BMA-POLICY', 'โรงเรียนและหน่วยงานการศึกษาของ กทม.', 'content', 40, 2, 'สำนักการศึกษา สำนักงานเขต โรงเรียนประถม ขยายโอกาส'),
  ('B2-DISABLED-RIGHT',    'B2-DISABLED', 'นิยามและสิทธิทางการศึกษาของคนพิการ', 'content', 35, 1, 'คนพิการ สิทธิ ไม่เสียค่าใช้จ่าย การเรียนร่วม'),
  ('B2-DISABLED-SCHOOL',   'B2-DISABLED', 'หน้าที่สถานศึกษาและแผนการจัดการศึกษาเฉพาะบุคคล', 'content', 35, 2, 'IEP แผนการจัดการศึกษาเฉพาะบุคคล ศูนย์การศึกษาพิเศษ'),
  ('B2-DISABLED-BOARD',    'B2-DISABLED', 'คณะกรรมการและกองทุน', 'content', 30, 3, 'คณะกรรมการส่งเสริมการจัดการศึกษาสำหรับคนพิการ กองทุน')
on conflict (code) do nothing;

-- Topics of the กทม. exam with their place in it. Majors (B3 of สพฐ., and those shared by both) are added by rule in topics_for.
insert into prep.track_topics (track, topic, section, grp, sort) values
  -- ภาค ก · ความรอบรู้ (K1)
  ('bkk', 'A3-NEWS',          'A', 'K1', 101), ('bkk', 'B2-POLICY',       'A', 'K1', 102),
  ('bkk', 'B2-BMA-POLICY',    'A', 'K1', 103), ('bkk', 'A3-CULTURE',      'A', 'K1', 104),
  ('bkk', 'B2-NEA',           'A', 'K1', 105), ('bkk', 'A3-BMA-ADMIN',    'A', 'K1', 106),
  ('bkk', 'A3-BMA-CIVIL',     'A', 'K1', 107), ('bkk', 'B2-COUNCIL',      'A', 'K1', 108),
  ('bkk', 'B2-TEACHERCIVIL',  'A', 'K1', 109), ('bkk', 'B2-CHILD',        'A', 'K1', 110),
  ('bkk', 'B2-DISABLED',      'A', 'K1', 111),
  ('bkk', 'A2-CONV',          'A', 'K1', 112), ('bkk', 'A2-GRAMMAR',      'A', 'K1', 113),
  ('bkk', 'A2-VOCAB',         'A', 'K1', 114), ('bkk', 'A2-READING',      'A', 'K1', 115),
  -- ภาค ก · ความสามารถทั่วไป (K2)
  ('bkk', 'A1-QUANT-SERIES',  'A', 'K2', 121), ('bkk', 'A1-QUANT-PERCENT', 'A', 'K2', 122),
  ('bkk', 'A1-QUANT-RATIO',   'A', 'K2', 123), ('bkk', 'A1-QUANT-WORD',   'A', 'K2', 124),
  ('bkk', 'A1-QUANT-DATA',    'A', 'K2', 125), ('bkk', 'A1-LANG-READ',    'A', 'K2', 126),
  ('bkk', 'A1-LANG-USAGE',    'A', 'K2', 127), ('bkk', 'A1-LOGIC-COND',   'A', 'K2', 128),
  ('bkk', 'A1-LOGIC-SYLLOGISM','A', 'K2', 129), ('bkk', 'A1-LOGIC-ANALOGY', 'A', 'K2', 130),
  -- ภาค ก · วิชาชีพครู (K3)
  ('bkk', 'B1-DISCIPLINE',    'A', 'K3', 141), ('bkk', 'A3-ETHICS',       'A', 'K3', 142),
  ('bkk', 'B1-PROF',          'A', 'K3', 143),
  -- ภาค ข · วิชาการศึกษา (B1)
  ('bkk', 'B1-CURR',          'B', 'B1', 160), ('bkk', 'B1-INSTR',        'B', 'B1', 161),
  ('bkk', 'B1-PSY',           'B', 'B1', 162), ('bkk', 'B1-CLASSMGT',     'B', 'B1', 163),
  ('bkk', 'B1-RESEARCH',      'B', 'B1', 164), ('bkk', 'B1-INNOV',        'B', 'B1', 165),
  ('bkk', 'B1-EVAL',          'B', 'B1', 166)
on conflict (track, topic) do update set section = excluded.section, grp = excluded.grp, sort = excluded.sort;

-- The topics of an exam, with section/grp as that exam groups them.
create or replace function prep.topics_for(p_track text) returns setof prep.topics
language sql stable set search_path = '' as $$
  select t.code, t.section, t.grp, t.name, t.sort, t.track
    from prep.topics t
   where coalesce(p_track, 'obec') <> 'bkk' and (t.track is null or t.track = coalesce(p_track, 'obec'))
  union all
  select t.code, coalesce(x.section, t.section), coalesce(x.grp, t.grp), t.name, coalesce(x.sort, t.sort), t.track
    from prep.topics t
    left join prep.track_topics x on x.track = 'bkk' and x.topic = t.code
   where p_track = 'bkk'
     and (x.topic is not null or (t.grp = 'B3' and coalesce(t.track, 'obec') = 'obec'))
$$;
revoke execute on function prep.topics_for(text) from public;

-- Section used for the package check: a กทม. user's ภาค ก package covers B2-NEA etc., which the กทม. exam puts in ภาค ก.
create or replace function prep.topic_section(p_code text, p_track text) returns text
language sql stable set search_path = '' as $$
  select coalesce(x.section, t.section)
    from prep.topics t
    left join prep.track_topics x on x.track = p_track and x.topic = t.code
   where t.code = p_code
$$;
revoke execute on function prep.topic_section(text, text) from public;

create or replace function prep.mock_in_track(p_subject_track text, p_user_track text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p_subject_track, '') = case when p_user_track = 'bkk' then 'bkk' else '' end
$$;
revoke execute on function prep.mock_in_track(text, text) from public;

create or replace function prep.covers(pkgs text[], topics text[]) returns boolean
language sql stable set search_path = '' as $$
  select 'ALL' = any (pkgs) or (
    cardinality(topics) > 0 and not exists (
      select 1 from prep.topics t
       where t.code = any (topics)
         and not (prep.topic_section(t.code, prep.user_track(prep.uid())) = any (pkgs))))
$$;

-- กทม. mock exams. Points = questions (1 point each); the morning of day 1 (3 hours for 125 questions) is split by share.
insert into prep.mock_subjects (code, section, name, questions, minutes, sort, track, free_trial, needs_major) values
  ('BKK-A-GEN',   'A', 'ภาค ก: ความรอบรู้',        75, 108, 11, 'bkk', false, false),
  ('BKK-A-ABIL',  'A', 'ภาค ก: ความสามารถทั่วไป',  50,  72, 12, 'bkk', true,  false),
  ('BKK-A-PROF',  'A', 'ภาค ก: วิชาชีพครู',        75,  90, 13, 'bkk', false, false),
  ('BKK-B-EDU',   'B', 'ภาค ข: วิชาการศึกษา',     100, 120, 14, 'bkk', false, false),
  ('BKK-B-MAJOR', 'B', 'ภาค ข: วิชาเอก',          100, 120, 15, 'bkk', false, true)
on conflict (code) do nothing;

insert into prep.mock_quota (track, subject, topic, n) values
  ('bkk', 'BKK-A-GEN', 'A3-NEWS', 8), ('bkk', 'BKK-A-GEN', 'B2-POLICY', 5), ('bkk', 'BKK-A-GEN', 'B2-BMA-POLICY', 6),
  ('bkk', 'BKK-A-GEN', 'A3-CULTURE', 8), ('bkk', 'BKK-A-GEN', 'B2-NEA', 6), ('bkk', 'BKK-A-GEN', 'A3-BMA-ADMIN', 6),
  ('bkk', 'BKK-A-GEN', 'A3-BMA-CIVIL', 6), ('bkk', 'BKK-A-GEN', 'B2-COUNCIL', 4), ('bkk', 'BKK-A-GEN', 'B2-TEACHERCIVIL', 5),
  ('bkk', 'BKK-A-GEN', 'B2-CHILD', 4), ('bkk', 'BKK-A-GEN', 'B2-DISABLED', 4),
  ('bkk', 'BKK-A-GEN', 'A2-CONV', 3), ('bkk', 'BKK-A-GEN', 'A2-GRAMMAR', 3), ('bkk', 'BKK-A-GEN', 'A2-VOCAB', 3), ('bkk', 'BKK-A-GEN', 'A2-READING', 4),
  ('bkk', 'BKK-A-ABIL', 'A1-QUANT-SERIES', 4), ('bkk', 'BKK-A-ABIL', 'A1-QUANT-PERCENT', 3), ('bkk', 'BKK-A-ABIL', 'A1-QUANT-RATIO', 3),
  ('bkk', 'BKK-A-ABIL', 'A1-QUANT-WORD', 4), ('bkk', 'BKK-A-ABIL', 'A1-QUANT-DATA', 3),
  ('bkk', 'BKK-A-ABIL', 'A1-LANG-READ', 9), ('bkk', 'BKK-A-ABIL', 'A1-LANG-USAGE', 8),
  ('bkk', 'BKK-A-ABIL', 'A1-LOGIC-COND', 6), ('bkk', 'BKK-A-ABIL', 'A1-LOGIC-SYLLOGISM', 5), ('bkk', 'BKK-A-ABIL', 'A1-LOGIC-ANALOGY', 5),
  ('bkk', 'BKK-A-PROF', 'B1-DISCIPLINE', 15), ('bkk', 'BKK-A-PROF', 'A3-ETHICS', 15), ('bkk', 'BKK-A-PROF', 'B1-PROF', 45),
  ('bkk', 'BKK-B-EDU', 'B1-CURR', 13), ('bkk', 'BKK-B-EDU', 'B1-INSTR', 15), ('bkk', 'BKK-B-EDU', 'B1-PSY', 16),
  ('bkk', 'BKK-B-EDU', 'B1-CLASSMGT', 14), ('bkk', 'BKK-B-EDU', 'B1-RESEARCH', 13), ('bkk', 'BKK-B-EDU', 'B1-INNOV', 13),
  ('bkk', 'BKK-B-EDU', 'B1-EVAL', 16),
  ('bkk', 'BKK-B-MAJOR', '*MAJOR*', 100)
on conflict (track, subject, topic) do update set n = excluded.n;

-- ------------------------------------------------------------------------------------------------------------------
-- RPCs that listed topics by "track is null or track = user's track" now use prep.topics_for (same result for สพฐ./สอศ.).
-- Mock RPCs: subjects filtered by track; free trial / major requirement come from the subject row instead of codes.
-- ------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prep_topics()
 RETURNS TABLE(code text, section text, grp text, name text, sort integer, available integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select t.code, t.section, t.grp, t.name, t.sort,
         (select count(*)::int from prep.questions q where q.topic = t.code and q.status = 'approved')
    from prep.topics_for(prep.user_track(prep.uid())) t
   order by t.sort
$function$;

CREATE OR REPLACE FUNCTION public.prep_dashboard()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u     uuid := prep.uid();
  today date := prep.today();
  res   jsonb;
begin
  with days as (
         select day from prep.daily_activity where user_id = u and answered > 0),
       runs as (
         select day, day - (row_number() over (order by day))::int as grp from days),
       streak as (
         select count(*)::int as n from runs
          where grp = (select grp from runs order by day desc limit 1)
            and (select max(day) from days) >= today - 1),
       -- นับครั้งเดียวทุกหมวด (เดิมนับทีละหมวด = อ่านคลังข้อสอบทั้งคลัง ~64 รอบต่อการเปิดหน้าแรก)
       avail as (
         select q.topic, count(*)::int as n from prep.questions q where q.status = 'approved' group by q.topic),
       seen_by_topic as (
         select q.topic, count(*)::int as n from prep.user_question_state s
           join prep.questions q on q.id = s.question_id
          where s.user_id = u group by q.topic)
  select jsonb_build_object(
    'answered_total', coalesce((select sum(answered) from prep.daily_activity where user_id = u), 0),
    'correct_total',  coalesce((select sum(correct)  from prep.daily_activity where user_id = u), 0),
    'seen',           (select count(*) from prep.user_question_state where user_id = u),
    'bank',           (select count(*) from prep.questions where status = 'approved'),
    'stubborn',       (select count(*) from prep.user_question_state where user_id = u and wrong >= 2),
    'still_wrong',    (select count(*) from prep.user_question_state where user_id = u and last_correct = false),
    'streak',         coalesce((select n from streak), 0),
    'sets',           (select count(*) from prep.sets where user_id = u),
    'sets_cleared',   (select count(*) from prep.sets where user_id = u and cleared_at is not null),
    'days', coalesce((
       select jsonb_agg(jsonb_build_object('day', g::date,
                'answered', coalesce(d.answered, 0), 'correct', coalesce(d.correct, 0)) order by g)
       from generate_series(today - 13, today, interval '1 day') g
       left join prep.daily_activity d on d.user_id = u and d.day = g::date), '[]'::jsonb),
    'topics', coalesce((
       select jsonb_agg(jsonb_build_object(
                'code', t.code, 'name', t.name, 'grp', t.grp, 'section', t.section,
                'n', coalesce(ts.n, 0), 'correct', coalesce(ts.correct, 0),
                'available', coalesce(av.n, 0),
                'seen', coalesce(sb.n, 0)
              ) order by t.sort, t.grp, t.code)   -- เดิม order by t.sort: หมวดที่ sort เท่ากันสลับลำดับได้
       from prep.topics_for(prep.user_track(u)) t
       left join prep.user_topic_stats ts on ts.user_id = u and ts.topic = t.code
       left join avail av on av.topic = t.code
       left join seen_by_topic sb on sb.topic = t.code), '[]'::jsonb)
  ) into res;
  return res;
end $function$;

CREATE OR REPLACE FUNCTION public.prep_create_set(p_topics text[], p_size integer, p_mode text DEFAULT 'new'::text, p_title text DEFAULT NULL::text, p_subtopics text[] DEFAULT NULL::text[], p_tag text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u       uuid := prep.uid();
  p       prep.profiles;
  covered boolean;
  maxsize int;
  ids     int[];
  sid     uuid;
  n_sets  int;
  narrowed text[];   -- majors whose questions are limited to the chosen sub-topics
begin
  p := prep.lock_profile(u);                     -- row lock serialises the free quota
  -- Only topics of the user's exam (สพฐ. / สอศ. / กทม.); a set never mixes in another exam's topics.
  p_topics := array(select t.code from prep.topics_for(coalesce(p.track, 'obec')) t where t.code = any (coalesce(p_topics, '{}')));
  if p_topics is null or cardinality(p_topics) = 0 then
    raise exception 'no_topics';
  end if;
  covered := prep.covers(prep.active_packages(u), p_topics);
  maxsize := case when covered then 200 else 40 end;
  if p_size is null or p_size < 5 or p_size > maxsize then
    raise exception 'invalid_size';
  end if;
  if not covered and p.free_sets_used >= 3 + p.free_sets_bonus then
    raise exception 'free_quota_exceeded';
  end if;
  if p_mode not in ('new', 'weak', 'mixed', 'hard') then
    raise exception 'invalid_mode';
  end if;
  select coalesce(array_agg(distinct s.topic), '{}') into narrowed
    from prep.subtopics s where s.code = any (coalesce(p_subtopics, '{}')) and s.topic = any (p_topics);

  select array_agg(x.id) into ids
  from (
    select q.id
    from prep.questions q
    left join prep.user_question_state s on s.user_id = u and s.question_id = q.id
    left join prep.question_stats st on st.question_id = q.id
    where q.status = 'approved' and q.topic = any (p_topics)
      and (q.topic <> all (narrowed) or q.subtopic = any (p_subtopics))
      and (p_tag is null or q.exam_tag like p_tag || '%')
      -- โหมดท้าทาย: โจทย์สถานการณ์ / ระดับวิเคราะห์ / ข้อที่คนตอบถูกไม่ถึงครึ่ง และไม่ใช่ข้อที่ระบบสงสัยว่าเฉลยผิด
      and (p_mode <> 'hard' or (
            (q.level = 'analyze' or q.ref = 'claude-scenario-2026-11' or q.ref like 'claude-news-2026-11%' or (st.n >= 20 and st.correct::numeric / st.n < 0.5))
            and prep.item_suspect(q.id, q.status, q.answer, coalesce(st.n, 0), coalesce(st.correct, 0), st.choice_counts) is null))
    order by
      case p_mode
        when 'new'  then case when s.question_id is null then 0 else 1 end
        when 'hard' then case when s.question_id is null then 0 else 1 end
        when 'weak' then case when s.last_correct = false then 0
                              when s.question_id is null then 1 else 2 end
        else 0
      end,
      case when p_mode = 'weak' then -coalesce(s.wrong, 0) else 0 end,
      random()
    limit p_size
  ) x;

  if ids is null or cardinality(ids) < 5 then
    raise exception 'not_enough_questions';
  end if;

  select count(*) into n_sets from prep.sets where user_id = u;

  insert into prep.sets (user_id, title, topics, question_ids, is_free)
  values (u,
          coalesce(nullif(left(trim(p_title), 80), ''), 'ชุดที่ ' || (n_sets + 1)),
          p_topics, ids, not covered)
  returning id into sid;

  if not covered then
    update prep.profiles set free_sets_used = free_sets_used + 1 where user_id = u;
  end if;

  return sid;
end $function$;

CREATE OR REPLACE FUNCTION public.prep_set_major(p_code text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid := prep.uid(); p prep.profiles;
begin
  p := prep.lock_profile(u);
  if p_code is not null and not exists (
       select 1 from prep.topics_for(p.track) t where t.code = p_code and t.grp = 'B3') then
    raise exception 'invalid_topic';
  end if;
  update prep.profiles set major = p_code where user_id = u;
end $function$;

CREATE OR REPLACE FUNCTION public.prep_set_track(p_track text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid := prep.uid(); p prep.profiles;
begin
  if p_track not in ('obec', 'vec', 'bkk') then raise exception 'invalid_track'; end if;
  p := prep.lock_profile(u);
  update prep.profiles
     set track = p_track, track_chosen_at = now(),
         major = case when exists (select 1 from prep.topics_for(p_track) t where t.code = p.major and t.grp = 'B3')
                      then p.major end
   where user_id = u;
  return public.prep_profile();
end $function$;

CREATE OR REPLACE FUNCTION public.prep_insights()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u     uuid := prep.uid();
  trk   text := prep.user_track(prep.uid());
  today date := prep.today();
  res   jsonb;
begin
  with answered as (
         select a.started_at, a.submitted_at, x.qid, x.ok, x.ord
           from prep.attempts a,
                unnest(a.question_ids, a.correct, a.answers) with ordinality as x(qid, ok, ans, ord)
          where a.user_id = u and x.ans is not null),
       first_try as (
         select distinct on (qid) qid, coalesce(ok, false) as ok, started_at
           from answered order by qid, started_at, ord),
       ft as (
         select f.*, q.level, q.topic, t.grp, t.section,
                case when s.n >= 5 then s.correct::numeric / s.n end as global_p
           from first_try f
           join prep.questions q on q.id = f.qid
           join prep.topics_for(trk) t on t.code = q.topic
           left join prep.question_stats s on s.question_id = f.qid),
       uqs as (
         select s.*, t.section
           from prep.user_question_state s
           join prep.questions q on q.id = s.question_id
           join prep.topics_for(trk) t on t.code = q.topic
          where s.user_id = u),
       bank as (
         select t.section, t.grp, count(*) as available
           from prep.questions q join prep.topics_for(trk) t on t.code = q.topic
          where q.status = 'approved' group by t.section, t.grp),
       rounds as (
         select a.submitted_at, a.mode, a.round_no, st.title,
                cardinality(a.question_ids) as total,
                (select count(*) from unnest(a.correct) c where c) as right_n
           from prep.attempts a join prep.sets st on st.id = a.set_id
          where a.user_id = u and a.submitted_at is not null)
  select jsonb_build_object(
    'sections', coalesce((
      select jsonb_agg(jsonb_build_object(
               'section', b.section,
               'available', b.available,
               'n', (select count(*) from ft where ft.section = b.section),
               'correct', (select count(*) from ft where ft.section = b.section and ft.ok),
               'seen', (select count(*) from uqs where uqs.section = b.section),
               'mastered', (select count(*) from uqs where uqs.section = b.section and uqs.last_correct and uqs.wrong = 0),
               'still_wrong', (select count(*) from uqs where uqs.section = b.section and uqs.last_correct = false))
             order by b.section)
        from (select section, sum(available)::int as available from bank group by section) b), '[]'::jsonb),
    'groups', coalesce((
      select jsonb_agg(jsonb_build_object(
               'grp', b.grp, 'section', b.section, 'available', b.available,
               'n', (select count(*) from ft where ft.grp = b.grp),
               'correct', (select count(*) from ft where ft.grp = b.grp and ft.ok))
             order by b.grp)
        from bank b), '[]'::jsonb),
    'levels', coalesce((
      select jsonb_agg(jsonb_build_object('level', level, 'n', n, 'correct', c) order by
               array_position(array['remember','understand','apply','analyze'], level))
        from (select level, count(*) n, count(*) filter (where ok) c from ft group by level) x), '[]'::jsonb),
    'difficulty', coalesce((
      select jsonb_agg(jsonb_build_object('band', band, 'n', n, 'correct', c) order by
               array_position(array['easy','medium','hard','new'], band))
        from (select case when global_p is null then 'new' when global_p >= .7 then 'easy'
                          when global_p >= .4 then 'medium' else 'hard' end as band,
                     count(*) n, count(*) filter (where ok) c
                from ft group by 1) x), '[]'::jsonb),
    'mastery', jsonb_build_object(
      'seen',        (select count(*) from uqs),
      'mastered',    (select count(*) from uqs where last_correct and wrong = 0),
      'recovered',   (select count(*) from uqs where last_correct and wrong > 0),
      'still_wrong', (select count(*) from uqs where last_correct = false),
      'stubborn',    (select count(*) from uqs where wrong >= 2)),
    'weeks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'week', w::date,
               'answered', coalesce((select sum(answered) from prep.daily_activity d
                                      where d.user_id = u and d.day >= w::date and d.day < w::date + 7), 0),
               'n', (select count(*) from ft where (ft.started_at at time zone 'Asia/Bangkok')::date >= w::date
                                                 and (ft.started_at at time zone 'Asia/Bangkok')::date < w::date + 7),
               'correct', (select count(*) from ft where ft.ok
                                                 and (ft.started_at at time zone 'Asia/Bangkok')::date >= w::date
                                                 and (ft.started_at at time zone 'Asia/Bangkok')::date < w::date + 7))
             order by w)
        from generate_series(date_trunc('week', today::timestamp) - interval '7 weeks',
                             date_trunc('week', today::timestamp), interval '1 week') w), '[]'::jsonb),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object('day', g::date,
               'answered', coalesce(d.answered, 0), 'correct', coalesce(d.correct, 0),
               -- ความแม่นยำครั้งแรกรายวัน (กราฟแนวโน้มเปลี่ยนจากรายสัปดาห์เป็นรายวัน)
               'n', (select count(*) from ft where (ft.started_at at time zone 'Asia/Bangkok')::date = g::date),
               'first_correct', (select count(*) from ft where ft.ok and (ft.started_at at time zone 'Asia/Bangkok')::date = g::date)) order by g)
        from generate_series(today - 29, today, interval '1 day') g
        left join prep.daily_activity d on d.user_id = u and d.day = g::date), '[]'::jsonb),
    'weekdays', coalesce((
      select jsonb_agg(jsonb_build_object('dow', dow, 'answered', a, 'correct', c) order by dow)
        from (select extract(isodow from day)::int as dow, sum(answered)::int a, sum(correct)::int c
                from prep.daily_activity where user_id = u group by 1) x), '[]'::jsonb),
    'hours', coalesce((
      select jsonb_agg(jsonb_build_object('hour', h, 'n', n, 'correct', c) order by h)
        from (select extract(hour from started_at at time zone 'Asia/Bangkok')::int as h,
                     count(*) n, count(*) filter (where ok) c
                from answered group by 1) x), '[]'::jsonb),
    'rounds', coalesce((
      select jsonb_agg(jsonb_build_object('at', submitted_at, 'mode', mode, 'round_no', round_no,
               'title', title, 'total', total, 'correct', right_n) order by submitted_at)
        from (select * from rounds order by submitted_at desc limit 30) r), '[]'::jsonb),
    'round_totals', jsonb_build_object(
      'all',  (select count(*) from rounds),
      'full', (select count(*) from rounds where mode = 'full'),
      'wrong',(select count(*) from rounds where mode = 'wrong')),
    'stubborn_list', coalesce((
      select jsonb_agg(jsonb_build_object('id', q.id, 'topic', t.name, 'stem', left(q.stem, 160),
               'wrong', s.wrong, 'seen', s.seen, 'last_correct', s.last_correct) order by s.wrong desc, s.last_at desc)
        from (select * from prep.user_question_state where user_id = u and wrong >= 1
               order by wrong desc, last_at desc limit 10) s
        join prep.questions q on q.id = s.question_id
        join prep.topics t on t.code = q.topic), '[]'::jsonb)
  ) into res;
  return res;
end $function$;

CREATE OR REPLACE FUNCTION prep.review_ids(u uuid, p_kind text, p_limit integer)
 RETURNS integer[]
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  pkgs text[] := prep.active_packages(u);
  ids  int[];
begin
  if p_kind = 'due' then
    select array_agg(x.id) into ids from (
      select q.id
        from prep.review_schedule rs
        join prep.questions q on q.id = rs.question_id and q.status = 'approved'
        join prep.topics t on t.code = q.topic
       where rs.user_id = u and rs.due_on <= prep.today()
         and ((cardinality(pkgs) > 0 and ('ALL' = any (pkgs) or prep.topic_section(t.code, prep.user_track(u)) = any (pkgs)))
              or (cardinality(pkgs) = 0 and exists (select 1 from prep.sets fs where fs.user_id = u and fs.is_free and q.id = any (fs.question_ids))))
       order by rs.due_on, rs.box desc, q.id
       limit p_limit) x;
  else
    select array_agg(x.id) into ids from (
      select q.id
        from prep.user_question_state s
        join prep.questions q on q.id = s.question_id and q.status = 'approved'
        join prep.topics t on t.code = q.topic
       where s.user_id = u and s.last_correct = false
         and ((cardinality(pkgs) > 0 and ('ALL' = any (pkgs) or prep.topic_section(t.code, prep.user_track(u)) = any (pkgs)))
              or (cardinality(pkgs) = 0 and exists (select 1 from prep.sets fs where fs.user_id = u and fs.is_free and q.id = any (fs.question_ids))))
       order by s.wrong desc, s.last_at desc, q.id
       limit p_limit) x;
  end if;
  return coalesce(ids, '{}');
end $function$;

CREATE OR REPLACE FUNCTION public.prep_mock_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u    uuid := prep.uid();
  p    prep.profiles;
  pkgs text[];
  r    record;
  out  jsonb := '[]'::jsonb;
  av   int;
  reason text;
  acc  text;
  op   prep.mock_attempts;
begin
  p := prep.lock_profile(u);
  pkgs := prep.active_packages(u);
  for r in select id from prep.mock_attempts where user_id = u and submitted_at is null and deadline < now() loop
    perform prep.mock_finalize(r.id);
  end loop;

  for r in select * from prep.mock_subjects m where prep.mock_in_track(m.track, p.track) order by sort loop
    av := prep.mock_available(r.code, p.major, p.track);
    reason := case when r.needs_major and p.major is null then 'no_major'
                   when av < r.questions then 'not_enough_questions' end;
    acc := case when 'ALL' = any (pkgs) or r.section = any (pkgs) then 'pack'
                when r.free_trial and not p.free_mock_used then 'free_trial'
                else 'locked' end;
    select * into op from prep.mock_attempts where user_id = u and subject = r.code and submitted_at is null;
    out := out || jsonb_build_object(
      'code', r.code, 'section', r.section, 'name', r.name, 'questions', r.questions, 'minutes', r.minutes,
      'available', av, 'reason', reason, 'access', acc,
      'best', (select max(score) from prep.mock_attempts where user_id = u and subject = r.code and submitted_at is not null),
      'tries', (select count(*) from prep.mock_attempts where user_id = u and subject = r.code and submitted_at is not null),
      'open', case when op.id is null then null else jsonb_build_object('id', op.id, 'deadline', op.deadline) end);
  end loop;
  return jsonb_build_object('subjects', out, 'server_now', now(), 'track', p.track,
                            'major_name', (select name from prep.topics where code = p.major));
end $function$;

CREATE OR REPLACE FUNCTION public.prep_mock_start(p_subject text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u     uuid := prep.uid();
  p     prep.profiles;
  s     prep.mock_subjects;
  pkgs  text[];
  oid   uuid;
  trial boolean := false;
  ids   int[];
  aid   uuid;
begin
  p := prep.lock_profile(u);
  select * into s from prep.mock_subjects where code = p_subject;
  if s.code is null or not prep.mock_in_track(s.track, p.track) then raise exception 'invalid_subject'; end if;

  select id into oid from prep.mock_attempts where user_id = u and subject = p_subject and submitted_at is null;
  if oid is not null then
    if (select deadline from prep.mock_attempts where id = oid) >= now() then
      return prep.mock_payload(oid);                -- resume
    end if;
    perform prep.mock_finalize(oid);
  end if;

  pkgs := prep.active_packages(u);
  if not ('ALL' = any (pkgs) or s.section = any (pkgs)) then
    if s.free_trial and not p.free_mock_used then trial := true;
    else raise exception 'mock_locked'; end if;
  end if;
  if s.needs_major and p.major is null then raise exception 'no_major'; end if;

  ids := prep.mock_draw(p_subject, p.major, p.track);
  insert into prep.mock_attempts (user_id, subject, question_ids, answers, deadline, free_trial)
  values (u, p_subject, ids, array_fill(null::smallint, array[cardinality(ids)]),
          now() + make_interval(mins => s.minutes), trial)
  returning id into aid;
  if trial then update prep.profiles set free_mock_used = true where user_id = u; end if;
  return prep.mock_payload(aid);
end $function$;

CREATE OR REPLACE FUNCTION public.prep_mock_scorecard()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid := prep.uid();
begin
  return (
    with a as (
      select x.subject, x.score, cardinality(x.question_ids) as total, x.submitted_at,
             round(100.0 * x.score / greatest(cardinality(x.question_ids), 1))::int as pct
        from prep.mock_attempts x
       where x.user_id = u and x.submitted_at is not null and x.score is not null),
    s as (
      select m.code, m.name, m.section, m.questions, m.sort,
             (select max(a.score) from a where a.subject = m.code) as best,
             (select a.score from a where a.subject = m.code order by a.submitted_at desc limit 1) as last,
             (select max(a.submitted_at) from a where a.subject = m.code) as last_at,
             (select count(*) from a where a.subject = m.code) as tries,
             coalesce((select jsonb_agg(h.pct order by h.submitted_at)
                         from (select * from a where a.subject = m.code order by a.submitted_at desc limit 8) h), '[]'::jsonb) as history
        from prep.mock_subjects m where prep.mock_in_track(m.track, prep.user_track(u)))
    select jsonb_build_object('sections', coalesce((
      select jsonb_agg(jsonb_build_object(
               'section', g.section,
               'questions', g.questions,
               'best_sum', g.best_sum,
               'done', g.done, 'subjects_n', g.n,
               'subjects', (select jsonb_agg(jsonb_build_object('code', code, 'name', name, 'questions', questions, 'best', best,
                                                                'last', last, 'last_at', last_at, 'tries', tries, 'history', history)
                                             order by sort)
                              from s where s.section = g.section))
             order by g.section)
        from (select section, sum(questions)::int as questions, coalesce(sum(best), 0)::int as best_sum,
                     count(*) filter (where tries > 0) as done, count(*) as n
                from s group by section) g), '[]'::jsonb)));
end $function$;
