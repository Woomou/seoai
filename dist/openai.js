import OpenAI from 'openai';
import { MetaSchema } from './schema.js';
export async function aiGenerate(metaInput, opt) {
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
    let data;
    try {
        data = JSON.parse(text);
    }
    catch {
        data = {};
    }
    const parsed = MetaSchema.safeParse(data);
    if (!parsed.success)
        throw new Error('AI output schema invalid: ' + parsed.error.message);
    return parsed.data;
}
