const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeMessages, requestBody, readReply } = require('../../assets/js/chat.js');
const user = content => ({role: 'user', content});

test('sanitize stored records and cap retained history', () => {
  assert.deepEqual(sanitizeMessages([null, {}, user(' '), user('hi'), {role:'system', content:'x'}]), [user('hi')]);
  assert.equal(sanitizeMessages(Array(80).fill(user('x'))).length, 50);
  assert.equal(sanitizeMessages([user('x'.repeat(5000))])[0].content.length, 4000);
});

test('budget serialized UTF-8 including escapes, keep recent whole turns and latest prompt', () => {
  const history = Array.from({length: 50}, (_, i) => ({
    role: i % 2 ? 'assistant' : 'user', content: '日"\n'.repeat(1000)
  }));
  history.push(user('次の質問'));
  const body = requestBody(history);
  const {messages} = JSON.parse(body);
  assert.ok(Buffer.byteLength(body) <= 65536);
  assert.ok(messages.length > 1 && messages.length <= 50);
  assert.deepEqual(messages, history.slice(-messages.length));
  assert.equal(messages[0].role, 'user');
});

function reply(...events) {
  const bytes = new TextEncoder().encode(events.map(e => 'data: ' + JSON.stringify(e)).join('\r\n\r\n'));
  return new ReadableStream({start(controller) {
    for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
    controller.close();
  }});
}
test('read split Japanese text and an unterminated final completion frame', async () => {
  let text = '';
  await readReply(reply({text:'回'}, {text:'答'}, {done:true}), token => text += token);
  assert.equal(text,'回答');
});
test('empty, interrupted and explicitly failed responses do not count as replies', async () => {
  for (const stream of [reply({done:true}), reply({text:'partial'}), reply({text:'partial'}, {error:'upstream'})]) {
    await assert.rejects(readReply(stream, () => {}));
  }
});
