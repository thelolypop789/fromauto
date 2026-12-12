import { useEffect, useMemo, useState, type ReactNode } from "react";
import { GROUPS, PASS_PCT, rpc, type Profile, type Subtopic, type TopicStat } from "./api";
import type { Preset } from "./CreateSet";
import { IconBack, IconBook, IconBulb, IconCompass, IconFeather, IconGlobe, IconMedal, IconNext, IconScale, IconShield, IconTarget, IconX } from "./icons";
import Mascot, { type Costume } from "./Mascot";
import { useBackClose } from "./router";

// ผังทักษะ: every topic of the user's exam as a node, grouped by exam group around the mascot.
// Nothing is locked — the map only shows where the user stands and what to practise next.

const MIN_N = 10;        // first-try answers before a topic's accuracy counts (same as Stats)
const MASTER_PCT = 80;

type State = "ns" | "prog" | "weak" | "pass" | "master";
const STATE_LABEL: Record<State, string> = {
  ns: "ยังไม่เริ่ม", prog: `ยังไม่ถึง ${MIN_N} ข้อ`, weak: "ต่ำกว่าเกณฑ์", pass: "ผ่านเกณฑ์", master: `แม่นยำ ${MASTER_PCT}%+`,
};
const STATE_ORDER: State[] = ["weak", "prog", "ns", "pass", "master"];

const pct = (c: number, n: number) => (n ? Math.round((100 * c) / n) : 0);
function stateOf(c: number, n: number): State {
  if (n === 0) return "ns";
  if (n < MIN_N) return "prog";
  const p = pct(c, n);
  return p >= MASTER_PCT ? "master" : p >= PASS_PCT ? "pass" : "weak";
}

const SHORT: Record<string, string> = {
  A1: "คิดวิเคราะห์", A2: "ภาษาอังกฤษ", A3: "ข้าราชการที่ดี", B1: "วิชาการศึกษา", B2: "กฎหมาย·นโยบาย", B3: "วิชาเอก",
  K1: "ความรอบรู้", K2: "ความสามารถทั่วไป", K3: "วิชาชีพครู",
};
const ICON: Record<string, (p: { size?: number }) => ReactNode> = {
  A1: IconBulb, A2: IconGlobe, A3: IconShield, B1: IconBook, B2: IconScale, B3: IconMedal, K1: IconCompass, K2: IconBulb, K3: IconFeather,
};
const GroupIcon = ({ g, size = 22 }: { g: string; size?: number }) => { const I = ICON[g] ?? IconTarget; return <I size={size} />; };

type Group = { code: string; section: "A" | "B"; topics: TopicStat[]; n: number; c: number; state: State };
type Sections = Record<"A" | "B", { short: string; name: string; groups: string[] }>;

