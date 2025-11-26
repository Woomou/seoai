import OpenAI from 'openai';
import { MetaSchema } from './schema.js';

export type AiOptions = {
  apiKey?: string;
  baseURL?: string;
  model?: string;
  temperature?: number;
};

export async function aiGenerate(
  metaInput: { system: string; user: string },
  opt: AiOptions
) {
  const out = await aiGenerateWithUsage(metaInput, opt);
  return out.meta;
}

export async function aiGenerateWithUsage(
  metaInput: { system: string; user: string },
  opt: AiOptions
) {
  const client = new OpenAI({
    apiKey: opt.apiKey || process.env.OPENAI_API_KEY,
    baseURL: opt.baseURL || process.env.OPENAI_BASE_URL,
  });
  const model = opt.model || 'gpt-4.1-mini';

  const resp = await client.chat.completions.create({
    model,
    temperature: opt.temperature ?? 0.2,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: metaInput.system },
      { role: 'user', content: metaInput.user },
    ],
  });

  const text = resp.choices?.[0]?.message?.content || '{}';
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    data = {};
  }
  const parsed = MetaSchema.safeParse(data);
  if (!parsed.success)
    throw new Error('AI output schema invalid: ' + parsed.error.message);
  return { meta: parsed.data, usage: (resp as any).usage } as {
    meta: typeof parsed.data;
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  };
}
