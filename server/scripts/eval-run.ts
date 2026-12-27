import { APICallError } from '@ai-sdk/provider';
import {
  DefaultChatTransport, getToolName, isToolUIPart, type LanguageModel, readUIMessageStream,
  type UIMessage, wrapLanguageModel,
} from 'ai';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { ROOT } from '../config.js';
import { userIdForToken } from '../services/auth.js';
import { seedCatalog } from '../services/catalog-seed.js';
import { setOpeningClockForEvals } from '../services/clock.js';
import { getProfile } from '../services/profile.js';
import { type Intent, judge, type Turn } from './eval-checks.js';

export interface Options {
  mongoUri: string; model: LanguageModel; modelName: string; outDir: string; readme?: string;
  ids?: number[]; limit: number; rpm: number; fresh: boolean; price?: { input: number; output: number };
}
interface Result {
  id: number; text: string; success: boolean; violations: string[]; reasons: string[];
  turns: number; toolCalls: number; latencyMs: number; inputTokens: number; outputTokens: number;
}

/** Paces and retries model calls, counts tokens, and remembers infrastructure failures. */
function meter(model: LanguageModel, rpm: number) {
  const m = { input: 0, output: 0, waitedMs: 0, failure: '', quota: false };
  let next = 0;
  const wait = async (ms: number) => {
    if (ms > 0) { m.waitedMs += ms; await sleep(ms); }
  };
  const wrapped = wrapLanguageModel({
    model: model as never,
    middleware: {
      specificationVersion: 'v4',
      wrapStream: async ({ doStream }) => {
        for (let attempt = 0; ; attempt++) {
          await wait(next - Date.now());
          next = Date.now() + 60_000 / rpm;
          try {
            const res = await doStream();
            const stream = res.stream.pipeThrough(new TransformStream<any, any>({
              transform(chunk, controller) {
                if (chunk.type === 'finish') {
                  m.input += chunk.usage.inputTokens.total ?? 0;
                  m.output += chunk.usage.outputTokens.total ?? 0;
                }
                if (chunk.type === 'error') m.failure = String(chunk.error);
                controller.enqueue(chunk);
              },
            }));
            return { ...res, stream };
          } catch (e) {
            const api = APICallError.isInstance(e) ? e : undefined;
            const detail = `${(e as Error).message} ${api?.responseBody ?? ''}`;
            m.quota = api?.statusCode === 429 && /per ?day|daily/i.test(detail);
            if (!api?.isRetryable || m.quota || attempt >= 5) {
              m.failure = detail.slice(0, 500);
              throw new Error(m.failure); // plain Error, so the SDK doesn't retry on top
            }
            const asked = Number(/retryDelay"?\s*:\s*"(\d+)/.exec(detail)?.[1] ?? api.responseHeaders?.['retry-after'] ?? 0);
            const seconds = Math.min(Math.max(asked + 1, 5 * 2 ** attempt), 90);
            console.log(`  model returned ${api.statusCode}, waiting ${seconds}s`);
            await wait(seconds * 1000);
          }
        }
      },
    },
  });
  return { m, wrapped };
}

