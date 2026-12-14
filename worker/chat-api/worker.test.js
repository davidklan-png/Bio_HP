import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODELS,
  SYSTEM_PROMPT,
  takeQuota,
  buildAnthropicPayload,
  buildCacheControl,
  cacheStatusHeader,
  default as worker,
  isOriginAllowed,
  parseAllowedOrigins,
  parseSSEChunk,
  resolveModel,
  validateRequest,
} from './worker.js';

test('portfolio prompt reflects the current employment model and retired metrics', () => {
  assert.match(SYSTEM_PROMPT, /Dazbeez GK/);
  assert.match(SYSTEM_PROMPT, /Dazbeez GK.*(?:February 1, 2020|1 February 2020)/is);
  assert.match(SYSTEM_PROMPT, /from inception.*Smart Partners.*AIG.*Manulife/is);
  assert.match(SYSTEM_PROMPT, /Smart Partners/);
  assert.match(SYSTEM_PROMPT, /Manulife Japan.*December 2021/is);
  assert.match(SYSTEM_PROMPT, /dklan@dazbeez\.com/);
  assert.doesNotMatch(SYSTEM_PROMPT, /admin@dazbeez\.com/);
  assert.doesNotMatch(SYSTEM_PROMPT, /hundreds of MB/i);
  assert.doesNotMatch(SYSTEM_PROMPT, /40% time-to-launch/i);
});

test('portfolio prompt states both owner-confirmed Manulife assignments', () => {
  assert.match(
    SYSTEM_PROMPT,
    /Previous assignment: Application Project Manager at Manulife Japan, contracted through Smart Partners \(December 2021-November 2025\)\. Current assignment: Infrastructure Project Manager at Manulife Japan, contracted through Smart Partners \(November 2025-present\)\./,
  );
  assert.doesNotMatch(SYSTEM_PROMPT, /Current assignment: Application Project Manager/);
});

test('portfolio prompt carries the owner-approved mainframe migration description', () => {
  assert.match(
    SYSTEM_PROMPT,
    /David owned the active policy data migration stream within an enterprise-scale legacy mainframe migration and decommissioning program\. The approximately 200-person full SDLC program focused on data quality and integration testing as key deliverables for the migration\./,
  );
  assert.doesNotMatch(SYSTEM_PROMPT, /As Application Project Manager/);
  assert.doesNotMatch(SYSTEM_PROMPT, /functional improvements and new features/i);
  assert.match(SYSTEM_PROMPT, /Subsequent projects consolidated and standardized Active Directory/i);
  assert.match(SYSTEM_PROMPT, /BAU handover to Global Operations is in progress/i);
});

test('portfolio prompt reflects the corrected client chronology and drops unattributed outcomes', () => {
  assert.match(SYSTEM_PROMPT, /April 2011–June 2012.*AXA/s);
  assert.match(SYSTEM_PROMPT, /2013–2015.*AIG Business Partners/s);
  assert.match(SYSTEM_PROMPT, /2015–2021.*AIG Technology/s);
  assert.doesNotMatch(SYSTEM_PROMPT, /zero critical data loss/i);
  assert.doesNotMatch(SYSTEM_PROMPT, /1,200\+ servers/i);
  assert.doesNotMatch(SYSTEM_PROMPT, /three days to under one/i);
  assert.match(SYSTEM_PROMPT, /January–September 2003.*Asano Taiko/is);
  assert.match(SYSTEM_PROMPT, /September 2003–2004.*Com-One/is);
});

test('portfolio prompt attributes the AIG and Manulife programs correctly', () => {
  assert.match(SYSTEM_PROMPT, /PEGA/);
  assert.doesNotMatch(SYSTEM_PROMPT, /Pegasus/i);
  assert.match(SYSTEM_PROMPT, /AIU\/FFM merger/);
  assert.match(SYSTEM_PROMPT, /Optimization Program/);
  assert.match(SYSTEM_PROMPT, /Manulife.*data migration stream.*mainframe/is);
  assert.match(SYSTEM_PROMPT, /Hong Kong to Japan/);
  assert.match(SYSTEM_PROMPT, /July 2012–January 2013.*PMP/s);
});

test('portfolio prompt preserves attributed scale, ownership, and merger outcomes', () => {
  assert.match(SYSTEM_PROMPT, /active policy data migration stream/i);
  assert.match(SYSTEM_PROMPT, /200-person.*full SDLC/i);
  assert.match(SYSTEM_PROMPT, /data quality and integration testing/i);
  assert.match(SYSTEM_PROMPT, /entire cutover week/i);
  assert.match(SYSTEM_PROMPT, /150 optimization targets/i);
  assert.match(SYSTEM_PROMPT, /60% reduction in infrastructure costs/i);
  assert.match(SYSTEM_PROMPT, /Japan.*APAC.*Global/s);
});

