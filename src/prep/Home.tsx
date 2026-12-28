import { useEffect, useState } from "react";
import { GROUPS, PASS_PCT, rpc, sectionsFor, thaiError, type Dashboard, type Me, type Profile, type ReviewCounts, type SetSummary } from "./api";
import MajorPicker from "./MajorPicker";
import type { Preset } from "./CreateSet";
import { IconCheck, IconCrown, IconPlus } from "./icons";
import InstallBanner from "./InstallBanner";
import PushCard from "./PushCard";
import InstallSheet from "./InstallSheet";
import Announcement from "./Announcement";
import { setAppBadge, useAutoInstallSheet } from "./pwa";
import ExpiryBanner from "./ExpiryBanner";
import StudyPlan, { LineCard } from "./StudyPlan";
import Mascot from "./Mascot";
import LevelCard from "./LevelCard";
import Readiness from "./Readiness";
import Skeleton from "./Skeleton";
import ExamFollowup from "./ExamFollowup";
import QuickPoll from "./QuickPoll";
import PromoNotice from "./PromoNotice";

const SHOW_SETS = 4;   // ชุดล่าสุดที่โชว์ก่อนกด "ดูทั้งหมด" (รายการเรียงใหม่สุดก่อน)

type Props = {
  me: Me;
  profile: Profile;
  onMajor: (code: string, name: string) => void;
  onProfile?: (p: Profile) => void;
  onCreate: (preset?: Preset) => void;
  onStart: (setId: string, mode: "full" | "wrong") => void;
  onReview: (kind: "due" | "wrong") => void;
  onDaily: () => void;
  onMock: () => void;
  onPast: () => void;
  onCalendar: () => void;
  onUpgrade: () => void;
  onStats: () => void;
  onBoard: () => void;
  onTarot: () => void;
  onPlans?: () => void;
  joined?: string;   // account creation time: notices about past problems skip newer accounts
};

