// ส่งแจ้งเตือนขึ้นหน้าจอโทรศัพท์ (Web Push) ของ /prep — deploy --no-verify-jwt; ทุก action ต้องมี x-ops-secret = vault ops_secret
//   * "init": สร้างกุญแจ VAPID เก็บใน vault ครั้งเดียว (มีแล้วไม่ทำซ้ำ — เปลี่ยนกุญแจ = ทุกเครื่องต้องกดอนุญาตใหม่)
//   * "drain": ส่งคิว prep.push_outbox (เรียกจาก prep.push_kick / push_tick); 404/410 = ผู้ใช้ปิดหรือถอนแอป → ลบเครื่องนั้น
// ไม่ใช้โควตา LINE
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };
type Item = { id: number; title: string; body: string; url: string; tag: string | null; subs: Sub[] };

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

async function drain() {
  const { pub, priv } = await call<{ pub: string | null; priv: string | null }>("prep_push_keys");
  if (!pub || !priv) return json({ error: "no_keys" }, 500);
  const vapidDetails = { subject: "https://sobprep.com", publicKey: pub, privateKey: priv };
  const total = { sent: 0, failed: 0, dead: 0 };
  const end = Date.now() + 45_000;
  while (Date.now() < end) {
    const items = await call<Item[]>("prep_push_claim", { p_limit: 100 });
    if (!items.length) break;
    const ok: string[] = [], dead: string[] = [], good = new Set<number>();
    const jobs = items.flatMap(it => it.subs.map(sub => ({ it, sub })));
    const worker = async () => {
      for (let j = jobs.pop(); j; j = jobs.pop()) {
        const { it, sub } = j;
        try {
          const r = webpush.generateRequestDetails(sub, JSON.stringify({ title: it.title, body: it.body, url: it.url, tag: it.tag }),
            { vapidDetails, TTL: 86400, urgency: "high" });
          const res = await fetch(r.endpoint, { method: "POST", headers: r.headers as Record<string, string>, body: r.body, redirect: "error", signal: AbortSignal.timeout(10_000) });
          const text = res.ok ? "" : (await res.text()).slice(0, 200);
          if (res.ok) { ok.push(sub.endpoint); good.add(it.id); }
          else if (res.status === 404 || res.status === 410) dead.push(sub.endpoint);
          else console.error("push", new URL(sub.endpoint).host, res.status, text);
        } catch (e) { console.error("push", (e as Error).message); }
      }
    };
    await Promise.all(Array.from({ length: 20 }, worker));
    const failed = items.filter(i => !good.has(i.id)).map(i => i.id);
    await call("prep_push_done", { p_sent: [...good], p_failed: failed, p_ok: ok, p_dead: dead });
    total.sent += good.size; total.failed += failed.length; total.dead += dead.length;
  }
  return json(total);
}

Deno.serve(async req => {
  if (req.method !== "POST") return new Response("ok");
  try {
    if (await call<boolean>("prep_ops_secret_ok", { p_secret: req.headers.get("x-ops-secret") ?? "" }) !== true) return json({ error: "forbidden" }, 403);
    const { action } = await req.json().catch(() => ({}));
    if (action === "init") {
      const k = webpush.generateVAPIDKeys();
      return json({ created: await call<boolean>("prep_push_keys_init", { p_pub: k.publicKey, p_priv: k.privateKey }) });
    }
    if (action === "drain") return await drain();
    return json({ error: "unknown action" }, 400);
  } catch (e) {
    console.error((e as Error).message);
    return json({ error: "failed" }, 500);
  }
});