test('portfolio prompt describes incident intelligence as a governed BAU transition', () => {
  assert.match(SYSTEM_PROMPT, /Production AI Monitoring/i);
  assert.match(SYSTEM_PROMPT, /Japan to Global Operations/i);
  assert.match(SYSTEM_PROMPT, /runbooks and documentation/i);
  assert.match(SYSTEM_PROMPT, /shadowing.*reverse-shadowing.*operational handover/is);
  assert.doesNotMatch(SYSTEM_PROMPT, /Replaced manual reporting/i);
});

test('portfolio prompt distinguishes the two Manulife AI systems and their maturity', () => {
  assert.match(SYSTEM_PROMPT, /AI monitoring.*production/is);
  // 60 is the monitoring scope (DKlan-Pro delivery.monitoring-scope-public), never coverage.
  assert.match(SYSTEM_PROMPT, /60-application monitoring scope/i);
  assert.doesNotMatch(SYSTEM_PROMPT, /across 60 applications|monitoring across 60|60 applications onboarded/i);
  assert.match(SYSTEM_PROMPT, /URL.*synthetic monitoring.*centralized logging.*Rapid Recovery/is);
  assert.match(SYSTEM_PROMPT, /PM Second Brain.*pilot/is);
  assert.match(SYSTEM_PROMPT, /Objective.*Key Result.*Workstream.*Task.*Owner.*Team.*Risk\/Issue.*Priority/is);
  assert.match(SYSTEM_PROMPT, /React\/Quartz dashboard/i);
  assert.match(SYSTEM_PROMPT, /human review.*weekly status report/is);
  assert.match(SYSTEM_PROMPT, /Confluence and SharePoint/i);
  assert.match(SYSTEM_PROMPT, /handover is in progress/i);
});

test('portfolio prompt reflects confirmed education, languages, certifications, and project maturity', () => {
  assert.match(SYSTEM_PROMPT, /Bachelor of Business Administration.*Management Information Systems.*University of Hawaiʻi at Mānoa/is);
  assert.match(SYSTEM_PROMPT, /English.*Native/is);
  assert.match(SYSTEM_PROMPT, /Japanese.*Conversational/is);
  assert.match(
    SYSTEM_PROMPT,
    /David received the SAFe Release Train Engineer \(RTE\) and SAFe Agilist \(SA\) certifications in October 2024\. Current renewal status has not been confirmed\./,
  );
  assert.match(SYSTEM_PROMPT, /Do not describe them as current\./);
  assert.doesNotMatch(SYSTEM_PROMPT, /SAFe Scrum Master/);
  assert.doesNotMatch(SYSTEM_PROMPT, /Leading SAFe/);
  assert.doesNotMatch(SYSTEM_PROMPT, /maintain or renew/);
  assert.match(SYSTEM_PROMPT, /JTES.*In development/is);
  assert.match(SYSTEM_PROMPT, /Keibamon.*Pilot.*test users/is);
  assert.match(SYSTEM_PROMPT, /Dazbeez Receipts.*Production.*users/is);
  assert.match(SYSTEM_PROMPT, /Project Kōsa.*invite-only pilot.*test users/is);
  assert.match(SYSTEM_PROMPT, /Kenkoumon.*Paused/is);
  assert.match(SYSTEM_PROMPT, /Kanrimon.*Pilot/is);
  assert.match(SYSTEM_PROMPT, /Keirimon.*mascot.*JTES.*Dazbeez Receipts/is);
  assert.doesNotMatch(SYSTEM_PROMPT, /Keirimon.*assistant/i);
  assert.doesNotMatch(SYSTEM_PROMPT, /bug-bounty|bug bounty/i);
});

test('validateRequest rejects missing/empty messages', () => {
  assert.equal(validateRequest({}, 50).ok, false);
  assert.equal(validateRequest({ messages: [] }, 50).ok, false);
  assert.equal(validateRequest(null, 50).ok, false);
});

test('validateRequest enforces max length', () => {
  const msgs = Array.from({ length: 51 }, () => ({ role: 'user', content: 'x' }));
  const r = validateRequest({ messages: msgs }, 50);
  assert.equal(r.ok, false);
  assert.match(r.error, /too many messages/);
});