function useWide() {
  const q = "(min-width: 900px)";
  const [wide, setWide] = useState(() => typeof matchMedia === "function" && matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const on = () => setWide(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}

// Progress ring drawn in a 36-unit box; `p` is the share of the ring filled.
function Ring({ p, state, size, children }: { p: number; state: State; size: number; children?: ReactNode }) {
  const r = 15.5, len = 2 * Math.PI * r;
  return (
    <span className={`pp-sk-ring s-${state}`} style={size ? { width: size, height: size } : undefined}>
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r={r} className="trk" />
        {state !== "ns" && <circle cx="18" cy="18" r={r} className="val" strokeDasharray={`${(len * p) / 100} ${len}`} transform="rotate(-90 18 18)" />}
      </svg>
      <span className="in">{children}</span>
    </span>
  );
}

const Chip = ({ s }: { s: State }) => <span className={`pp-sk-chip s-${s}`}><i />{STATE_LABEL[s]}</span>;

type Props = {
  topics: TopicStat[]; sections: Sections; profile?: Profile | null;
  onPractice?: (p: Preset) => void;   // undefined when the user cannot make another set
};

export default function SkillMap({ topics, sections, profile, onPractice }: Props) {
  const wide = useWide();
  const costume: Costume = profile?.track === "vec" ? "vocational" : profile?.track === "bkk" ? "bkk" : "teacher";

  const groups = useMemo(() => {
    const out: Group[] = [];
    for (const sec of ["A", "B"] as const) {
      for (const g of sections[sec].groups) {
        // วิชาเอก: only the user's own major, plus any other major they have already answered.
        const ts = topics.filter(t => t.grp === g && (t.available > 0 || t.n > 0) && (g !== "B3" || t.code === profile?.major || t.n > 0));
        if (!ts.length) continue;
        const n = ts.reduce((s, t) => s + t.n, 0), c = ts.reduce((s, t) => s + t.correct, 0);
        out.push({ code: g, section: sec, topics: ts, n, c, state: stateOf(c, n) });
      }
    }
    return out;
  }, [topics, sections, profile?.major]);

  const all = groups.flatMap(g => g.topics);
  const passed = all.filter(t => { const s = stateOf(t.correct, t.n); return s === "pass" || s === "master"; }).length;

  // Where to start: the weakest measured topic; else one already started; else the unstarted topic with most questions.
  const next = (() => {
    const measured = all.filter(t => stateOf(t.correct, t.n) === "weak").sort((a, b) => a.correct / a.n - b.correct / b.n);
    if (measured[0]) return { t: measured[0], why: `ถูก ${pct(measured[0].correct, measured[0].n)}% ยังต่ำกว่าเกณฑ์ ${PASS_PCT}%` };
    const started = all.filter(t => stateOf(t.correct, t.n) === "prog").sort((a, b) => b.n - a.n);
    if (started[0]) return { t: started[0], why: `ทำอีก ${MIN_N - started[0].n} ข้อ ผลจะเชื่อถือได้` };
    const fresh = all.filter(t => t.n === 0).sort((a, b) => b.available - a.available);
    if (fresh[0]) return { t: fresh[0], why: "ยังไม่เคยทำ มีข้อสอบให้ฝึก " + fresh[0].available.toLocaleString() + " ข้อ" };
    return null;
  })();

  const [sel, setSel] = useState<{ g: string; t?: string } | null>(null);
  const shown = sel ?? (wide && groups[0] ? { g: next?.t.grp ?? groups[0].code } : null);
  const sheetOpen = !wide && !!sel;
  useBackClose(() => setSel(null), sheetOpen);
  useEffect(() => {
    if (!sheetOpen) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setSel(null); };
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [sheetOpen]);

  if (!groups.length) return null;

  // Keystones: ภาค ก on the left half, ภาค ข on the right, each half split evenly between its groups.
  const R = 33;
  const place = (sec: "A" | "B", i: number, k: number) => {
    const a = sec === "A" ? 360 - ((i + 0.5) * 180) / k : ((i + 0.5) * 180) / k;
    const rad = (a * Math.PI) / 180;
    return { a, x: 50 + R * Math.sin(rad), y: 50 - R * Math.cos(rad), slice: 180 / k };
  };
  const pos = new Map<string, ReturnType<typeof place>>();
  for (const sec of ["A", "B"] as const) {
    const gs = groups.filter(g => g.section === sec);
    gs.forEach((g, i) => pos.set(g.code, place(sec, i, gs.length)));
  }

  const panel = shown && groups.find(g => g.code === shown.g);
  const panelBody = panel && (
    <Panel key={panel.code + (shown?.t ?? "")} group={panel} sections={sections} topicCode={shown?.t}
      onTopic={t => setSel({ g: panel.code, t })} onBack={() => setSel({ g: panel.code })}
      onClose={wide ? undefined : () => setSel(null)} onPractice={onPractice} />
  );

  return (
    <div className="pp-sk">
      <div className="pp-sk-main">
        <div className="pp-card pp-sk-map">
          <div className="pp-sk-head">
            <h3>ผังทักษะ</h3>
            <span className="pp-muted small">แตะกลุ่มเพื่อดูทีละหมวด</span>
          </div>

          <div className="pp-sk-secs" aria-hidden="true"><span className="a"><i />{sections.A.short}</span><span className="b">{sections.B.short}<i /></span></div>
          <div className="pp-sk-emblem" role="group" aria-label="ผังทักษะตามกลุ่มวิชา">
            <svg viewBox="0 0 100 100" className="pp-sk-bg" aria-hidden="true">
              <path d="M50 3 A47 47 0 0 0 50 97 Z" className="sec-a" />
              <path d="M50 3 A47 47 0 0 1 50 97 Z" className="sec-b" />
              <circle cx="50" cy="50" r="47" className="rim" />
              <circle cx="50" cy="50" r={R} className="orbit" />
              <line x1="50" y1="3" x2="50" y2="97" className="split" />
              {groups.map(g => { const p = pos.get(g.code)!; return <line key={g.code} x1="50" y1="50" x2={p.x} y2={p.y} className={`spoke s-${g.state}`} />; })}
              {groups.map(g => {
                const p = pos.get(g.code)!, k = g.topics.length, span = Math.min(p.slice - 14, k * 7);
                return g.topics.map((t, i) => {
                  const a = ((p.a - span / 2 + (k === 1 ? span / 2 : (i * span) / (k - 1))) * Math.PI) / 180;
                  return <circle key={t.code} cx={50 + 43.5 * Math.sin(a)} cy={50 - 43.5 * Math.cos(a)} r="1.5" className={`dot s-${stateOf(t.correct, t.n)}`} />;
                });
              })}
            </svg>

            <div className="pp-sk-core">
              <Mascot costume={costume} mood={passed ? "cheer" : "happy"} size={44} motion="still" />
              <b>{passed}<small>/{all.length}</small></b>
              <span>หมวดผ่านเกณฑ์</span>
            </div>

            {groups.map(g => {
              const p = pos.get(g.code)!, on = shown?.g === g.code;
              return (
                <button key={g.code} className={`pp-sk-key${on ? " on" : ""}`} style={{ left: `${p.x}%`, top: `${p.y}%` }}
                  aria-pressed={on} aria-label={`${GROUPS[g.code]}: ${g.n ? `ถูก ${pct(g.c, g.n)}%` : "ยังไม่เริ่ม"}, ${g.topics.length} หมวด`}
                  onClick={() => setSel({ g: g.code })}>
                  <Ring p={pct(g.c, g.n)} state={g.state} size={0}>
                    <GroupIcon g={g.code} />
                    <small>{g.n ? `${pct(g.c, g.n)}%` : "–"}</small>
                  </Ring>
                  <span className="lbl">{SHORT[g.code] ?? GROUPS[g.code]}</span>
                </button>
              );
            })}
          </div>

          <div className="pp-sk-legend">{(["ns", "prog", "weak", "pass", "master"] as State[]).map(s => <Chip key={s} s={s} />)}</div>

          {next && (
            <button className="pp-sk-next" onClick={() => setSel({ g: next.t.grp, t: next.t.code })}>
              <span className="ic"><IconTarget size={20} /></span>
              <span className="tx"><small>ควรฝึกต่อ</small><b>{next.t.name}</b><small className="pp-muted">{next.why}</small></span>
              <IconNext />
            </button>
          )}
        </div>

        <div className="pp-card pp-sk-list">
          <h3>ทุกกลุ่มวิชา</h3>
          {groups.map(g => {
            const count = (s: State) => g.topics.filter(t => stateOf(t.correct, t.n) === s).length;
            const good = count("pass") + count("master");
            return (
              <button key={g.code} className={`pp-sk-row${shown?.g === g.code ? " on" : ""}`} onClick={() => setSel({ g: g.code })}>
                <Ring p={pct(g.c, g.n)} state={g.state} size={44}><GroupIcon g={g.code} size={20} /></Ring>
                <span className="tx">
                  <b>{GROUPS[g.code]}</b>
                  <small className="pp-muted">{sections[g.section].short} · ผ่าน {good}/{g.topics.length} หมวด{count("weak") ? ` · ต่ำกว่าเกณฑ์ ${count("weak")}` : ""}</small>
                </span>
                <span className={`pct s-${g.state}`}>{g.n ? `${pct(g.c, g.n)}%` : "–"}</span>
                <IconNext size={18} />
              </button>
            );
          })}
        </div>
      </div>

      {wide && panelBody && <aside className="pp-card pp-sk-side">{panelBody}</aside>}
      {sheetOpen && panelBody && (
        <div className="pp-modal" role="dialog" aria-modal="true" aria-label={GROUPS[panel.code]} onClick={() => setSel(null)}>
          <div className="pp-modal-box pp-sk-sheet" onClick={e => e.stopPropagation()}>{panelBody}</div>
        </div>
      )}
    </div>
  );
}

type PanelProps = {
  group: Group; sections: Sections; topicCode?: string;
  onTopic: (code: string) => void; onBack: () => void; onClose?: () => void; onPractice?: (p: Preset) => void;
};

function Panel({ group, sections, topicCode, onTopic, onBack, onClose, onPractice }: PanelProps) {
  const t = topicCode ? group.topics.find(x => x.code === topicCode) : undefined;
  const close = onClose && <button className="pp-x" onClick={onClose} aria-label="ปิด"><IconX /></button>;
  if (t) return <TopicDetail t={t} groupName={GROUPS[group.code]} onBack={onBack} close={close} onPractice={onPractice} />;

  const p = pct(group.c, group.n);
  const sorted = [...group.topics].sort((a, b) => STATE_ORDER.indexOf(stateOf(a.correct, a.n)) - STATE_ORDER.indexOf(stateOf(b.correct, b.n)));
  return (
    <div className="pp-sk-panel">
      <div className="pp-sk-ph">
        <Ring p={p} state={group.state} size={52}><GroupIcon g={group.code} /></Ring>
        <div className="tx">
          <small className="pp-muted">{sections[group.section].name}</small>
          <h3>{GROUPS[group.code]}</h3>
        </div>
        {close}
      </div>
      <div className="pp-sk-sum">
        <span><b>{group.n ? `${p}%` : "–"}</b>ถูกตั้งแต่ครั้งแรก</span>
        <span><b>{group.n.toLocaleString()}</b>ข้อที่ทำ</span>
        <span><b>{group.topics.reduce((s, x) => s + x.seen, 0).toLocaleString()}<small>/{group.topics.reduce((s, x) => s + x.available, 0).toLocaleString()}</small></b>เคยเห็น</span>
      </div>
      <p className="pp-muted small">เรียงจากหมวดที่ควรฝึกก่อน</p>
      <div className="pp-sk-topics">
        {sorted.map(x => {
          const s = stateOf(x.correct, x.n);
          return (
            <button key={x.code} className="pp-sk-topic" onClick={() => onTopic(x.code)}>
              <Ring p={pct(x.correct, x.n)} state={s} size={42}><b>{x.n ? pct(x.correct, x.n) : "–"}</b></Ring>
              <span className="tx"><b>{x.name}</b><small className={`st s-${s}`}>{STATE_LABEL[s]}{x.n ? ` · ${x.n} ข้อ` : ""}</small></span>
            </button>
          );
        })}
      </div>
      {onPractice && <button className="pp-btn pp-btn-ghost pp-sk-all" onClick={() => onPractice({ topics: group.topics.map(x => x.code) })}>ฝึกรวมทั้งกลุ่ม</button>}
    </div>
  );
}

function TopicDetail({ t, groupName, onBack, close, onPractice }: { t: TopicStat; groupName: string; onBack: () => void; close: ReactNode; onPractice?: (p: Preset) => void }) {
  const s = stateOf(t.correct, t.n), p = pct(t.correct, t.n);
  const [subs, setSubs] = useState<Subtopic[] | null>(null);
  useEffect(() => {
    if (!t.code.startsWith("B3-")) return;
    let live = true;
    rpc<Subtopic[]>("prep_subtopics", { p_topic: t.code }).then(r => live && setSubs(r)).catch(() => {});
    return () => { live = false; };
  }, [t.code]);

  const hint = s === "ns" ? `ยังไม่เคยทำหมวดนี้ เริ่มสักชุดเพื่อดูว่าอยู่ตรงไหน`
    : s === "prog" ? `ทำอีก ${MIN_N - t.n} ข้อ แล้วเปอร์เซ็นต์จะเชื่อถือได้`
    : s === "weak" ? `ห่างจากเกณฑ์ ${PASS_PCT}% อยู่ ${PASS_PCT - p} จุด ลองโหมดเน้นจุดอ่อน`
    : s === "pass" ? `ผ่านเกณฑ์แล้ว ฝึกต่อให้ถึง ${MASTER_PCT}% เพื่อเผื่อวันสอบจริง`
    : "หมวดนี้แม่นแล้ว ทบทวนเป็นระยะก็พอ";

  return (
    <div className="pp-sk-panel">
      <div className="pp-sk-ph">
        <button className="pp-link pp-sk-back" onClick={onBack}><IconBack size={18} />{groupName}</button>
        {close}
      </div>
      <h3 className="pp-sk-tname">{t.name}</h3>
      <Chip s={s} />
      <div className="pp-sk-big">
        <Ring p={p} state={s} size={76}><b>{t.n ? `${p}%` : "–"}</b></Ring>
        <div className="pp-sk-facts">
          <span>ทำครั้งแรก <b>{t.n}</b> ข้อ · ถูก <b>{t.correct}</b></span>
          <span>เคยเห็น <b>{t.seen}</b>/{t.available} ข้อในคลัง</span>
          <div className="pp-rd-track sm" title={`เส้นเกณฑ์ ${PASS_PCT}%`}>
            {t.n > 0 && <div className={s === "prog" ? "mid" : p >= PASS_PCT ? "ok" : "low"} style={{ width: `${p}%` }} />}
            <i style={{ left: `${PASS_PCT}%` }} />
          </div>
        </div>
      </div>
      <p className="pp-sk-hint">{hint}</p>

      {subs && subs.length > 0 && (
        <div className="pp-sk-subs">
          <h4>หมวดย่อย</h4>
          {subs.map(x => {
            const sp = x.seen ? Math.round((100 * x.right) / x.seen) : null;
            return (
              <div key={x.code} className="pp-sk-sub">
                <span className="nm">{x.name}<small className="pp-muted">{x.seen ? ` · ทำ ${x.seen}` : x.available ? "" : " · กำลังเพิ่มข้อ"}</small></span>
                <div className="pp-rd-track sm">
                  {sp != null && x.seen >= 5 && <div className={sp >= PASS_PCT ? "ok" : sp >= PASS_PCT - 10 ? "mid" : "low"} style={{ width: `${sp}%` }} />}
                  <i style={{ left: `${PASS_PCT}%` }} />
                </div>
                <b className="pp-muted">{sp == null ? "–" : x.seen < 5 ? "น้อย" : `${sp}%`}</b>
                {onPractice && x.available >= 5
                  ? <button className="pp-btn pp-btn-ghost sm" onClick={() => onPractice({ topics: [t.code], subtopics: [x.code] })}>ฝึก</button>
                  : <span />}
              </div>
            );
          })}
        </div>
      )}

      {onPractice ? (
        <div className="pp-sk-acts">
          <button className="pp-btn pp-btn-primary" onClick={() => onPractice({ topics: [t.code], mode: s === "weak" ? "weak" : "new" })}>
            {s === "weak" ? "ฝึกเน้นจุดอ่อน" : s === "ns" ? "เริ่มฝึกหมวดนี้" : "ฝึกหมวดนี้ต่อ"}
          </button>
          {s === "weak" && <button className="pp-btn pp-btn-ghost" onClick={() => onPractice({ topics: [t.code], mode: "new" })}>ฝึกข้อใหม่</button>}
        </div>
      ) : <p className="pp-muted small">ใช้ชุดฝึกฟรีครบแล้ว อัปเกรดแพ็กเกจเพื่อสร้างชุดฝึกหมวดนี้</p>}
    </div>
  );
}
