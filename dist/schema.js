import { z } from 'zod';
export const MetaSchema = z
    .object({
    title: z.string().min(5).max(160),
    description: z.string().min(40).max(220),
    keywords: z.array(z.string()).min(0).max(20).optional(),
    canonical: z.string().url(),
    og: z
        .object({
        title: z.string().optional(),
        description: z.string().optional(),
        type: z.enum(['article', 'website']).optional(),
        url: z.string().url().optional(),
        image: z.string().url().optional(),
    })
        .partial()
        .optional(),
    twitter: z
        .object({
        card: z.enum(['summary', 'summary_large_image']).optional(),
        title: z.string().optional(),
        description: z.string().optional(),
        image: z.string().url().optional(),
    })
        .partial()
        .optional(),
    jsonld: z
        .object({
        type: z.enum(['Article', 'BlogPosting']).optional(),
        headline: z.string().optional(),
        image: z.string().url().optional(),
        datePublished: z
            .string()
            .optional()
            .nullable()
            .transform((v) => (v ?? undefined)),
        dateModified: z
            .string()
            .optional()
            .nullable()
            .transform((v) => (v ?? undefined)),
        inLanguage: z.string().optional(),
    })
        .partial()
        .optional(),
    robots: z.string().optional(),
    lang: z.string().optional(),
})
    .strict();
