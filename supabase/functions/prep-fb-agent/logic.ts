// Pure helpers for the Facebook page agent (no Deno / network here, so they can be unit-tested with node).

export const GRAPH = "https://graph.facebook.com/v21.0";

export type GraphError = { message: string; code?: number; error_subcode?: number; type?: string };
export type Explained = { message: string; tokenProblem: boolean; retryLater: boolean };

// Turns a Graph API failure into a short Thai message for the admin. tokenProblem = the page token no longer works
// (expired, revoked, missing permission): nothing will succeed until the admin makes a new one.
export function explainGraphError(status: number, err: GraphError | undefined): Explained {
  const code = err?.code;
  const detail = (err?.message ?? "").slice(0, 200);
  if (code === 190 || status === 401) {
    return { message: "Page token ใช้ไม่ได้ (หมดอายุ ถูกเพิกถอน หรือรหัสผ่านเปลี่ยน) ให้สร้าง token ใหม่แล้วอัปเดต FB_PAGE_TOKEN", tokenProblem: true, retryLater: false };
  }
  if (code === 200 || code === 10 || (code != null && code >= 200 && code < 300)) {
    return { message: `ไม่มีสิทธิ์โพสต์ (permission) ตรวจ pages_manage_posts / pages_manage_engagement: ${detail}`, tokenProblem: true, retryLater: false };
  }
  if (code === 4 || code === 17 || code === 32 || code === 613 || status === 429) {
    return { message: "Facebook จำกัดความถี่ (rate limit) รอสักพักแล้วลองใหม่", tokenProblem: false, retryLater: true };
  }
  if (code === 368) {
    return { message: "Facebook บล็อกการโพสต์ชั่วคราวเพราะเข้าข่ายสแปม ตรวจที่เพจแล้วรอก่อน", tokenProblem: false, retryLater: true };
  }
  if (code === 1 || code === 2 || status >= 500) {
    return { message: "Facebook ขัดข้องชั่วคราว: " + detail, tokenProblem: false, retryLater: true };
  }
  return { message: `Facebook ปฏิเสธคำขอ (${code ?? status}): ${detail}`, tokenProblem: false, retryLater: false };
}

// Storage paths the admin saved are checked again here before they are used to read a private object.
export function safePath(p: unknown): string | null {
  if (typeof p !== "string") return null;
  if (!/^[A-Za-z0-9._/-]{1,200}$/.test(p) || p.includes("..") || p.startsWith("/")) return null;
  return p;
}

export function mimeFor(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase();
  return ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "gif" ? "image/gif" : ext === "webp" ? "image/webp" : "image/png";
}

// A Facebook caption / comment is plain text. Collapse runs of blank lines and trim; never send empty text.
export function cleanText(s: unknown): string {
  return String(s ?? "").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

// ---------- insights (read-only statistics) ----------
// Candidate metrics. Meta renames/retires page metrics from time to time, so each one is asked for on its own and
// the ones Facebook rejects are just reported back instead of failing the whole run.
export const PAGE_METRICS = [
  "page_impressions_unique", "page_impressions", "page_post_engagements", "page_views_total",
  "page_follows", "page_daily_follows_unique", "page_daily_unfollows_unique",
  "page_media_view", "page_total_media_view_unique",
];
export const POST_METRICS = ["post_impressions_unique", "post_impressions", "post_clicks", "post_media_view", "post_total_media_view_unique"];
// Reels (GET /{video-id}/video_insights). Same idea: probe on one reel, keep the ones this token can read.
export const REEL_METRICS = [
  "blue_reels_play_count", "fb_reels_total_plays", "fb_reels_replay_count", "post_impressions_unique",
  "post_video_avg_time_watched", "post_video_view_time", "post_video_followers", "post_video_social_actions",
  "post_video_likes_by_reaction_type",
];

type InsightRow = { name?: string; period?: string; values?: { value?: unknown; end_time?: string }[] };

// Page insights (period=day) -> { "2026-12-05": { page_impressions_unique: 123, ... } }.
// Facebook's end_time for a daily value is the start of the NEXT day in the page's time zone (07:00/08:00 UTC),
// so the day the value belongs to is end_time minus one day, read in Bangkok time.
export function pageDays(rows: InsightRow[]): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const r of rows ?? []) {
    if (!r?.name || (r.period && r.period !== "day")) continue;
    for (const v of r.values ?? []) {
      if (typeof v?.value !== "number" || !v.end_time) continue;
      const t = Date.parse(v.end_time);
      if (Number.isNaN(t)) continue;
      const day = new Date(t - 86400000 + 7 * 3600000).toISOString().slice(0, 10);
      (out[day] ??= {})[r.name] = v.value;
    }
  }
  return out;
}

// Lifetime post/reel insights -> { post_media_view: 456, ... }. A value that is an object of counts
// (e.g. reactions by type) is flattened one level: { "post_video_social_actions.share": 3 }. Anything else is dropped.
export function postValues(rows: InsightRow[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows ?? []) {
    const v = r?.values?.[0]?.value;
    if (!r?.name) continue;
    if (typeof v === "number") out[r.name] = v;
    else if (v && typeof v === "object" && !Array.isArray(v)) {
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) if (typeof x === "number") out[`${r.name}.${k}`] = x;
    }
  }
  return out;
}

// ---------- Reels ----------
export function safeVideoPath(p: unknown): string | null {
  const s = safePath(p);
  return s && /\.(mp4|mov)$/i.test(s) ? s : null;
}

// GET /{video_id}?fields=status → สถานะ Reel ที่ตั้งเวลาไว้ (เทียบ checkScheduled ของโพสต์ปกติ)
//   published = ขึ้นแล้ว · moved = ยังรอ (ส่งเวลาที่ตั้งไว้ล่าสุดกลับ เผื่อถูกย้ายในแพลนเนอร์) · gone = ประมวลผลวิดีโอพัง/หมดอายุ
export type ReelStatus = { video_status?: string; publishing_phase?: { status?: string; publish_status?: string; publish_time?: number | string } };
export function reelState(st: ReelStatus | undefined): { state: "published" | "moved" | "waiting" | "gone"; when: string | null } {
  const vs = String(st?.video_status ?? "");
  const ph = st?.publishing_phase ?? {};
  const t = Number(ph.publish_time);
  const when = Number.isFinite(t) && t > 0 ? new Date(t * 1000).toISOString() : null;
  if (ph.publish_status === "published") return { state: "published", when };
  if (vs === "error" || vs === "expired" || vs === "upload_failed" || ph.status === "error" || ph.publish_status === "error") return { state: "gone", when: null };
  if (ph.publish_status === "scheduled" && when) return { state: "moved", when };
  return { state: "waiting", when: null };
}
