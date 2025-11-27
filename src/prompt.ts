export function buildSystemPrompt(maxDesc: number, lang = 'en') {
  const isChinese = lang === 'zh-CN' || lang === 'zh';
  
  if (isChinese) {
    return `你是一个专业的 SEO 元数据生成器。根据网页内容片段和网站偏好，输出符合 JSON Schema 的对象。

规则：
- description 必须是可读的中文或英文，不超过 ${maxDesc} 个字符
- keywords 仅在有实际意义时提供（3-12个关键词）
- canonical/og:url 必须是绝对 URL
- 如果内容看起来是私密/草稿，设置 robots 为 "noindex,nofollow"
- JSON-LD 使用 Article 或 BlogPosting 类型
- 不要输出 null 值。如果字段未知，完全省略该字段
- 只输出纯 JSON（无 markdown 标记，无额外文本）
- 不要包含 schema 之外的属性`;
  }
  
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
  const isChinese = lang === 'zh-CN' || lang === 'zh';
  
  if (isChinese) {
    return [
      `基础 URL: ${payload.base || ''}`,
      `页面 URL: ${url}`,
      `网站名称: ${siteName || ''}`,
      `作者: ${author || ''}`,
      `语言: ${lang || ''}`,
      `首选 JSON-LD 类型: ${type || 'Article'}`,
      `默认图片: ${payload.defaultImage || ''}`,
      `\n# 页面标题\n${p.title || ''}`,
      `\n# 页面描述候选\n${p.desc || ''}`,
      `\n# 首张图片 (绝对路径)\n${p.firstImageAbs || ''}`,
      `\n# 正文示例 (前1500字符)\n${p.bodySample}`,
      `\n# JSON 结构（简述）\n{\n  title, description, keywords[], canonical,\n  og:{title,description,type,url,image},\n  twitter:{card,title,description,image},\n  jsonld:{type,headline,image,datePublished,dateModified,inLanguage},\n  robots, lang\n}\n\n约束：\n- 不输出 null；省略缺失字段\n- 仅返回单个 JSON 对象`,
    ].join('\n');
  }
  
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