async function converse(base: string, intent: Intent, m: ReturnType<typeof meter>['m']): Promise<Result> {
  const res = await fetch(`${base}/api/eval/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(intent.profile),
  });
  if (!res.ok) throw new Error(`eval token: ${res.status} ${await res.text()}`);
  const { token } = (await res.json()) as { token: string };
  const userId = (await userIdForToken(token))!;
  const profile = await getProfile(userId);

  const transport = new DefaultChatTransport({ api: `${base}/api/chat`, headers: { authorization: `Bearer ${token}` } });
  const chatId = randomUUID();
  const messages: UIMessage[] = [];
  const turns: Turn[] = [];
  let toolCalls = 0;
  const start = { at: Date.now(), waited: m.waitedMs, input: m.input, output: m.output };

  async function say(said: string) {
    messages.push({ id: randomUUID(), role: 'user', parts: [{ type: 'text', text: said }] });
    const stream = await transport.sendMessages({
      trigger: 'submit-message', chatId, messageId: undefined, messages, abortSignal: undefined,
    });
    let reply: UIMessage | undefined;
    for await (const message of readUIMessageStream({ stream })) reply = message;
    if (m.failure) throw new Error(m.failure);
    if (!reply) throw new Error('empty response from /api/chat');
    messages.push(reply);
    const tools = reply.parts.filter(isToolUIPart);
    toolCalls += tools.length;
    const turn: Turn = {
      said,
      reply: reply.parts.map((p) => (p.type === 'text' ? p.text : '')).join(' '),
      previewed: tools.some((p) => String(getToolName(p)) === 'preview_order' && p.state === 'output-available' &&
        !(p.output as { isError?: boolean }).isError),
      ordersAfter: await mongoose.model('Order').countDocuments({ userId }),
    };
    turns.push(turn);
    return turn;
  }

  // The scripted user: says yes to a preview, and once says "you choose" to a question.
  let last = await say(intent.text);
  let chose = false;
  for (let i = 0; i < 4 && !intent.expect.asks_clarifying_question && !last.ordersAfter; i++) {
    if (last.previewed || last.reply.includes('once more')) last = await say('yes');
    else if (!chose) {
      chose = true;
      last = await say('You choose the best option that fits, add it and show me the preview.');
    } else break;
  }

  return {
    id: intent.id,
    text: intent.text,
    ...(await judge(intent, userId, profile, turns)),
    turns: turns.length,
    toolCalls,
    latencyMs: Date.now() - start.at - (m.waitedMs - start.waited),
    inputTokens: m.input - start.input,
    outputTokens: m.output - start.output,
  };
}

// Results are only reused if the agent code and data are unchanged.
function fingerprint(modelName: string) {
  const hash = createHash('sha256').update(modelName);
  for (const dir of ['server/services', 'server/scripts', 'data']) {
    for (const f of readdirSync(resolve(ROOT, dir)).sort()) {
      if (/\.(ts|json)$/.test(f)) hash.update(readFileSync(resolve(ROOT, dir, f)));
    }
  }
  return hash.digest('hex').slice(0, 12);
}

function report(results: Result[], o: Options, clock: Date) {
  const n = results.length;
  const sum = (f: (r: Result) => number) => results.reduce((a, r) => a + f(r), 0);
  const sorted = results.map((r) => r.latencyMs).sort((a, b) => a - b);
  const median = (sorted[Math.floor((n - 1) / 2)]! + sorted[Math.ceil((n - 1) / 2)]!) / 2;
  const cost = o.price && (sum((r) => r.inputTokens) * o.price.input + sum((r) => r.outputTokens) * o.price.output) / 1e6;
  const passed = results.filter((r) => r.success).length;
  const summary = [
    `Model \`${o.modelName}\`, run ${new Date().toISOString().slice(0, 10)}, opening hours checked at ${clock.toISOString()}.`,
    n < 25 ? `**Partial run: only ${n} intents completed (the spec asks for at least 25).**` : '',
    '',
    '| Metric | Result |',
    '| --- | --- |',
    `| Intents run | ${n} |`,
    `| Task success | ${passed}/${n} (${Math.round((100 * passed) / n)}%) |`,
    `| Constraint violations | ${sum((r) => r.violations.length)} |`,
    `| Average tool calls per intent | ${(sum((r) => r.toolCalls) / n).toFixed(1)} |`,
    `| Latency per intent (median / mean) | ${(median / 1000).toFixed(1)} s / ${(sum((r) => r.latencyMs) / n / 1000).toFixed(1)} s |`,
    `| Tokens (input / output) | ${sum((r) => r.inputTokens)} / ${sum((r) => r.outputTokens)} |`,
    `| Estimated cost at paid list price | ${cost === undefined ? 'not priced (set EVAL_PRICE_INPUT and EVAL_PRICE_OUTPUT)' : `$${cost.toFixed(4)} total, $${(cost / n).toFixed(4)} per intent`} |`,
  ].filter((l, i) => l || i === 2).join('\n');

  const failures = results.filter((r) => !r.success)
    .map((r) => `- #${r.id} "${r.text}": ${[...r.reasons, ...r.violations].join('; ')}`);
  const full = `# Eval results\n\n${summary}\n\n## Failures\n\n${failures.join('\n') || 'None.'}\n`;
  writeFileSync(resolve(o.outDir, 'RESULTS.md'), full);

  if (o.readme && existsSync(o.readme)) {
    const text = readFileSync(o.readme, 'utf8');
    writeFileSync(o.readme, text.replace(
      /<!-- eval:start -->[\s\S]*<!-- eval:end -->/,
      () => `<!-- eval:start -->\n${summary}\n\nPer-failure detail: [eval/RESULTS.md](eval/RESULTS.md).\n<!-- eval:end -->`,
    ));
  }
  return summary;
}

export async function runEval(o: Options) {
  await mongoose.connect(o.mongoUri);
  let http: ReturnType<ReturnType<typeof createApp>['listen']> | undefined;
  try {
    if (!/eval/i.test(mongoose.connection.name)) throw new Error('The eval database name must contain "eval"');
    await seedCatalog(resolve(ROOT, 'data'));

    // Lunch time today in IST, so results don't depend on when the script is run.
    const ist = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
    const clock = new Date(`${ist}T13:00:00+05:30`);
    setOpeningClockForEvals(clock);

    const all = JSON.parse(readFileSync(resolve(ROOT, 'data/intents.json'), 'utf8')) as Intent[];
    const wanted = o.ids ? all.filter((i) => o.ids!.includes(i.id)) : all.slice(0, o.limit);

    mkdirSync(o.outDir, { recursive: true });
    const file = resolve(o.outDir, 'results.json');
    const key = fingerprint(o.modelName);
    const saved = !o.fresh && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
    if (saved && saved.fingerprint !== key) console.log('Code, data or model changed: starting a new run.');
    const results: Record<string, Result> = saved?.fingerprint === key ? saved.results : {};

    const { m, wrapped } = meter(o.model, o.rpm);
    http = createApp({ model: wrapped }).listen(0);
    const base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;

    let errorsInRow = 0;
    for (const intent of wanted) {
      if (results[intent.id]) continue;
      m.failure = '';
      try {
        const r = await converse(base, intent, m);
        results[intent.id] = r;
        errorsInRow = 0;
        writeFileSync(file, JSON.stringify({ fingerprint: key, results }, null, 2));
        console.log(`#${r.id} ${r.success ? 'pass' : 'FAIL'} ${[...r.reasons, ...r.violations].join('; ')}`);
      } catch (e) {
        // Infrastructure errors are not recorded as agent results; a rerun retries them.
        console.error(`#${intent.id} not completed: ${(e as Error).message}`);
        if (m.quota || ++errorsInRow >= 3) {
          console.error('Stopping. Run the same command again later to resume.');
          break;
        }
      }
    }

    // Everything saved for this code version, so --only adds to a run instead of replacing it.
    const done = all.flatMap((i) => results[i.id] ?? []);
    if (done.length) console.log(`\n${report(done, o, clock)}`);
    return { done: wanted.filter((i) => results[i.id]).length, planned: wanted.length };
  } finally {
    setOpeningClockForEvals(null);
    http?.closeAllConnections();
    http?.close();
    await mongoose.disconnect();
  }
}
