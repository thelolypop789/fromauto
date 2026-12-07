// Facebook page agent. Publishes the posts an admin approved in prep.fb_posts and posts their follow-up comment
// (the answer) after the delay. A post whose time is ≥ 12 minutes away is handed to Facebook as a scheduled post
// (published=false + scheduled_publish_time) so it shows in Meta Business Suite → Planner; when its time has passed the
// function asks Facebook whether it went out (then comments as usual), was moved, or was deleted there. Two ways in:
//   * pg_cron, every 10 minutes while the master switch is on: header x-cron-secret (checked in the database)
//   * an admin in the app (JWT): action "tick" (run now) or "test" (read-only check of the page token)
//   * a post with video_path is published as a Reel (start → upload the mp4 to rupload.facebook.com → finish with
//     video_state PUBLISHED or SCHEDULED); its fb_post_id is the reel's video id (comments and stats use the same id)
//   * action "video_upload_url" {path} (cron secret or admin): a one-time signed upload URL into fb-media, so an
//     agent can put a rendered clip in the bucket without the service key
//   * action "insights" (cron once a night, or an admin): read-only page/post/reel statistics -> prep.fb_page_daily / prep.fb_post_stats
// The page token is the secret FB_PAGE_TOKEN and the page id is FB_PAGE_ID; neither is ever stored in the database.
// This function never decides what to publish: it only sends what a human approved.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { GRAPH, PAGE_METRICS, POST_METRICS, REEL_METRICS, cleanText, explainGraphError, mimeFor, pageDays, postValues, reelState, safePath, safeVideoPath, type GraphError, type ReelStatus } from "./logic.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PAGE_TOKEN = Deno.env.get("FB_PAGE_TOKEN") ?? "";
const PAGE_ID = Deno.env.get("FB_PAGE_ID") ?? "";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });

class FbError extends Error {
  constructor(message: string, public tokenProblem = false, public code?: number) { super(message); }
}

async function graph(path: string, init: { method?: string; form?: FormData }): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(`${GRAPH}/${path}`, {
      method: init.method ?? "POST", body: init.form,
      headers: { Authorization: `Bearer ${PAGE_TOKEN}` },
      signal: AbortSignal.timeout(40000),
    });
  } catch (e) {
    throw new FbError("เชื่อมต่อ Facebook ไม่ได้: " + (e as Error).message);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const ex = explainGraphError(res.status, data.error as GraphError | undefined);
    throw new FbError(ex.message, ex.tokenProblem, (data.error as GraphError | undefined)?.code);
  }
  return data;
}

const sbService = () => createClient(SUPABASE_URL, SERVICE_KEY);

async function loadImage(sb: ReturnType<typeof sbService>, path: unknown): Promise<Blob> {
  const p = safePath(path);
  if (!p) throw new FbError("ที่อยู่รูปไม่ถูกต้อง");
  const { data, error } = await sb.storage.from("fb-media").download(p);
  if (error || !data) throw new FbError("ดึงรูปจากที่เก็บไฟล์ไม่ได้: " + (error?.message ?? p));
  return new Blob([await data.arrayBuffer()], { type: mimeFor(p) });
}

type Post = { id: number; caption: string; image_path: string | null; extra_images?: string[] | null; video_path?: string | null; title?: string | null };

