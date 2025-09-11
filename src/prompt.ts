export function buildSystemPrompt(maxDesc: number) {
  return `You are an SEO metadata generator. Given page snippets and site prefs, output ONLY a JSON object respecting the schema.\n\nRules:\n- description must be readable, <= ${maxDesc} chars.\n- keywords only if meaningful (3-12).\n- canonical/og:url must be absolute.\n- If content seems private/draft, set robots to "noindex,nofollow".\n- Use Article or BlogPosting for JSON-LD.\n- Do NOT output null values. If a field is unknown, omit it entirely.\n- Output pure JSON only (no markdown fences, no extra text).\n- Do not include properties outside the schema.`;
}

export function buildUserPrompt(payload: {
  base?: string;
  url: string;
  siteName?: string;
  author?: string;
  lang?: string;
  type?: string;
  defaultImage?: string;
  page: {
    title?: string;
    desc?: string;
    firstImageAbs?: string;
    bodySample: string;
  };
}) {
  const { url, siteName, author, lang, type } = payload;
  const p = payload.page;
  return [
    `Base URL: ${payload.base || ''}`,
    `Page URL: ${url}`,
    `Site Name: ${siteName || ''}`,
    `Author: ${author || ''}`,
    `Language: ${lang || ''}`,
    `Preferred JSON-LD type: ${type || 'Article'}`,
    `Default Image: ${payload.defaultImage || ''}`,
    `\n# PAGE TITLE\n${p.title || ''}`,
    `\n# PAGE DESCRIPTION CANDIDATE\n${p.desc || ''}`,
    `\n# FIRST IMAGE (ABS)\n${p.firstImageAbs || ''}`,
    `\n# BODY SAMPLE (first ~1500 chars)\n${p.bodySample}`,
    `\n# JSON SCHEMA (informal)\n{\n  title, description, keywords[], canonical,\n  og:{title,description,type,url,image},\n  twitter:{card,title,description,image},\n  jsonld:{type,headline,image,datePublished,dateModified,inLanguage},\n  robots, lang\n}\n\nConstraints:\n- Do not output null; omit missing fields.\n- Return only a single JSON object.`,
  ].join('\n');
}
