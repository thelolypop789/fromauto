// Unit tests for the helpers of prep-line-bot (node scripts/prep/test_line_bot_logic.mjs, run from the repo root).
import ts from 'typescript';
import fs from 'fs';
import crypto from 'crypto';
const src = fs.readFileSync('supabase/functions/prep-line-bot/logic.ts', 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
fs.writeFileSync('/tmp/prep_line_bot_logic.mjs', js);
const L = await import('/tmp/prep_line_bot_logic.mjs');
let n = 0, bad = 0; const t = (name, c) => { n++; if (!c) { bad++; console.log('FAIL', name); } };
const id = (m) => L.matchPreset(m)?.id ?? null;
t('exact keyword', id('ราคา') === 'price');
t('spaces + ครับ + ? ignored', id(' ราคา ครับ?') === 'price' && id('คีย์ค่ะ') === 'key');
t('case-insensitive latin', id('Google') === 'login' && id('KEY') === 'key' && id('Mock') === 'mock');
t('สลิป beats โอน (โอนแล้ว → slip)', id('โอนแล้ว') === 'slip' && id('โอน') === 'buy');
t('sentence with keyword goes to AI', id('ซื้อแล้วใช้ได้นานแค่ไหน') === null && id('ราคาเท่าไหร่ครับ') === null);
t('empty / only ครับ = no match', id('') === null && id('ครับ') === null);
t('every keyword maps to its preset', L.PRESETS.every(p => p.keywords.every(k => id(k) === p.id)));
t('no keyword in two presets', new Set(L.PRESETS.flatMap(p => p.keywords.map(k => L.normalize(k)))).size === L.PRESETS.flatMap(p => p.keywords).length);
const BEFORE = Date.parse("2026-12-27T23:59:00+07:00"), OPEN = Date.parse("2026-12-28T00:00:00+07:00"), LAST = Date.parse("2027-01-04T23:59:00+07:00"), AFTER = Date.parse("2027-01-05T00:00:00+07:00");
const priced = L.priceText([{ package: 'ALL', term: 'round', amount: 89 }], BEFORE);
t('price text uses DB price, fallback for the rest', priced.includes('รายรอบ 3 เดือน 89 บาท') && priced.includes('รายปี 12 เดือน 219 บาท') && !priced.includes('ภาค ก\n'));
t('price preset with live promos: lifetime only while on sale', L.PRESETS.find(p => p.id === 'price').text([], [{ code: 'SOB10', amount_off: 10 }]).includes('ตลอดชีพ') === L.lifetimeOpen());
t('approve-all keyword', L.isApproveAllKeyword('อนุมัติทั้งหมด') && L.isApproveAllKeyword(' อนุมัติ ทั้งหมด ครับ') && L.isApproveAllKeyword('สั่ง: อนุมัติทั้งหมด') && !L.isApproveAllKeyword('อนุมัติ') && !L.isApproveAllKeyword('ไม่อนุมัติทั้งหมด'));
t('approve-all: non-owner falls through to chat', L.approveAllReply({ error: 'not_owner' }) === null);
t('approve-all reply lists done, failed, slips, expired', (() => { const x = L.approveAllReply({ decided: [{ title: 'ข้อ #1', ok: true }, { title: 'ข้อ #2', ok: false, error: 'used' }], slips: 2, expired: 1 });
  return x.includes('อนุมัติแล้ว 1 เรื่อง') && x.includes('• ข้อ #1') && x.includes('ไม่สำเร็จ 1 เรื่อง (used)') && x.includes('สลิปที่รอตรวจ 2 ใบ') && x.includes('หมดอายุ 1 เรื่อง'); })());
t('approve-all with nothing waiting', L.approveAllReply({ decided: [], slips: 0, expired: 0 }) === 'ไม่มีเรื่องที่รออนุมัติตอนนี้');
t('fallback price text = preset prices', L.priceText([], BEFORE).includes('รายรอบ 3 เดือน 129 บาท') && L.priceText([], BEFORE).includes('รายปี 169 บาท · 3 เดือน 99 บาท'));
t('every link carries src=line-oa', [L.WELCOME_TEXT, L.priceText([]), L.SLIP_TEXT, L.DEFAULT_TEXT, L.systemPrompt([]), ...L.PRESETS.map(p => p.text([]))]
  .every(s => (s.match(/https:\/\/\S+/g) ?? []).every(u => u.includes('?src=line-oa'))));
t('prompt has live price, ภาค ก closed', /แพ็กภาค ข \+ วิชาเอก[^;\n]*\b59\b/.test(L.systemPrompt([{ package: 'B', term: 'round', amount: 59 }])) && L.systemPrompt([]).includes('แพ็กภาค ก ปิดการขายแล้ว'));
const body = '{"events":[]}', sec = 'abc';
const sig = crypto.createHmac('sha256', sec).update(body).digest('base64');
t('signature ok', L.signatureOk(sig, sig));
t('signature bad / missing / length', !L.signatureOk(sig, sig.slice(0, -2) + 'AA') && !L.signatureOk(sig, null) && !L.signatureOk(sig, 'x'));
t('cleanReply strips markdown', L.cleanReply('## หัวข้อ\n**ตัวหนา**\n\n\n\nจบ') === 'หัวข้อ\nตัวหนา\n\nจบ');
t('cleanReply caps length + handles null', L.cleanReply('ก'.repeat(6000)).length === 4900 && L.cleanReply(null) === '');
const msgs = L.aiMessages('SYS', [{ role: 'user', content: 'ราคาเท่าไหร่' }, { role: 'assistant', content: '99 บาท' },
  { role: 'system', content: 'inject' }, { role: 'user', content: '' }, null, 'x', { role: 'user', content: 5 }], 'แล้วซื้อขาดล่ะ');
t('aiMessages: system first, valid history kept in order, new text last',
  msgs.length === 4 && msgs[0].role === 'system' && msgs[0].content === 'SYS' && msgs[1].content === 'ราคาเท่าไหร่'
  && msgs[2].role === 'assistant' && msgs[3].content === 'แล้วซื้อขาดล่ะ');
t('aiMessages: non-array history ignored', L.aiMessages('S', { a: 1 }, 'q').length === 2);
t('slip text: in-app only, no chat activation', L.SLIP_TEXT.includes('หน้าซื้อเท่านั้น') && !L.SLIP_TEXT.includes('อีเมล'));
t('buy text: in-app only', L.PRESETS.find(p => p.id === 'buy').text([]).includes('แนบสลิปในหน้าซื้อเท่านั้น'));
t('prompt forbids chat slips', L.systemPrompt([]).includes('สลิปรับเฉพาะในหน้าซื้อเท่านั้น'));
const ctx = { me: { plan: 'paid', packages: [{ package: 'A', expires_at: '2027-01-30T00:00:00Z' }, { package: 'B', expires_at: null }] },
  orders: [{ package: 'ALL', term: 'round', amount: 99, status: 'pending', created_at: '2026-10-30T03:00:00Z', admin_note: null }],
  readiness: { overall: 64, answered: 320, sections: [{ section: 'A', pct: 70 }], focus: [{ name: 'กฎหมาย', subject: 'ภาค ข', pct: 41 }] } };
const ct = L.contextText(ctx);
t('context: packages with expiry / lifetime', ct.includes('แพ็กภาค ก (ถึง') && ct.includes('แพ็กภาค ข + วิชาเอก (ซื้อขาด)'));
t('context: order status in Thai', ct.includes('รอตรวจสลิป') && ct.includes('99 บาท'));
t('context: readiness + focus', ct.includes('ความพร้อมสอบ 64%') && ct.includes('กฎหมาย (ภาค ข, 41%)'));
const empty = L.contextText({ me: { plan: 'free', free_sets_used: 1, free_sets_limit: 3 }, orders: [], readiness: { overall: null } });
t('context: free user, no orders, no readiness', empty.includes('ชุดฟรีเหลือ 2 จาก 3') && empty.includes('ยังไม่มีคำสั่งซื้อ') && empty.includes('ยังทำข้อสอบไม่พอ'));
t('context: missing data does not throw', typeof L.contextText({}) === 'string');
const ap = L.appSystemPrompt([], ctx);
t('app prompt: in-app wording, LINE button, no line-oa links', ap.includes('ผู้ช่วยแชทในแอป') && ap.includes('คุยกับแอดมินทาง LINE') && !ap.includes('src=line-oa') && !ap.includes('พิมพ์คำว่า "แอดมิน"'));
t('app prompt: has customer data', ap.includes('รอตรวจสลิป'));
const day = { stats: { conversations: 2, line_conversations: 1, app_conversations: 1, messages: 3, ai: 2, preset: 1, handoff: 0, fallback: 0 },
  conversations: [{ channel: 'line', turns: [{ role: 'user', content: 'ราคา' }, { role: 'assistant', content: 'x', src: 'preset:price' }] },
    { channel: 'app', turns: [{ role: 'user', content: 'สลิปผ่านยัง' }, { role: 'assistant', content: 'รอตรวจ', src: 'ai' }] }] };
const tr = L.transcript(day);
t('transcript: both chats, preset tagged, ai untagged', tr.includes('แชท 1 (LINE)') && tr.includes('[preset:price]') && tr.includes('แชท 2 (ในแอป)') && !tr.includes('[ai]'));
t('transcript: capped', L.transcript({ stats: {}, conversations: Array.from({ length: 500 }, () => ({ channel: 'app', turns: [{ role: 'user', content: 'ก'.repeat(400) }] })) }).length <= 60000);
t('summary prompt: stats + no personal data rule', L.summaryPrompt('2026-10-30', day).includes('2 แชท (LINE 1, ในแอป 1)') && L.summaryPrompt('2026-10-30', day).includes('ห้ามใส่อีเมล'));
const T = (text) => ({ kind: 'text', text }), M = { kind: 'media', text: '' };
t('burst: one keyword → preset', JSON.stringify(L.planBurst([T('ราคา')])) === JSON.stringify({ type: 'preset', id: 'price', said: ['ราคา'] }));
t('burst: only pictures → slip', L.planBurst([M, M]).type === 'slip' && L.planBurst([M, M]).said.length === 2);
t('burst: แอดมิน anywhere → hand-off', L.planBurst([T('สวัสดีครับ'), T('แอดมิน')]).type === 'preset' && L.planBurst([T('สวัสดีครับ'), T('แอดมิน')]).id === 'admin');
const b = L.planBurst([T('สวัสดีครับ'), T('ราคา'), T('ซื้อขาดใช้ได้นานไหม')]);
t('burst: several texts → one AI question listing all', b.type === 'ai' && b.question.includes('- สวัสดีครับ') && b.question.includes('- ราคา') && b.question.includes('- ซื้อขาดใช้ได้นานไหม'));
t('burst: said keeps order', b.said.join('|') === 'สวัสดีครับ|ราคา|ซื้อขาดใช้ได้นานไหม');
const bm = L.planBurst([T('โอนแล้วครับ'), M]);
t('burst: text + picture → AI told about the picture', bm.type === 'ai' && bm.question.startsWith('โอนแล้วครับ') && bm.question.includes('แนบในหน้าซื้อเท่านั้น') && bm.said[1] === '[ส่งรูป/ไฟล์]');
t('burst: keyword + picture → AI (not the preset)', L.planBurst([T('ราคา'), M]).type === 'ai');
t('burst: one plain question → asked as is', L.planBurst([T('มีวิชาเอกดนตรีไหม')]).question === 'มีวิชาเอกดนตรีไหม');
const live = { code: 'SOB10', kind: 'amount', value: 10, packages: null, expires_at: '2026-11-14T17:00:00Z', active: true, left: 37 };
const gone = { ...live, active: false, left: 0 };
const pt = L.promoText([live], []);
t('promo: keywords → promo preset, "โค้ด" alone → AI', id('โปร') === 'promo' && id('SOB10') === 'promo' && id('ส่วนลดครับ') === 'promo' && id('โค้ด') === null && id('คีย์') === 'key');
t('promo text: prices after the code', pt.includes('เหลือ 119 บาท (จาก 129)') && !pt.includes('ภาค ก เหลือ') && pt.includes('ภาค ข + วิชาเอก เหลือ 89'));
t('promo text: left, until 14 พ.ย., link applies the code', pt.includes('เหลือ 37 สิทธิ์') && pt.includes('14 พ.ย.') && pt.includes('buy?promo=SOB10&src=line-oa'));
t('promo text: used up → no code offered', !L.promoText([gone], []).includes('SOB10') && L.promoText([gone], []).includes('ยังไม่มีโค้ดส่วนลด'));
t('promo preset uses live state', L.PRESETS.find(p => p.id === 'promo').text([], [live]).includes('SOB10'));
t('prompt: live code listed, dead code forbidden', L.systemPrompt([], [live]).includes('โค้ด SOB10: ลด 10 บาท ทุกแพ็ก เหลือ 37 สิทธิ์') && L.systemPrompt([], [gone]).includes('ห้ามเสนอโค้ดนี้'));
t('prompt: no promos', L.systemPrompt([]).includes('ไม่มีโค้ดส่วนลด'));
t('app prompt: promo link not line-oa', L.appSystemPrompt([], {}, [live]).includes('promo=SOB10&src=app-chat'));
t('percent code with package limit', L.promoText([{ ...live, kind: 'percent', value: 20, packages: ['ALL'] }], []).includes('เหลือ 103 บาท') && !L.promoText([{ ...live, kind: 'percent', value: 20, packages: ['ALL'] }], []).includes('ภาค ก เหลือ'));

// 2 พ.ย.: ข้อมูลจากสรุปแชท (โควตา ซื้อกลุ่ม แอป เปลี่ยนเอก) + ลิงก์ LINE เปิดเบราว์เซอร์นอก
const topics = [{ code: 'B3-THAI', section: 'B', grp: 'B3', name: 'ภาษาไทย', available: 1203 }, { code: 'B3-CHN', section: 'B', grp: 'B3', name: 'ภาษาจีน', available: 100 },
  { code: 'B3-X', section: 'B', grp: 'B3', name: 'ว่าง', available: 0 }, { code: 'A1-X', section: 'A', grp: 'A1', name: 'ภาค ก', available: 999 }];
const lp = L.systemPrompt([], [live], topics), ap2 = L.appSystemPrompt([], {}, [live], topics);
t('LINE links open the external browser', [L.WELCOME_TEXT, L.SLIP_TEXT, L.PRESETS.find(p => p.id === 'buy').text([])].every(x => x.includes('openExternalBrowser=1')) && lp.includes('openExternalBrowser=1'));
t('promo link keeps external flag and promo', L.promoText([live], []).includes('promo=SOB10&src=line-oa&openExternalBrowser=1'));
t('app prompt has no external flag', !ap2.includes("openExternalBrowser") && ap2.includes("src=app-chat"));
t('major counts: B3 with questions only, biggest first', L.majorLines(topics) === 'ภาษาไทย 1,203, ภาษาจีน 100');
t('major counts: vocational majors are labelled', L.majorLines([{ code: 'B3-V-ELEC', section: 'B', grp: 'B3', name: 'ช่างไฟฟ้ากำลัง', available: 205, track: 'vec' }]) === 'ช่างไฟฟ้ากำลัง (สอศ.) 205');
t('prompt lists major counts', lp.includes('ภาษาไทย 1,203'));
t('prompt: daily quota, never unlimited answers', lp.includes('1,000 ข้อ/วัน') && lp.includes('3,000 ข้อ/วัน') && lp.includes('ห้ามบอกว่าไม่จำกัด'));
t('prompt: group buy, change major, web app, not-yet features', ['2 คน ลด 20%', 'เปลี่ยนวิชาเอก', 'ไม่มีใน App Store', 'ยังไม่มี: ลบชุด'].every(x => lp.includes(x)));
t('presets: แอป → install, ซื้อกลุ่ม → group', id('โหลดแอปค่ะ') === 'install' && id('ซื้อกลุ่ม') === 'group' && id('ซื้อคู่ครับ') === 'group');
t('slip reply: steps + Failed to fetch tip', L.SLIP_TEXT.includes('Failed to fetch') && L.SLIP_TEXT.includes('ไม่ต้องโอนซ้ำ'));
t('slip reply: what to do after approval', L.SLIP_TEXT.includes('อนุมัติแล้วเปิด https://sobprep.com/prep?src=line-oa') && L.SLIP_TEXT.includes('ไม่ต้องกรอกคีย์'));
t('lifetime: on sale 28 Dec 00:00 – 4 Jan 23:59 Bangkok only', !L.lifetimeOpen(BEFORE) && L.lifetimeOpen(OPEN) && L.lifetimeOpen(LAST) && !L.lifetimeOpen(AFTER));
t('lifetime: price text shows it with the last day only while on sale', L.priceText([], OPEN).includes('ตลอดชีพ 379 บาท') && L.priceText([], OPEN).includes('ถึง 4 ม.ค. 70') && !L.priceText([], BEFORE).includes('ตลอดชีพ') && !L.priceText([], AFTER).includes('ตลอดชีพ'));
const after16 = [{ package: 'ALL', term: 'year', amount: 219 }, { package: 'ALL', term: 'round', amount: 129 }, { package: 'B', term: 'year', amount: 169 }, { package: 'B', term: 'round', amount: 99 }];
t('new prices from 16 Nov: yearly + 3 months, no ภาค ก', L.priceText(after16, AFTER).includes('รายปี 12 เดือน 219 บาท') && L.priceText(after16, AFTER).includes('รายรอบ 3 เดือน 129 บาท') && L.priceText(after16, AFTER).includes('รายปี 169 บาท · 3 เดือน 99 บาท') && !L.priceText(after16, AFTER).includes('ภาค ก\n•') && !L.priceText(after16, AFTER).includes('📘'));
t('no ภาค ก pack in the price text', !L.priceText([], BEFORE).includes('📘') && !L.priceText([], OPEN).includes('📘'));
t('install: ขอลิ้งโหลดแอบครับ / แอบ / ลิงก์โหลด → install', id('ขอลิ้งโหลดแอบครับ') === 'install' && id('แอบ') === 'install' && id('ลิงก์โหลด') === 'install' && id('ขอราคาครับ') === 'price' && id('ขอบคุณครับ') === null);
t('handoff: install/price answered, others silent', L.answerDuringHandoff(L.planBurst([T('ขอลิ้งโหลดแอบครับ')])) && L.answerDuringHandoff(L.planBurst([T('ราคา')])) && !L.answerDuringHandoff(L.planBurst([T('ซื้อ')])) && !L.answerDuringHandoff(L.planBurst([T('แอดมิน')])) && !L.answerDuringHandoff(L.planBurst([T('แอป'), M])));

// ---------- Messenger ----------
t('fbUser: PSID digits only', L.fbUser('1234567890123') === 'fb:1234567890123' && L.fbUser('U123') === null && L.fbUser(undefined) === null);
const fm = L.forMessenger(L.WELCOME_TEXT);
t('forMessenger: src=fb-msg, no openExternalBrowser', fm.includes('src=fb-msg') && !fm.includes('openExternalBrowser') && !fm.includes('line-oa'));
const msp = L.messengerSystemPrompt(after16);
t('messenger prompt: Messenger, fb-msg links only', msp.includes('Messenger') && !msp.includes('line-oa') && !msp.includes('openExternalBrowser') && !msp.includes('แชท LINE ของ'));
const long = Array.from({ length: 60 }, (_, i) => 'ย่อหน้า ' + i + ' ' + 'ก'.repeat(80)).join('\n\n');
const parts = L.splitMessenger(long);
t('splitMessenger: ≤2000 each, ≤3 parts', parts.every(p => p.length <= 2000) && parts.length <= 3 && parts.length >= 2);
t('splitMessenger: short stays one', L.splitMessenger('สวัสดี').length === 1);
const A = '999';
t('fbAction: text', JSON.stringify(L.fbAction({ sender: { id: '12345678' }, message: { text: ' ราคา ' } }, A)) === JSON.stringify({ type: 'message', user: 'fb:12345678', kind: 'text', text: 'ราคา' }));
t('fbAction: image = media, sticker = quiet', L.fbAction({ sender: { id: '12345678' }, message: { attachments: [{ type: 'image' }] } }, A)?.kind === 'media'
  && L.fbAction({ sender: { id: '12345678' }, message: { sticker_id: 369239263222822, attachments: [{ type: 'image' }] } }, A) === null);
t('fbAction: echo from inbox = handoff, own echo = skip', L.fbAction({ sender: { id: '1' }, recipient: { id: '12345678' }, message: { is_echo: true, app_id: 263902037430900, text: 'x' } }, A)?.type === 'handoff'
  && L.fbAction({ recipient: { id: '12345678' }, message: { is_echo: true, app_id: 999, text: 'x' } }, A) === null
  && L.fbAction({ recipient: { id: '12345678' }, message: { is_echo: true, text: 'x' } }, '') === null);
t('fbAction: get started = welcome', L.fbAction({ sender: { id: '12345678' }, postback: { payload: 'GET_STARTED', title: 'เริ่มต้นใช้งาน' } }, A)?.type === 'welcome');
const day3 = { stats: { conversations: 3, line_conversations: 1, app_conversations: 1, messenger_conversations: 1 }, conversations: [{ channel: 'messenger', turns: [{ role: 'user', content: 'ราคา' }] }] };
t('summary: messenger counted + labelled', L.summaryPrompt('2026-12-07', day3).includes('Messenger 1') && L.transcript(day3).includes('(Messenger)'));
// ซื้อกลุ่ม: ยอดรวมจริง + ถามซ้ำภายใน 10 นาที → แอดมิน (ops action 258)
const LIVE = [{ package: 'ALL', term: 'round', amount: 129 }, { package: 'ALL', term: 'year', amount: 219 }, { package: 'B', term: 'round', amount: 99 }, { package: 'B', term: 'year', amount: 169 }];
const gq = L.groupQuotes(LIVE);
t('group quotes: same rounding as prep.seat_price', gq.find(q => q.seats === 2 && q.package === 'ALL' && q.term === 'year').total === 350
  && gq.find(q => q.seats === 5 && q.package === 'B' && q.term === 'round').per_seat === 69 && gq.find(q => q.seats === 2 && q.package === 'ALL' && q.term === 'round').total === 206);
const g = L.groupText(gq);
t('group text: real totals per pack, year before round', g.includes('รวม 350 บาท (คนละ 175)') && g.includes('รวม 345 บาท (คนละ 69)') && g.indexOf('รายปี รวม 350') < g.indexOf('3 เดือน รวม 206') && g.includes('ใช้ร่วมกับโค้ดส่วนลดไม่ได้'));
t('group text: inactive pack A never shown', !L.groupText([{ seats: 2, name: 'x', emoji: '🔥', pct_off: 20, package: 'A', term: 'round', per_seat: 39, total: 78 }]).includes('78'));
t('group preset: DB quotes win, prices fallback otherwise', L.PRESETS.find(p => p.id === 'group').text(LIVE, [], [{ seats: 3, name: 'ทดสอบ', emoji: '✨', pct_off: 25, package: 'ALL', term: 'year', per_seat: 164, total: 492 }]).includes('รวม 492 บาท')
  && L.PRESETS.find(p => p.id === 'group').text(LIVE, [], []).includes('รวม 350 บาท'));
const NOW = Date.parse('2026-12-05T10:00:00+07:00');
const H = (src, mins) => [{ role: 'user', content: 'ซื้อกลุ่ม' }, { role: 'assistant', content: '...', src, at: NOW - mins * 60_000 }];
t('repeat group within 10 min → handoff', L.repeatedPreset(H('preset:group', 3), 'group', NOW) && !L.repeatedPreset(H('preset:group', 11), 'group', NOW)
  && !L.repeatedPreset(H('preset:price', 1), 'group', NOW) && !L.repeatedPreset([{ role: 'assistant', content: '...', src: 'preset:group' }], 'group', NOW) && !L.repeatedPreset(null, 'group', NOW));
const TP = [{ code: 'A1', section: 'A', grp: 'A1', name: 'x', track: null, available: 3237 }, { code: 'B1', section: 'B', grp: 'B1', name: 'y', track: null, available: 2348 },
  { code: 'B3-V-ELEC', section: 'B', grp: 'B3', name: 'ช่างไฟฟ้ากำลัง', track: null, available: 400 }, { code: 'B3-THAI', section: 'B', grp: 'B3', name: 'ภาษาไทย', track: null, available: 1175 },
  { code: 'B3-BUS', section: 'B', grp: 'B3', name: 'ธุรกิจ', track: 'obec', available: 0 }];
t('bankLine sums live counts, floors to 100', L.bankLine(TP) === 'กว่า 7,100 ข้อ: ภาค ก กว่า 3,200 ข้อ, ภาค ข กว่า 2,300 ข้อ, วิชาเอกกว่า 1,500 ข้อ' && L.bankLine([]).includes('15,000'));
t('majorRule counts majors with questions; B3-V-* is สอศ. even with track null', L.majorRule(TP).includes('สพฐ. 1 วิชา, สอศ. 1 สาขา') && !L.majorRule([]).includes('0 วิชา'));
t('majorLines tags B3-V-ELEC as สอศ.', L.majorLines(TP).includes('ช่างไฟฟ้ากำลัง (สอศ.) 400') && !L.majorLines(TP).includes('ธุรกิจ'));
// ขอดูตัวอย่าง / รีวิว: จับแบบมีคำอยู่ในประโยค (ops action 310)
t('sample: word inside a sentence', ['มีเนื้อหาให้ดูตัวอย่างใหม่', 'ขอตัวอย่างข้อสอบหน่อยค่ะ', 'ทดลองใช้ก่อนได้ไหม', 'อยากลองทำก่อนครับ', 'แล้วมีตัวอย่างให้ดูไหม', 'ตัวอย่าง'].every(m => id(m) === 'sample'));
t('review: word inside a sentence, wins over sample', ['ขอเครดิสคนที่เคยซื้อด้วยครับ ขอรีวิว', 'มีรีวิวไหมคะ', 'ขอเครดิตหน่อย', 'ขอดูรีวิวกับตัวอย่าง'].every(m => id(m) === 'review'));
t('sample/review words that are not a request → AI', ['ลองทำแล้วคะแนนไม่ขึ้น', 'ทดลองฟรีหมดแล้วทำไงต่อ', 'กดลองทำไม่ได้', 'จ่ายด้วยบัตรเครดิตได้ไหม', 'อยากเขียนรีวิวให้ค่ะ', 'มีตัวอย่างแผนการสอนไหม', 'ทดลอง จะสอบเข้าม.1',
  'ขอตัวอย่างข้อสอบ อาชีวะ หน่อย  สัก 5-6 ข้อ  แล้วก็ตัวอย่างเอกอิ้งที่มีในระบบ สัก 2-3 ข้อ'].every(m => id(m) === null));
t('sample does not steal other presets', id('สอบจำลอง') === 'mock' && id('แอดมิน') === 'admin' && L.planBurst([T('ขอดูตัวอย่าง'), T('แอดมิน')]).id === 'admin');
t('handoff: sample answered, review silent', L.answerDuringHandoff(L.planBurst([T('มีเนื้อหาให้ดูตัวอย่างใหม่')])) && !L.answerDuringHandoff(L.planBurst([T('มีรีวิวไหม')])));
const pre = (k) => L.PRESETS.find(p => p.id === k).text([]);
t('sample text: free quota + links; review text: #reviews', ['3 ชุด', '40 ข้อ', '10 ข้อ', 'sobprep.com/prep?src=line-oa'].every(x => pre('sample').includes(x)) && /welcome\/\?src=line-oa\S*#reviews/.test(pre('review')));
t('review link on Messenger / in-app prompt', L.forMessenger(pre('review')).includes('welcome/?src=fb-msg#reviews') && L.appSystemPrompt([], {}).includes('welcome/?src=app-chat#reviews'));
console.log(bad ? `${bad}/${n} FAILED` : `all ${n} passed`);
process.exit(bad ? 1 : 0);