// Reel: start an upload session, send the mp4 bytes to rupload.facebook.com, then finish as PUBLISHED or SCHEDULED
// (scheduled = shows in the Planner; Facebook allows > 10 minutes and ≤ 29 days ahead). Returns the reel's video id.
async function publishReel(sb: ReturnType<typeof sbService>, p: Post, publishAt?: number): Promise<string> {
  const path = safeVideoPath(p.video_path);
  if (!path) throw new FbError("ที่อยู่วิดีโอไม่ถูกต้อง");
  const { data: file, error } = await sb.storage.from("fb-media").download(path);
  if (error || !file) throw new FbError("ดึงวิดีโอจากที่เก็บไฟล์ไม่ได้: " + (error?.message ?? path));
  const bytes = new Uint8Array(await file.arrayBuffer());

  const start = new FormData();
  start.set("upload_phase", "start");
  const s = await graph(`${PAGE_ID}/video_reels`, { form: start });
  const videoId = String(s.video_id ?? "");
  if (!videoId) throw new FbError("Facebook ไม่ส่งรหัสวิดีโอกลับมา", false, 0);

  let up: Response;
  try {
    up = await fetch(`https://rupload.facebook.com/video-upload/${GRAPH.split("/").pop()}/${videoId}`, {
      method: "POST",
      headers: { Authorization: `OAuth ${PAGE_TOKEN}`, offset: "0", file_size: String(bytes.length), "Content-Type": "application/octet-stream" },
      body: bytes,
      signal: AbortSignal.timeout(90000),
    });
  } catch (e) {
    throw new FbError("อัปโหลดวิดีโอไป Facebook ไม่สำเร็จ: " + (e as Error).message, false, 0); // nothing published yet
  }
  const u = await up.json().catch(() => ({}));
  if (!up.ok || u.success !== true) throw new FbError("อัปโหลดวิดีโอไป Facebook ไม่สำเร็จ: " + JSON.stringify(u).slice(0, 200), false, 0);

  const fin = new FormData();
  fin.set("video_id", videoId);
  fin.set("upload_phase", "finish");
  const text = cleanText(p.caption);
  if (text) fin.set("description", text);
  if (p.title) fin.set("title", String(p.title).slice(0, 100));
  if (publishAt) { fin.set("video_state", "SCHEDULED"); fin.set("scheduled_publish_time", String(publishAt)); }
  else fin.set("video_state", "PUBLISHED");
  const f = await graph(`${PAGE_ID}/video_reels`, { form: fin });
  if (f.success === false) throw new FbError("Facebook ไม่รับคลิป: " + String(f.message ?? ""), false, 0);
  return videoId;
}

async function publishPost(sb: ReturnType<typeof sbService>, p: Post): Promise<string> {
  if (p.video_path) return publishReel(sb, p);
  const text = cleanText(p.caption);
  const form = new FormData();
  const extra = (p.extra_images ?? []).filter(Boolean);
  if (p.image_path && extra.length) {
    // Several pictures: upload each one unpublished, then one feed post that attaches them all (Facebook allows 10).
    const ids: string[] = [];
    for (const path of [p.image_path, ...extra].slice(0, 10)) {
      const f = new FormData();
      f.set("source", await loadImage(sb, path), path.split("/").pop() ?? "image.png");
      f.set("published", "false");
      const r = await graph(`${PAGE_ID}/photos`, { form: f });
      if (!r.id) throw new FbError("Facebook ไม่ส่งรหัสรูปกลับมา");
      ids.push(String(r.id));
    }
    if (text) form.set("message", text);
    ids.forEach((id, i) => form.set(`attached_media[${i}]`, JSON.stringify({ media_fbid: id })));
    const r = await graph(`${PAGE_ID}/feed`, { form });
    const id = String(r.id ?? "");
    if (!id) throw new FbError("Facebook ไม่ส่งรหัสโพสต์กลับมา");
    return id;
  }
  if (p.image_path) {
    form.set("source", await loadImage(sb, p.image_path), p.image_path.split("/").pop() ?? "image.png");
    if (text) form.set("caption", text);
    const r = await graph(`${PAGE_ID}/photos`, { form });
    const id = String(r.post_id ?? r.id ?? "");
    if (!id) throw new FbError("Facebook ไม่ส่งรหัสโพสต์กลับมา");
    return id;
  }
  if (!text) throw new FbError("โพสต์ว่าง");
  form.set("message", text);
  const r = await graph(`${PAGE_ID}/feed`, { form });
  const id = String(r.id ?? "");
  if (!id) throw new FbError("Facebook ไม่ส่งรหัสโพสต์กลับมา");
  return id;
}

async function publishComment(sb: ReturnType<typeof sbService>, c: { fb_post_id: string; text: string; image_path: string | null }): Promise<string> {
  const form = new FormData();
  const text = cleanText(c.text);
  if (text) form.set("message", text);
  if (c.image_path) form.set("source", await loadImage(sb, c.image_path), c.image_path.split("/").pop() ?? "image.png");
  if (!text && !c.image_path) throw new FbError("คอมเมนต์ว่าง");
  const r = await graph(`${encodeURIComponent(c.fb_post_id)}/comments`, { form });
  return String(r.id ?? "");
}