test('validateRequest rejects bad roles and non-string content', () => {
  assert.equal(
    validateRequest({ messages: [{ role: 'system', content: 'x' }] }, 50).ok,
    false,
  );
  assert.equal(
    validateRequest({ messages: [{ role: 'user', content: 42 }] }, 50).ok,
    false,
  );
});

test('validateRequest rejects empty and oversized content', () => {
  assert.equal(
    validateRequest({ messages: [{ role: 'user', content: '   ' }] }, 50, 10).ok,
    false,
  );
  assert.equal(
    validateRequest({ messages: [{ role: 'user', content: 'x'.repeat(11) }] }, 50, 10).ok,
    false,
  );
});

test('validateRequest requires the latest message to come from the user', () => {
  assert.equal(
    validateRequest({ messages: [{ role: 'assistant', content: 'hi' }] }, 50).ok,
    false,
  );
  assert.equal(
    validateRequest(
      { messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'yo' }] },
      50,
    ).ok,
    false,
  );
});

test('validateRequest accepts well-formed payload', () => {
  const r = validateRequest(
    { messages: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'yo' }] },
    50,
  );
  assert.equal(r.ok, false);
  assert.equal(validateRequest({ messages: [{ role: 'user', content: 'hi' }] }, 50).ok, true);
});

test('quota survives reuse, isolates counters and resets at the next window', () => {
  class KV extends Map { put(key, value) { this.set(key, value); } }
  const a = new KV(), b = new KV();
  assert.equal(takeQuota(a, 2, 100, 123), true);
  assert.equal(takeQuota(a, 2, 100, 124), true);
  assert.equal(takeQuota(a, 2, 100, 199), false);
  assert.equal(takeQuota(b, 2, 100, 199), true);
  assert.equal(takeQuota(a, 2, 100, 200), true);
});

test('resolveModel defaults to sonnet when MODEL is unset', () => {
  assert.equal(resolveModel({}), MODELS.sonnet);
});

test('resolveModel selects haiku when MODEL=haiku', () => {
  assert.equal(resolveModel({ MODEL: 'haiku' }), MODELS.haiku);
  assert.equal(resolveModel({ MODEL: 'HAIKU' }), MODELS.haiku);
});

test('resolveModel falls back to sonnet for unknown keys', () => {
  assert.equal(resolveModel({ MODEL: 'opus' }), MODELS.sonnet);
});

test('MODELS contains the latest Haiku 4.5 ID', () => {
  assert.equal(MODELS.haiku, 'claude-haiku-4-5-20251001');
});

test('parseSSEChunk extracts text_delta text from Anthropic streaming event', () => {
  const event = JSON.stringify({
    type: 'content_block_delta',
    index: 0,
    delta: { type: 'text_delta', text: 'Hello' },
  });
  const result = parseSSEChunk(`data: ${event}\n`);
  assert.deepEqual(result, {text: 'Hello'});
});

test('parseSSEChunk skips non-text_delta events', () => {
  const event = JSON.stringify({ type: 'message_start', message: {} });
  const result = parseSSEChunk(`data: ${event}\n`);
  assert.equal(result, null);
});

test('parseSSEChunk handles empty string delta without crashing', () => {
  const event = JSON.stringify({
    type: 'content_block_delta',
    index: 0,
    delta: { type: 'text_delta', text: '' },
  });
  const result = parseSSEChunk(`data: ${event}\n`);
  assert.deepEqual(result, {text: ''});
});

test('parseAllowedOrigins handles comma-separated origins', () => {
  assert.deepEqual(parseAllowedOrigins('https://a.test, https://b.test'), [
    'https://a.test',
    'https://b.test',
  ]);
});

test('isOriginAllowed allows missing origin but rejects unknown origins', () => {
  const allowed = ['https://kinokoholic.com'];
  assert.equal(isOriginAllowed(null, allowed), true);
  assert.equal(isOriginAllowed('https://kinokoholic.com', allowed), true);
  assert.equal(isOriginAllowed('https://evil.example', allowed), false);
});

test('buildCacheControl defaults to 5-minute automatic caching', () => {
  assert.deepEqual(buildCacheControl({}), { type: 'ephemeral' });
});

test('buildCacheControl supports opt-out and 1-hour ttl', () => {
  assert.equal(buildCacheControl({ ENABLE_PROMPT_CACHE: 'false' }), null);
  assert.deepEqual(buildCacheControl({ PROMPT_CACHE_TTL: '1h' }), { type: 'ephemeral', ttl: '1h' });
});

