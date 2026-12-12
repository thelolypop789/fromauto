-- การเรียนรู้ (แอดมิน): connection ใหม่ยังช้า 4–7 วินาที เพราะ prep.item_suspect (SQL + SET search_path)
-- inline ไม่ได้ ถูกเรียกทีละข้อ ~14k ครั้ง — เขียนเงื่อนไขเดียวกันในบรรทัดแทน (ไม่แตะ item_suspect เดิม)

create or replace function prep.admin_learning(p_days integer, p_track text)
 returns jsonb
 language sql
 stable
 set search_path to ''
as $function$
with rng as materialized (select prep.today() - (least(greatest(coalesce(p_days, 30), 7), 180) - 1) as c0, prep.today() as c1),
-- ผู้ใช้ในสายที่เลือก (null = ทุกคน) — กรองเป็นชุดเดียว แทนเรียก in_track ทีละแถว
tu as materialized (select p.user_id from prep.profiles p where p.track = p_track),
rd as materialized (select r.user_id, r.day, r.overall, r.a, r.b from prep.readiness_daily r, rng
        where r.day > least(rng.c0 - 1, rng.c1 - 84)
          and (p_track is null or r.user_id in (select user_id from tu))),
lr as (select distinct on (r.user_id) r.user_id, r.overall, r.a as ra, r.b as rb from rd r, rng
        where r.day between rng.c0 and rng.c1 order by r.user_id, r.day desc),
wk as (select date_trunc('week', r.day)::date as w, r.user_id, (array_agg(r.a order by r.day desc))[1] as ra, (array_agg(r.b order by r.day desc))[1] as rb
         from rd r, rng where r.day > rng.c1 - 84 group by 1, 2),
mk as (select round(100.0 * m.score / nullif(cardinality(m.question_ids), 0)) as pct from prep.mock_attempts m, rng
        where m.submitted_at is not null and m.score is not null
          and (m.submitted_at at time zone 'Asia/Bangkok')::date between rng.c0 and rng.c1
          and (p_track is null or m.user_id in (select user_id from tu))),
qs as materialized (select q.id, q.topic, q.status, s.n, s.correct,
              -- = prep.item_suspect(...) is not null แต่เขียนในบรรทัด (ฟังก์ชันนั้น inline ไม่ได้ → เรียก ~14k ครั้ง)
              (q.status = 'approved' and coalesce(s.n, 0) >= 15 and s.choice_counts is not null
               and not exists (select 1 from prep.item_checks c where c.question_id = q.id and s.n < c.n_at * 1.5)
               and coalesce((select x.top is not null and (x.top > x.key or coalesce(s.correct, 0) < s.n * 0.25)
                      from (select coalesce(s.choice_counts[q.answer + 1], 0) as key,
                                   (select max(v) from unnest(s.choice_counts) with ordinality u(v, i) where i <> q.answer + 1) as top) x), false)) as sus
         from prep.questions q join prep.question_stats s on s.question_id = q.id),
tp as (select qs.topic, t.name, sum(qs.n) as n, sum(qs.correct) as c, count(*) filter (where qs.sus) as sus
         from qs join prep.topics t on t.code = qs.topic
        where qs.status = 'approved' group by 1, 2 having sum(qs.n) >= 100),
quota as (select mq.topic, sum(mq.n) as slots from prep.mock_quota mq
           where mq.track = coalesce(p_track, 'obec') and mq.topic <> '*MAJOR*' group by 1),
thin as (select qu.topic, t.name, qu.slots, (select count(*) from prep.questions q where q.topic = qu.topic and q.status = 'approved') as have
           from quota qu join prep.topics t on t.code = qu.topic),
rv as (select count(*) filter (where rs.due_on <= rng.c1) as due,
              count(*) filter (where rs.due_on < rng.c1 - 7) as overdue7,
              count(distinct rs.user_id) filter (where rs.due_on <= rng.c1) as users_due
         from prep.review_schedule rs, rng
        where rs.due_on <= rng.c1 and (p_track is null or rs.user_id in (select user_id from tu)))
select jsonb_build_object(
  'ready', (select jsonb_build_object('n', count(*), 'pass', count(*) filter (where ra >= 60 and rb >= 60),
             'pass_a', count(*) filter (where ra >= 60), 'pass_b', count(*) filter (where rb >= 60),
             'buckets', (select jsonb_agg((select count(*) from lr l2 where least(floor(l2.overall / 10), 9) = b) order by b) from generate_series(0, 9) b)) from lr),
  'ready_weeks', coalesce((select jsonb_agg(jsonb_build_object('w', w, 'n', n, 'pass', pass) order by w) from (
                   select w, count(*) as n, count(*) filter (where ra >= 60 and rb >= 60) as pass from wk group by w) x), '[]'::jsonb),
  'mock', (select jsonb_build_object('n', count(*), 'pass', count(*) filter (where pct >= 60),
            'buckets', (select jsonb_agg((select count(*) from mk m2 where least(floor(m2.pct / 10), 9) = b) order by b) from generate_series(0, 9) b)) from mk),
  'curve', coalesce((select c.data from prep.admin_curve_cache c where c.track = coalesce(p_track, '')), '[]'::jsonb),
  'curve_at', (select c.computed_at from prep.admin_curve_cache c where c.track = coalesce(p_track, '')),
  'review', (select jsonb_build_object('due', due, 'overdue7', overdue7, 'users_due', users_due,
     'users_reviewed', (select count(distinct a.user_id) from prep.attempts a join prep.sets s on s.id = a.set_id, rng
                         where s.kind = 'review_due' and (a.started_at at time zone 'Asia/Bangkok')::date between rng.c0 and rng.c1
                           and (p_track is null or a.user_id in (select user_id from tu)))) from rv),
  'hard', coalesce((select jsonb_agg(jsonb_build_object('topic', topic, 'name', name, 'n', n, 'pct', round(100.0 * c / n), 'suspect', sus) order by 1.0 * c / n)
                      from (select * from tp order by 1.0 * c / n limit 10) h), '[]'::jsonb),
  'bank', jsonb_build_object(
     'unseen', (select count(*) from prep.questions q left join prep.question_stats s on s.question_id = q.id
                 where q.status = 'approved' and coalesce(s.n, 0) = 0),
     'suspect', (select count(*) from qs where qs.sus),
     'thin', coalesce((select jsonb_agg(jsonb_build_object('topic', topic, 'name', name, 'slots', slots, 'have', have) order by 1.0 * have / slots)
                         from (select * from thin where have < 10 * slots order by 1.0 * have / slots limit 12) t), '[]'::jsonb)))
$function$;