// Hand a post to Facebook as a scheduled post (visible in the Planner). Pictures are uploaded unpublished and attached,
// so even a one-picture post becomes a feed post whose id can take the follow-up comment once it is published.
async function schedulePost(sb: ReturnType<typeof sbService>, p: Post & { publish_at: number }): Promise<string> {
  if (p.video_path) return publishReel(sb, p, p.publish_at);
  const text = cleanText(p.caption);
  const form = new FormData();
  const pics = [p.image_path, ...(p.extra_images ?? [])].filter(Boolean) as string[];
  for (const [i, path] of pics.slice(0, 10).entries()) {
    const f = new FormData();
    f.set("source", await loadImage(sb, path), path.split("/").pop() ?? "image.png");
    f.set("published", "false");
    f.set("temporary", "true");
    const r = await graph(`${PAGE_ID}/photos`, { form: f });
    if (!r.id) throw new FbError("Facebook ไม่ส่งรหัสรูปกลับมา");
    form.set(`attached_media[${i}]`, JSON.stringify({ media_fbid: String(r.id) }));
  }
  if (!text && !pics.length) throw new FbError("โพสต์ว่าง");
  if (text) form.set("message", text);
  form.set("published", "false");
  form.set("scheduled_publish_time", String(p.publish_at));
  const r = await graph(`${PAGE_ID}/feed`, { form });
  const id = String(r.id ?? "");
  if (!id) throw new FbError("Facebook ไม่ส่งรหัสโพสต์กลับมา");
  return id;
}

// Is a post we scheduled out yet? 'gone' = deleted in the Planner (Graph error 100 / object does not exist).
async function checkScheduled(id: string, video = false): Promise<{ state: "published" | "moved" | "waiting" | "gone"; when: string | null }> {
  try {
    if (video) {
      const r = await graph(`${encodeURIComponent(id)}?fields=status`, { method: "GET" });
      return reelState(r.status as ReelStatus | undefined);
    }
    const r = await graph(`${encodeURIComponent(id)}?fields=is_published,created_time,scheduled_publish_time`, { method: "GET" });
    if (r.is_published === true) return { state: "published", when: typeof r.created_time === "string" ? r.created_time : null };
    const t = Number(r.scheduled_publish_time);
    if (Number.isFinite(t) && t > 0) return { state: "moved", when: new Date(t * 1000).toISOString() };
    return { state: "waiting", when: null };
  } catch (e) {
    if (e instanceof FbError && e.code === 100) return { state: "gone", when: null };
    throw e;
  }
}

