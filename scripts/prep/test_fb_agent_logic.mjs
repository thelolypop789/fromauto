// Unit tests for the helpers of prep-fb-agent (node scripts/prep/test_fb_agent_logic.mjs, run from the repo root).
import ts from 'typescript';
import fs from 'fs';
const src = fs.readFileSync('supabase/functions/prep-fb-agent/logic.ts', 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
fs.writeFileSync('/tmp/prep_fb_agent_logic.mjs', js);
const L = await import('/tmp/prep_fb_agent_logic.mjs');
let n = 0, bad = 0; const t = (name, c) => { n++; if (!c) { bad++; console.log('FAIL', name); } };
t('190 = token problem', L.explainGraphError(400, { message: 'x', code: 190 }).tokenProblem === true);
t('401 = token problem', L.explainGraphError(401, undefined).tokenProblem === true);
t('200 permission = token problem', L.explainGraphError(403, { message: 'x', code: 200 }).tokenProblem === true);
t('rate limit retry later', L.explainGraphError(400, { message: 'x', code: 4 }).retryLater === true);
t('spam block retry later', L.explainGraphError(400, { message: 'x', code: 368 }).retryLater === true);
t('500 retry later', L.explainGraphError(500, undefined).retryLater === true);
const other = L.explainGraphError(400, { message: 'bad image', code: 100 });
t('other: neither flag, message has code', !other.tokenProblem && !other.retryLater && other.message.includes('100'));
t('safePath ok', L.safePath('posts/day1-a.png') === 'posts/day1-a.png');
t('safePath rejects ..', L.safePath('../x.png') === null && L.safePath('a/../b.png') === null);
t('safePath rejects leading /', L.safePath('/etc/passwd') === null);
t('safePath rejects spaces/unicode/non-string', L.safePath('a b.png') === null && L.safePath('ก.png') === null && L.safePath(5) === null);
t('mime', L.mimeFor('a.JPG') === 'image/jpeg' && L.mimeFor('a.png') === 'image/png' && L.mimeFor('a.webp') === 'image/webp');
t('cleanText collapses blank lines', L.cleanText('a\r\n\r\n\r\n\r\nb  \n') === 'a\n\nb');
t('cleanText null', L.cleanText(null) === '');
const pd = L.pageDays([{ name: 'page_impressions_unique', period: 'day', values: [{ value: 10, end_time: '2026-12-05T08:00:00+0000' }, { value: 12, end_time: '2026-12-06T08:00:00+0000' }] },
  { name: 'page_follows', period: 'day', values: [{ value: 300, end_time: '2026-12-06T08:00:00+0000' }] },
  { name: 'x', period: 'week', values: [{ value: 1, end_time: '2026-12-06T08:00:00+0000' }] }]);
t('pageDays maps end_time to previous Bangkok day', pd['2026-12-04']?.page_impressions_unique === 10 && pd['2026-12-05']?.page_impressions_unique === 12 && pd['2026-12-05']?.page_follows === 300);
t('pageDays skips non-day periods', !Object.values(pd).some((d) => 'x' in d));
t('pageDays tolerates junk', Object.keys(L.pageDays([{ name: 'a', values: [{ value: 'n', end_time: 'bad' }] }, null])).length === 0);
const pv = L.postValues([{ name: 'post_clicks', values: [{ value: 7 }] }, { name: 'post_x', values: [{ value: { a: 1 } }] }]);
t('postValues numbers + flattened objects', pv.post_clicks === 7 && pv['post_x.a'] === 1 && !('post_x' in pv));
t('postValues drops arrays/strings', Object.keys(L.postValues([{ name: 'a', values: [{ value: [1] }] }, { name: 'b', values: [{ value: 's' }] }])).length === 0);
t('safeVideoPath: mp4/mov only, no traversal', L.safeVideoPath('reels/a-1.mp4') === 'reels/a-1.mp4' && L.safeVideoPath('a.png') === null && L.safeVideoPath('../a.mp4') === null && L.safeVideoPath('/a.mp4') === null);
t('reelState published', L.reelState({ video_status: 'ready', publishing_phase: { status: 'complete', publish_status: 'published', publish_time: 1796700000 } }).state === 'published');
t('reelState scheduled → moved with time', (() => { const r = L.reelState({ video_status: 'ready', publishing_phase: { publish_status: 'scheduled', publish_time: 1796700000 } }); return r.state === 'moved' && r.when === new Date(1796700000000).toISOString(); })());
t('reelState processing → waiting', L.reelState({ video_status: 'processing', publishing_phase: { status: 'not_started' } }).state === 'waiting' && L.reelState(undefined).state === 'waiting');
t('reelState error/expired → gone', L.reelState({ video_status: 'error' }).state === 'gone' && L.reelState({ video_status: 'expired' }).state === 'gone' && L.reelState({ video_status: 'ready', publishing_phase: { status: 'error' } }).state === 'gone');
console.log(n - bad + '/' + n, 'passed'); process.exit(bad ? 1 : 0);
