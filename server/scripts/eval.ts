import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT } from '../config.js';
import { modelFromEnv } from '../services/llm.js';
import { runEval } from './eval-run.js';

const { values } = parseArgs({
  options: { limit: { type: 'string' }, only: { type: 'string' }, fresh: { type: 'boolean' } },
});
const env = process.env;
if (!env.MONGODB_URI_EVAL) throw new Error('Set MONGODB_URI_EVAL (database name must contain "eval")');
const modelName = env.LLM_MODEL ?? '';
// Paid list price per million tokens. Built in only for the model it was checked for.
const price = env.EVAL_PRICE_INPUT && env.EVAL_PRICE_OUTPUT
  ? { input: Number(env.EVAL_PRICE_INPUT), output: Number(env.EVAL_PRICE_OUTPUT) }
  : modelName === 'gemini-3.8-flash' ? { input: 0.75, output: 3.75 } : undefined;

const { done, planned } = await runEval({
  mongoUri: env.MONGODB_URI_EVAL,
  model: modelFromEnv(),
  modelName,
  price,
  outDir: resolve(ROOT, 'eval'),
  readme: resolve(ROOT, 'README.md'),
  ids: values.only?.split(',').map(Number),
  limit: Number(values.limit ?? 25),
  rpm: Number(env.EVAL_RPM ?? 8),
  fresh: !!values.fresh,
});
if (done < planned) process.exitCode = 1;