async function tick() {
  if (!PAGE_TOKEN || !PAGE_ID) return { ok: false, error: "ยังไม่ได้ตั้ง FB_PAGE_TOKEN / FB_PAGE_ID ใน Supabase secrets", posted: 0, commented: 0, failed: 0 };
  const sb = sbService();
  const { data, error } = await sb.rpc("prep_fb_claim");
  if (error) throw new Error("claim: " + error.message);
  const out = { ok: true, enabled: data.enabled as boolean, posted: 0, scheduled: 0, published: 0, unscheduled: 0, commented: 0, failed: 0, errors: [] as string[] };
  let tokenDead = false;
  // 1) the admin pulled back / cancelled a post already scheduled in Facebook: delete it there
  for (const u of (data.unschedule ?? []) as { id: number; fb_post_id: string }[]) {
    let ok = false, err = "";
    try {
      if (tokenDead) throw new FbError("ข้ามเพราะ token ใช้ไม่ได้ในรอบนี้", true);
      await graph(encodeURIComponent(u.fb_post_id), { method: "DELETE" });
      ok = true;
    } catch (e) {
      if (e instanceof FbError && e.code === 100) ok = true; // already gone
      else { err = (e as Error).message; if (e instanceof FbError && e.tokenProblem) tokenDead = true; }
    }
    await sb.rpc("prep_fb_unscheduled", { p_id: u.id, p_ok: ok, p_error: err || null });
    if (ok) out.unscheduled++; else { out.failed++; out.errors.push(`unschedule ${u.id}: ${err}`); }
  }
  // 2) scheduled posts whose time has passed: did Facebook publish them?
  for (const c of (data.checks ?? []) as { id: number; fb_post_id: string; video?: boolean }[]) {
    try {
      if (tokenDead) break;
      const r = await checkScheduled(c.fb_post_id, c.video === true);
      if (r.state === "waiting") continue;
      await sb.rpc("prep_fb_check_result", { p_id: c.id, p_state: r.state, p_when: r.when });
      if (r.state === "published") out.published++;
    } catch (e) {
      if (e instanceof FbError && e.tokenProblem) tokenDead = true;
      out.errors.push(`check ${c.id}: ${(e as Error).message}`);
    }
  }
  // 3) approved posts with time to spare: schedule them in Facebook (Planner)
  for (const p of (data.schedule ?? []) as (Post & { publish_at: number })[]) {
    try {
      if (tokenDead) throw new FbError("ข้ามเพราะ token ใช้ไม่ได้ในรอบนี้", true);
      const id = await schedulePost(sb, p);
      const { error: e } = await sb.rpc("prep_fb_scheduled_done", { p_id: p.id, p_fb_post_id: id });
      if (e) out.errors.push(`schedule ${p.id} ตั้งเวลาใน Facebook แล้วแต่บันทึกสถานะไม่สำเร็จ: ${e.message}`);
      out.scheduled++;
    } catch (e) {
      const m = (e as Error).message;
      if (e instanceof FbError && e.tokenProblem) tokenDead = true;
      // Graph answered with an error, so nothing sits in the Planner: fall back to posting directly at the time.
      // No answer at all (network/timeout) = unknown, it may be in the Planner: stop and let a human check.
      if (e instanceof FbError && e.code != null) await sb.rpc("prep_fb_schedule_failed", { p_id: p.id, p_error: m });
      else await sb.rpc("prep_fb_post_failed", { p_id: p.id, p_error: "ไม่ทราบผลการตั้งเวลา ตรวจในแพลนเนอร์ก่อนอนุมัติอีกครั้ง: " + m });
      out.failed++; out.errors.push(`schedule ${p.id}: ${m}`);
    }
  }
  for (const p of (data.posts ?? []) as Post[]) {
    try {
      if (tokenDead) throw new FbError("ข้ามเพราะ token ใช้ไม่ได้ในรอบนี้", true);
      const id = await publishPost(sb, p);
      const { error: e } = await sb.rpc("prep_fb_post_done", { p_id: p.id, p_fb_post_id: id });
      if (e) out.errors.push(`post ${p.id} ขึ้นเพจแล้วแต่บันทึกสถานะไม่สำเร็จ: ${e.message}`);
      out.posted++;
    } catch (e) {
      const m = (e as Error).message;
      if (e instanceof FbError && e.tokenProblem) tokenDead = true;
      await sb.rpc("prep_fb_post_failed", { p_id: p.id, p_error: m });
      out.failed++; out.errors.push(`post ${p.id}: ${m}`);
    }
  }
  for (const c of (data.comments ?? []) as { id: number; fb_post_id: string; text: string; image_path: string | null }[]) {
    try {
      if (tokenDead) throw new FbError("ข้ามเพราะ token ใช้ไม่ได้ในรอบนี้", true);
      const id = await publishComment(sb, c);
      const { error: e } = await sb.rpc("prep_fb_comment_done", { p_id: c.id, p_comment_id: id });
      if (e) out.errors.push(`comment ${c.id} ขึ้นแล้วแต่บันทึกสถานะไม่สำเร็จ: ${e.message}`);
      out.commented++;
    } catch (e) {
      const m = (e as Error).message;
      if (e instanceof FbError && e.tokenProblem) tokenDead = true;
      await sb.rpc("prep_fb_comment_failed", { p_id: c.id, p_error: m });
      out.failed++; out.errors.push(`comment ${c.id}: ${m}`);
    }
  }
  return out;
}