test('cacheStatusHeader exposes cache state without usage details', () => {
  assert.equal(cacheStatusHeader({}), 'enabled; ttl=5m');
  assert.equal(cacheStatusHeader({ PROMPT_CACHE_TTL: '1h' }), 'enabled; ttl=1h');
  assert.equal(cacheStatusHeader({ ENABLE_PROMPT_CACHE: 'false' }), 'disabled');
});

test('buildAnthropicPayload includes automatic prompt caching when enabled', () => {
  const payload = buildAnthropicPayload(
    { MODEL: 'haiku', PROMPT_CACHE_TTL: '5m' },
    [{ role: 'user', content: 'What did David build?' }],
  );
  assert.equal(payload.model, MODELS.haiku);
  assert.deepEqual(payload.cache_control, { type: 'ephemeral' });
  assert.equal(payload.stream, true);
});

test('fetch rejects disallowed browser origins before upstream call', async () => {
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    throw new Error('should not call upstream');
  };
  try {
    const response = await worker.fetch(
      new Request('https://kinokoholic.com/api/chat', {
        method: 'POST',
        headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }),
      }),
      { ALLOWED_ORIGIN: 'https://kinokoholic.com', ANTHROPIC_API_KEY: 'test-key' },
    );
    assert.equal(response.status, 403);
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('fetch rejects non-json content types', async () => {
  const response = await worker.fetch(
    new Request('https://kinokoholic.com/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'hello',
    }),
    { ANTHROPIC_API_KEY: 'test-key' },
  );
  assert.equal(response.status, 415);
});

test('fetch rejects oversized request bodies', async () => {
  const response = await worker.fetch(
    new Request('https://kinokoholic.com/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'x'.repeat(20) }] }),
    }),
    { ANTHROPIC_API_KEY: 'test-key', MAX_BODY_BYTES: '10' },
  );
  assert.equal(response.status, 413);
});

test('fetch sends cached Anthropic payload upstream', async () => {
  const originalFetch = globalThis.fetch;
  let upstreamPayload = null;
  globalThis.fetch = async (_url, init) => {
    upstreamPayload = JSON.parse(init.body);
    const upstream = [
      'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi"}}\n\n',
    ].join('');
    return new Response(upstream, { status: 200 });
  };
  try {
    const response = await worker.fetch(
      new Request('https://kinokoholic.com/api/chat', {
        method: 'POST',
        headers: { Origin: 'https://kinokoholic.com', 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }),
      }),
      {
        ALLOWED_ORIGIN: 'https://kinokoholic.com',
        ANTHROPIC_API_KEY: 'test-key',
        CHAT_QUOTA: allow,
        PROMPT_CACHE_TTL: '1h',
      },
    );
    assert.equal(response.status, 200);
    assert.deepEqual(upstreamPayload.cache_control, { type: 'ephemeral', ttl: '1h' });
    assert.equal(upstreamPayload.messages[0].content, 'hi');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

const request = () => new Request('https://example.org/api/chat', {
  method:'POST', headers:{'Content-Type':'application/json'},
  body:JSON.stringify({messages:[{role:'user',content:'hi'}]}),
});
const allow = {getByName: () => ({take: async () => true})};
test('shared hourly and daily quotas gate model calls', async () => {
  for (const denied of ['ip:', 'daily']) {
    const CHAT_QUOTA = {getByName: name => ({take: async () => !name.startsWith(denied)})};
    const response = await worker.fetch(request(), {CHAT_QUOTA});
    assert.equal(response.status,429);
  }
});
test('malformed messages return a validation error', () => {
  assert.equal(validateRequest({messages:[null]},50).status,400);
});
test('stream completion requires text and message_stop and forwards upstream failures', async t => {
  const delta = 'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi"}}\n\n';
  const stop = 'data: {"type":"message_stop"}';
  const error = 'data: {"type":"error"}\n\n';
  for (const [stream,ok] of [[delta+stop,true],[delta,false],[stop,false],[delta+error,false],[error,false]]) {
    t.mock.method(globalThis,'fetch',async () => new Response(stream));
    const res = await worker.fetch(request(),{ANTHROPIC_API_KEY:'mock',CHAT_QUOTA:allow});
    const frames = (await res.text()).trim().split('\n\n').map(s => JSON.parse(s.slice(6)));
    assert.equal(!!frames.at(-1).done,ok);
    assert.equal(!!frames.at(-1).error,!ok);
    t.mock.restoreAll();
  }
});
