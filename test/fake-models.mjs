// Имитация на моделите за теста: истинските Claude Code и Codex говорят с нея вместо с интернет.
import { createServer } from 'node:http';
export const seen = [];
export function fakeModels(script, port) {
  const s = createServer(async (req, res) => {
    let b = ''; for await (const c of req) b += c; let q = {}; try { q = JSON.parse(b); } catch { /* празно */ }
    const claude = req.url.includes('/v1/messages');
    if (req.url.includes('count_tokens')) return res.writeHead(200, { 'content-type': 'application/json' }).end('{"input_tokens":10}');
    if (!claude && !req.url.includes('/responses')) return res.writeHead(404).end('{}');
    seen.push({ claude, q });
    const step = script(q, claude ? 'claude' : 'codex');
    if (step.http) return res.writeHead(step.http, { 'content-type': 'application/json' }).end(JSON.stringify(step.body));
    const calls = (step.calls || []).map((c, i) => ({ id: 'toolu_' + Math.random().toString(36).slice(2, 12) + i, ...c }));
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const ev = (t, d) => res.write(`event: ${t}\ndata: ${JSON.stringify({ type: t, ...d })}\n\n`);
    if (claude) {
      ev('message_start', { message: { id: 'msg_' + Math.random().toString(36).slice(2), type: 'message', role: 'assistant', model: q.model, content: [], stop_reason: null, usage: { input_tokens: 100, output_tokens: 1 } } });
      let i = 0;
      if (step.text) { ev('content_block_start', { index: i, content_block: { type: 'text', text: '' } }); ev('content_block_delta', { index: i, delta: { type: 'text_delta', text: step.text } }); ev('content_block_stop', { index: i++ }); }
      for (const c of calls) { ev('content_block_start', { index: i, content_block: { type: 'tool_use', id: c.id, name: c.name, input: {} } }); ev('content_block_delta', { index: i, delta: { type: 'input_json_delta', partial_json: JSON.stringify(c.input) } }); ev('content_block_stop', { index: i++ }); }
      ev('message_delta', { delta: { stop_reason: calls.length ? 'tool_use' : 'end_turn' }, usage: { output_tokens: 20 } }); ev('message_stop', {});
    } else {
      const out = [];
      ev('response.created', { response: { id: 'r1' } });
      if (step.text) out.push({ type: 'message', role: 'assistant', id: 'm' + Math.random().toString(36).slice(2), content: [{ type: 'output_text', text: step.text }] });
      for (const c of calls) out.push(c.custom ? { type: 'custom_tool_call', call_id: c.id, name: c.name, input: c.input } : { type: 'function_call', call_id: c.id, name: c.name, ...(c.namespace ? { namespace: c.namespace } : {}), arguments: JSON.stringify(c.input) });
      for (const item of out) ev('response.output_item.done', { item });
      ev('response.completed', { response: { id: 'r1', usage: { input_tokens: 100, input_tokens_details: { cached_tokens: 0 }, output_tokens: 20, output_tokens_details: { reasoning_tokens: 0 }, total_tokens: 120 } } });
    }
    res.end();
  });
  return new Promise(r => s.listen(port, '127.0.0.1', () => r(s)));
}