async function videoUploadUrl(path: unknown) {
  const p = safeVideoPath(path);
  if (!p) return { ok: false, error: "path ต้องเป็นไฟล์ .mp4/.mov ใน fb-media เช่น reels/2026-12-07-topic.mp4" };
  const { data, error } = await sbService().storage.from("fb-media").createSignedUploadUrl(p);
  if (error || !data) return { ok: false, error: error?.message ?? "สร้างลิงก์อัปโหลดไม่ได้" };
  return { ok: true, path: p, signed_url: data.signedUrl };
}

async function testConnection() {
  if (!PAGE_TOKEN || !PAGE_ID) return { ok: false, error: "ยังไม่ได้ตั้ง FB_PAGE_TOKEN / FB_PAGE_ID ใน Supabase secrets" };
  try {
    const r = await graph(`${PAGE_ID}?fields=name,id`, { method: "GET" });
    return { ok: true, page: r.name, id: r.id };
  } catch (e) { return { ok: false, error: (e as Error).message }; }
}

// ---------- insights: read-only statistics, saved for the owner (and Claude) to compare posts ----------
async function getJson(path: string): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
  try { return { ok: true, data: await graph(path, { method: "GET" }) }; }
  catch (e) { return { ok: false, error: (e as Error).message.slice(0, 200) }; }
}