export default function Home({ me, profile, onMajor, onProfile, onCreate, onStart, onReview, onDaily, onMock, onPast, onCalendar, onUpgrade, onStats, onBoard, onTarot, onPlans, joined }: Props) {
  const [picking, setPicking] = useState(false);
  const [allSets, setAllSets] = useState(false);
  const [sets, setSets] = useState<SetSummary[] | null>(null);
  const [error, setError] = useState("");
  const [dash, setDash] = useState<Dashboard | null>(null);
  const [counts, setCounts] = useState<ReviewCounts | null>(null);

  useEffect(() => {
    rpc<SetSummary[]>("prep_list_sets").then(setSets).catch(e => setError(thaiError(e)));
    rpc<ReviewCounts>("prep_review_counts").then(c => { setCounts(c); setAppBadge(c.due); }).catch(() => { /* tiles show without counts */ });
    rpc<Dashboard>("prep_dashboard").then(setDash).catch(() => { /* explorer just shows without progress */ });
  }, []);

  const installSheet = useAutoInstallSheet();
  const canCreate = me.plan === "paid" || me.free_sets_used < me.free_sets_limit;

  const freeLeft = Math.max(0, me.free_sets_limit - me.free_sets_used);
  const SECTIONS = sectionsFor(profile.track);
  const majorAvail = (profile.major && dash?.topics.find(t => t.code === profile.major)?.available) || 0;
  const cleared = sets?.filter(s => s.cleared_at).length ?? 0;
  const resume = sets?.find(s => s.open_round);   // the list comes newest first
  const streak = dash?.streak ?? 0;
  const greeting = me.answered_today === 0
    ? <>สวัสดี! วันนี้ยังไม่ได้ซ้อมเลย <button className="pp-link" onClick={onDaily}>ลองข้อสอบประจำวันสัก 10 ข้อ</button> กันไหม</>
    : [3, 7, 14, 30, 60, 100].includes(streak) && me.answered_today > 0
      ? <>ซ้อมต่อเนื่อง <b>{streak} วัน</b> แล้ว ไฟลุกโชนเลย 🔥</>
      : me.answered_today >= 100
        ? <>วันนี้ทำไปแล้ว <b>{me.answered_today.toLocaleString()} ข้อ</b> เก่งมาก พักสายตาบ้างนะ</>
        : null;

  return (
    <>
      <ExpiryBanner me={me} onRenew={onUpgrade} />
      <InstallBanner />
      <PushCard where="home" />
      {installSheet.open && <InstallSheet onClose={() => installSheet.setOpen(false)} />}
      <Announcement track={profile.track} joined={joined} lifetimeOwner={(me.packages ?? []).some(p => p.package === "ALL" && !p.expires_at)} />
      <ExamFollowup />
      <QuickPoll />
      {me.plan !== "paid" && <PromoNotice onUpgrade={onUpgrade} />}

      {/* Order: what to do today first, then where you stand, then everything else. On a wide screen the side column
          (readiness, level, study plan) sits next to the main one; on a phone both columns flow into one (prep.css). */}
      <div className="pp-home">
      <div className="pp-home-main">
      <section className="pp-hero">
        <div className="pp-hero-top">
          <div>
            <div className="pp-hero-lab">วันนี้ทำไปแล้ว</div>
            <div className="pp-big">{me.answered_today.toLocaleString()} <small>ข้อ</small></div>
          </div>
          {canCreate
            ? <button className="pp-btn pp-btn-light" onClick={() => onCreate()}><IconPlus />สร้างชุดใหม่</button>
            : <button className="pp-btn pp-btn-gold" onClick={onUpgrade}><IconCrown size={20} />อัปเกรดเพื่อสร้างชุดใหม่</button>}
        </div>
        {resume?.open_round && (
          <button className="pp-hero-resume" onClick={() => onStart(resume.id, resume.open_round!.mode)}>
            <span>▶ ทำต่อ · <b>{resume.title}</b></span><small>{resume.open_round.answered}/{resume.open_round.total} ข้อ</small>
          </button>
        )}
        <div className="pp-hero-today">
          {/* Spaced review was barely used (8 in 10 due items overdue), and a wrong answer met again a week later is right
              only half the time: when items are due, this is the first thing on the card. One round is at most 30. */}
          <button className={counts && counts.due > 0 ? "hot" : ""} disabled={!counts || counts.due === 0} onClick={() => onReview("due")}>
            <b>ทบทวนวันนี้{counts ? ` · ${counts.due}` : ""}</b>
            <small>{counts && counts.due === 0 ? "ยังไม่มีข้อถึงรอบ" : counts && counts.due > 30 ? "ข้อที่ผิดมา ถึงรอบทวน · รอบละ 30 ข้อ" : "ข้อที่ผิดมา ถึงรอบทวน ช่วยให้จำได้นาน"}</small>
          </button>
          <button onClick={onDaily}><b>ข้อสอบประจำวัน</b><small>วันละเรื่อง 10 ข้อ · ฟรี</small></button>
        </div>
        <div className="pp-hero-stats">
          <div><b>{sets?.length ?? "–"}</b><span>ชุดที่ทำ</span></div>
          <div><b>{sets ? cleared : "–"}</b><span>เคลียร์แล้ว</span></div>
          <div><b>{me.plan === "paid" ? "∞" : freeLeft}</b><span>{me.plan === "paid" ? "สร้างได้" : "ชุดฟรีคงเหลือ"}</span></div>
        </div>
      </section>

      {/* The mascot speaks only when it has something to say: nothing done yet today, or a milestone. */}
      {greeting && (
        <div className="pp-greet">
          <Mascot costume="teacher" mood={me.answered_today === 0 ? "happy" : "cheer"} size={72} />
          <div className="pp-greet-bubble">{greeting}</div>
        </div>
      )}

      <div className="pp-h"><h2>เลือกฝึกตามภาค</h2><span className="pp-muted small">แตะหมวดเพื่อเริ่ม</span></div>
      <div className="pp-explore">
        {(["A", "B"] as const).map(sec => {
          const ts = dash?.topics.filter(t => t.section === sec) ?? [];
          const avail = ts.reduce((s, t) => s + t.available, 0);
          const n = ts.reduce((s, t) => s + t.n, 0), c = ts.reduce((s, t) => s + t.correct, 0);
          const seen = ts.reduce((s, t) => s + t.seen, 0);
          return (
            <section key={sec} className="pp-card pp-sec">
              <div className="pp-sec-head">
                <span className="pp-sec-badge">{SECTIONS[sec].short}</span>
                <div className="pp-sec-t"><b>{SECTIONS[sec].name}</b><span className="pp-muted small">{dash ? `${avail.toLocaleString()} ข้อ · เคยเห็น ${seen}` : "…"}</span></div>
                {n > 0 && (() => { const pct = Math.round(100 * c / n), pass = pct >= PASS_PCT; return (
                  <span className={`pp-pct ${pass ? "ok" : "low"}`} title={`${pass ? "ผ่าน" : "ต่ำกว่า"}เกณฑ์ ${PASS_PCT}%`}>
                    {pct}%<small>{pass ? "ผ่านเกณฑ์" : "ต่ำกว่าเกณฑ์"}</small>
                  </span>); })()}
              </div>
              {SECTIONS[sec].groups.map(g => {
                if (g === "B3") {
                  // วิชาเอก: one row for the user's own major instead of listing every major.
                  const mt = ts.find(t => t.code === profile.major);
                  const avail = mt?.available ?? 0;
                  return (
                    <div key={g} className="pp-major-row">
                      <button className="pp-sec-grp" disabled={!!profile.major && (!canCreate || avail === 0)}
                        onClick={() => (profile.major ? onCreate({ section: "B", topics: [profile.major] }) : setPicking(true))}>
                        <span className="pp-sec-grp-t">
                          {profile.major ? `วิชาเอก${profile.major_name}` : "วิชาเอก"}
                          <small>{!profile.major ? "แตะเพื่อเลือกวิชาเอกของคุณ" : avail > 0 ? `${avail.toLocaleString()} ข้อ` : "กำลังเพิ่มข้อสอบวิชาเอกนี้"}</small>
                        </span>
                        {mt && mt.n > 0 ? <span className="pp-sec-grp-p">{Math.round(100 * mt.correct / mt.n)}%</span>
                          : <span className="pp-sec-grp-p new">{profile.major ? (avail ? "ใหม่" : "เร็วๆ นี้") : "เลือก"}</span>}
                      </button>
                      {profile.major && <button className="pp-link small" onClick={() => setPicking(true)}>เปลี่ยน</button>}
                    </div>
                  );
                }
                const gt = ts.filter(t => t.grp === g && t.available > 0);
                if (dash && !gt.length) return null;
                const gn = gt.reduce((s, t) => s + t.n, 0), gc = gt.reduce((s, t) => s + t.correct, 0);
                return (
                  <button key={g} className="pp-sec-grp" disabled={!canCreate} onClick={() => onCreate({ section: sec, topics: gt.map(t => t.code) })}>
                    <span className="pp-sec-grp-t">{GROUPS[g]}<small>{gt.length} หมวด · {gt.reduce((s, t) => s + t.available, 0)} ข้อ</small></span>
                    {gn > 0 ? <span className="pp-sec-grp-p">{Math.round(100 * gc / gn)}%</span> : <span className="pp-sec-grp-p new">ใหม่</span>}
                  </button>
                );
              })}
              <button className="pp-btn pp-btn-ghost pp-sec-all" disabled={!canCreate} onClick={() => onCreate({ section: sec })}>เลือกหมวดย่อยใน{SECTIONS[sec].short}</button>
            </section>
          );
        })}
      </div>
      {picking && <MajorPicker current={profile.major} track={profile.track} onTrack={onProfile} onClose={() => setPicking(false)} onSaved={onMajor} />}
      {!canCreate && <p className="pp-note">ใช้ชุดฟรีครบแล้ว — ทำซ้ำชุดเดิมด้านล่างได้ไม่จำกัด หรืออัปเกรดเพื่อสร้างชุดใหม่</p>}

      {/* โหมดฝึกอยู่เหนือรายการชุด: คนที่มีหลายชุดเคยต้องเลื่อนผ่านทุกชุดก่อนจะเห็น */}
      <div className="pp-h"><h2>โหมดฝึก</h2><span className="pp-muted small">เลือกแบบที่อยากซ้อม</span></div>
      <div className="pp-quick">
        <button className="pp-quick-tile hot" disabled={!canCreate} onClick={() => onCreate({ mode: "hard" })}>
          <span className="pp-quick-ico" aria-hidden>🔥</span>
          <span className="pp-quick-t"><b>โหมดท้าทาย</b><small>โจทย์สถานการณ์ กฎหมาย วิชาครู และข้อที่คนส่วนใหญ่ตอบผิด</small></span>
          <span className="pp-quick-badge">ใหม่</span>
        </button>
        <button className="pp-quick-tile" onClick={onMock}>
          <span className="pp-quick-ico" aria-hidden>⏱️</span>
          <span className="pp-quick-t"><b>สอบจำลองจับเวลา</b><small>จำนวนข้อและเวลาเท่าสนามสอบ ไม่เฉลยจนกว่าจะส่ง</small></span>
        </button>
        <button className="pp-quick-tile" onClick={onPast}>
          <span className="pp-quick-ico" aria-hidden>📚</span>
          <span className="pp-quick-t"><b>แนวข้อสอบตามปี</b><small>แยกตามสนามสอบและปี กดครั้งเดียวได้ชุดพร้อมทำ</small></span>
        </button>
        <button className="pp-quick-tile" disabled={!counts || counts.wrong === 0} onClick={() => onReview("wrong")}>
          <span className="pp-quick-ico" aria-hidden>🔁</span>
          <span className="pp-quick-t"><b>ทวนข้อผิดทั้งหมด</b><small>{counts && counts.wrong === 0 ? "ไม่มีข้อที่ยังผิดอยู่" : "รวมข้อที่ยังตอบผิดจากทุกชุด"}</small></span>
          {counts && counts.wrong > 0 && <span className="pp-quick-badge count">{counts.wrong.toLocaleString()}</span>}
        </button>
      </div>

      {onPlans && <button className="pp-quick-tile pp-plans-tile" onClick={onPlans}>
        <span className="pp-quick-ico" aria-hidden>📝</span>
        <span className="pp-quick-t"><b>แผนการสอนสำเร็จรูป</b><small>เตรียมสัมภาษณ์ภาค ค · PhenoBL · Active Learning · 5E พร้อมใบงานและแบบประเมิน</small></span>
        <span className="pp-quick-badge">ใหม่</span>
      </button>}

      <button className="pp-tarot-link" onClick={onTarot}>
        <span aria-hidden>🔮</span><span><b>เปิดไพ่ดวงสอบ</b> ไพ่ยิปซี 3 ใบ อดีต ปัจจุบัน อนาคต</span><span aria-hidden>›</span>
      </button>

      {error && <div className="pp-error">{error}</div>}
      {sets === null && !error && <Skeleton kind="grid" n={2} />}

      {sets && sets.length === 0 && (
        <div className="pp-card pp-empty">
          <Mascot mood="wave" size={104} className="pp-empty-mascot" />
          <h3>เริ่มชุดแรกกันเลย</h3>
          {/* ข้อมูล 2 พ.ย. 69: คนที่ทำชุดแรกแล้วหายส่วนใหญ่เริ่มจากภาค ก (หาฝึกฟรีที่อื่นได้) และ 4 ใน 10 ทำชุดแรกไม่จบ
              ส่วนเอกที่ขายได้ดีคือเอกที่คนเริ่มจากวิชาเอกของตัวเอง → ชุดแรกเสนอวิชาเอก 10 ข้อ ทำจบเร็ว แล้วเห็นหน้าผล */}
          {majorAvail > 0 ? (
            <>
              <p className="pp-muted">ลองวิชาเอก{profile.major_name}ก่อน 10 ข้อ ใช้เวลาไม่ถึง 10 นาที เฉลยพร้อมคำอธิบายทุกข้อ</p>
              <button className="pp-btn pp-btn-primary" onClick={() => onCreate({ section: "B", topics: [profile.major!], size: 10 })}>
                <IconPlus />เริ่มวิชาเอก{profile.major_name} 10 ข้อ
              </button>
              <button className="pp-link" onClick={() => onCreate({ size: 10 })}>หรือเลือกหมวดเอง</button>
            </>
          ) : (
            <>
              <p className="pp-muted">เลือกหมวดที่อยากซ้อม ระบบจะจัดข้อสอบให้ ทำซ้ำได้ไม่จำกัดจนกว่าจะถูกครบ</p>
              <button className="pp-btn pp-btn-primary" onClick={() => onCreate({ size: 10 })}><IconPlus />สร้างชุดแรก</button>
            </>
          )}
        </div>
      )}

      {sets && sets.length > 0 && <div className="pp-h"><h2>ชุดฝึกของฉัน</h2><span className="pp-muted small">{sets.length} ชุด</span></div>}
      <div className="pp-sets">
      {sets?.slice(0, allSets ? undefined : SHOW_SETS).map(s => {
        const done = !!s.cleared_at;
        const played = s.rounds > 0;
        return (
          <div key={s.id} className={`pp-card pp-set ${done ? "cleared" : ""}`}>
            <div className="pp-set-head">
              <div>
                <div className="pp-set-title">{s.title}</div>
                <div className="pp-muted pp-set-meta">{s.size} ข้อ · ทำไป {s.rounds} รอบ{s.best_pct != null ? ` · ดีสุด ${Math.round(s.best_pct)}%` : ""}</div>
              </div>
              {done ? <span className="pp-badge ok"><IconCheck size={14} />เคลียร์แล้ว</span>
                : played ? <span className="pp-badge warn">เหลือผิด {s.remaining}</span>
                : <span className="pp-badge">ยังไม่เริ่ม</span>}
            </div>
            {played && (
              <div className="pp-bar"><div style={{ width: `${Math.round(100 * (s.size - s.remaining) / s.size)}%` }} /></div>
            )}
            <div className="pp-set-actions">
              {s.open_round ? (
                <button className="pp-btn pp-btn-primary" onClick={() => onStart(s.id, s.open_round!.mode)}>
                  ทำต่อ ({s.open_round.answered}/{s.open_round.total})
                </button>
              ) : (
                <>
                  {played && !done && s.remaining > 0 && (
                    <button className="pp-btn pp-btn-primary" onClick={() => onStart(s.id, "wrong")}>ทำเฉพาะข้อผิด ({s.remaining})</button>
                  )}
                  <button className={`pp-btn ${played && !done ? "pp-btn-ghost" : "pp-btn-primary"}`} onClick={() => onStart(s.id, "full")}>
                    {played ? "ทำทั้งชุดอีกรอบ" : "เริ่มทำ"}
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })}
      </div>
      {sets && sets.length > SHOW_SETS && (
        <button className="pp-btn pp-btn-ghost pp-sets-more" onClick={() => setAllSets(v => !v)}>
          {allSets ? "ย่อรายการ" : `ดูชุดทั้งหมด (${sets.length})`}
        </button>
      )}

      </div>
      <aside className="pp-home-side">
        <div className="pp-home-ready"><Readiness compact mini onMore={onStats} onPractice={canCreate ? onCreate : undefined} /></div>
        <LevelCard onBoard={onBoard} />
        <StudyPlan answeredToday={me.answered_today} onCalendar={onCalendar} />
        <LineCard />
      </aside>
      </div>

    </>
  );
}