async function insights(days: number) {
  if (!PAGE_TOKEN || !PAGE_ID) return { ok: false, error: "ยังไม่ได้ตั้ง FB_PAGE_TOKEN / FB_PAGE_ID ใน Supabase secrets" };
  const now = Math.floor(Date.now() / 1000);
  const since = now - days * 86400;
  const errors: Record<string, string> = {};

  // Page: each metric on its own, so one retired/forbidden metric does not hide the rest.
  const byDay: Record<string, Record<string, number>> = {};
  for (const m of PAGE_METRICS) {
    const r = await getJson(`${PAGE_ID}/insights?metric=${m}&period=day&since=${since}&until=${now}`);
    if (!r.ok) { errors[m] = r.error; continue; }
    const got = pageDays((r.data.data ?? []) as never);
    if (!Object.keys(got).length) errors[m] = "ไม่มีค่ารายวัน: " + JSON.stringify(r.data).slice(0, 300);
    for (const [d, v] of Object.entries(got)) Object.assign(byDay[d] ??= {}, v);
  }
  const info = await getJson(`${PAGE_ID}?fields=followers_count,fan_count`);
  if (info.ok) {
    const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
    const d = (byDay[today] ??= {});
    if (typeof info.data.followers_count === "number") d.followers_count = info.data.followers_count;
    if (typeof info.data.fan_count === "number") d.fan_count = info.data.fan_count;
  } else errors.page_fields = info.error;

  // Posts of the last 30 days (their numbers keep growing, so they are refreshed every night) with their public counters, then lifetime insights per post.
  const posts: Record<string, unknown>[] = [];
  const fields = "id,created_time,message,permalink_url,shares,comments.summary(true).limit(0),reactions.summary(true).limit(0)";
  const list = await getJson(`${PAGE_ID}/posts?fields=${fields}&since=${now - 30 * 86400}&limit=100`);
  if (!list.ok) errors.posts = list.error;
  const raw = list.ok ? (list.data.data ?? []) as Record<string, any>[] : [];
  // Find the post metrics this token may read using the first post, then ask for those together.
  const usable: string[] = [];
  if (raw.length) {
    for (const m of POST_METRICS) {
      const r = await getJson(`${encodeURIComponent(raw[0].id)}/insights?metric=${m}`);
      if (r.ok) usable.push(m); else errors[m] = r.error;
    }
  }
  for (const p of raw) {
    const stats: Record<string, number> = {};
    // One call per metric: a metric that does not apply to this kind of post (e.g. a video-only one) fails alone.
    for (const m of usable) {
      const r = await getJson(`${encodeURIComponent(p.id)}/insights?metric=${m}`);
      if (r.ok) {
        const v = postValues((r.data.data ?? []) as never);
        if (!Object.keys(v).length && !errors[`${m}_sample`]) errors[`${m}_sample`] = JSON.stringify(r.data).slice(0, 300);
        Object.assign(stats, v);
      }
    }
    stats.reactions = Number(p.reactions?.summary?.total_count ?? 0);
    stats.comments = Number(p.comments?.summary?.total_count ?? 0);
    stats.shares = Number(p.shares?.count ?? 0);
    posts.push({ fb_post_id: String(p.id), kind: "post", created_time: p.created_time, message: String(p.message ?? "").slice(0, 2000),
                 permalink: p.permalink_url ?? null, stats });
  }

  // Reels live under /video_reels (not /posts) and have their own metrics. Last 60 days, refreshed every night.
  const reelFields = "id,description,created_time,permalink_url,length,likes.summary(true).limit(0),comments.summary(true).limit(0)";
  const reelList = await getJson(`${PAGE_ID}/video_reels?fields=${reelFields}&limit=50`);
  if (!reelList.ok) errors.reels = reelList.error;
  const reels = (reelList.ok ? (reelList.data.data ?? []) as Record<string, any>[] : [])
    .filter((r) => Date.parse(r.created_time) >= (now - 60 * 86400) * 1000);
  const reelUsable: string[] = [];
  if (reels.length) {
    for (const m of REEL_METRICS) {
      const r = await getJson(`${encodeURIComponent(reels[0].id)}/video_insights?metric=${m}`);
      if (r.ok && Object.keys(postValues((r.data.data ?? []) as never)).length) reelUsable.push(m);
      else errors[`reel:${m}`] = r.ok ? "ไม่มีค่า: " + JSON.stringify(r.data).slice(0, 200) : r.error;
    }
  }
  for (const v of reels) {
    const stats: Record<string, number> = {};
    for (const m of reelUsable) {
      const r = await getJson(`${encodeURIComponent(v.id)}/video_insights?metric=${m}`);
      if (r.ok) Object.assign(stats, postValues((r.data.data ?? []) as never));
    }
    stats.reactions = Number(v.likes?.summary?.total_count ?? 0);
    stats.comments = Number(v.comments?.summary?.total_count ?? 0);
    if (typeof v.length === "number") stats.length_sec = Math.round(v.length);
    const link = typeof v.permalink_url === "string" && v.permalink_url.startsWith("/") ? "https://www.facebook.com" + v.permalink_url : v.permalink_url ?? null;
    posts.push({ fb_post_id: String(v.id), kind: "reel", created_time: v.created_time, message: String(v.description ?? "").slice(0, 2000),
                 permalink: link, stats });
  }

  const pageRows = Object.entries(byDay).map(([day, metrics]) => ({ day, metrics }));
  const { error } = await sbService().rpc("prep_fb_save_insights", { p_page: pageRows, p_posts: posts, p_errors: errors });
  if (error) return { ok: false, error: "บันทึกไม่สำเร็จ: " + error.message, errors };
  return { ok: true, days: pageRows.length, posts: posts.length - reels.length, reels: reels.length, post_metrics: usable, reel_metrics: reelUsable, errors };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "tick");
    const cron = req.headers.get("x-cron-secret");
    if (cron) {
      const { data } = await sbService().rpc("prep_fb_secret_ok", { p_secret: cron });
      if (data !== true) return json({ error: "forbidden" }, 403);
      if (action !== "tick" && action !== "test" && action !== "insights" && action !== "video_upload_url") return json({ error: "bad action" }, 400);
    } else {
      const auth = req.headers.get("Authorization") ?? "";
      if (!auth.startsWith("Bearer ")) return json({ error: "กรุณาเข้าสู่ระบบ" }, 401);
      const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: auth } } });
      const { data: isAdmin, error } = await sb.rpc("prep_admin_check");
      if (error || isAdmin !== true) return json({ error: "ไม่มีสิทธิ์แอดมิน" }, 403);
    }
    if (action === "test") return json(await testConnection());
    if (action === "tick") return json(await tick());
    if (action === "video_upload_url") return json(await videoUploadUrl(body.path));
    if (action === "insights") return json(await insights(Math.min(Math.max(Number(body.days) || 3, 1), 90)));
    return json({ error: "bad action" }, 400);
  } catch (e) {
    return json({ error: "เกิดข้อผิดพลาด: " + ((e as Error).message ?? String(e)) }, 500);
  }
});
