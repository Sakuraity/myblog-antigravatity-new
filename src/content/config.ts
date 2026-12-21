import { defineCollection, z } from 'astro:content';

const posts = defineCollection({
    schema: ({ image }) => z.object({
        title: z.string(),
        description: z.string(),
        pubDate: z.coerce.date(),
        tags: z.array(z.string()).optional(),
        category: z.string().optional(),
        audioUrl: z.string().url().optional(),
        heroImage: image().optional(),
    }),
});

// Works: 产品/项目作品
const works = defineCollection({
    schema: ({ image }) => z.object({
        title: z.string(),
        label: z.string(),
        order: z.number().int(),
        link: z.string().url(),
        coverImage: image(),
        coverAlt: z.string(),
        gallery: z.array(z.object({
            src: image(),
            thumbnails: z.object({ x2: image(), x3: image() }).optional(),
            alt: z.string(),
            caption: z.string(),
        })).default([]),
    }),
});

// Library: 音乐/视频/图书收藏
const library = defineCollection({
    schema: ({ image }) => z.object({
        type: z.enum(['music', 'video', 'book']),
        title: z.string(),
        // Music fields
        artist: z.string().optional(),
        spotifyUrl: z.string().url().optional(),
        // Video fields
        source: z.enum(['youtube', 'bilibili']).optional(),
        videoId: z.string().optional(),
        // Book fields
        author: z.string().optional(),
        status: z.enum(['reading', 'finished', 'wishlist']).optional(),
        rating: z.number().min(1).max(5).optional(),
        // Common fields
        coverImage: z.union([image(), z.string()]).optional(),
        link: z.string().url().optional(),
        comment: z.string().optional(),
        date: z.coerce.date(),
    }),
});

// Notes: 闪念笔记（含即刻同步字段）
const notes = defineCollection({
    schema: z.object({
        date: z.coerce.date(),
        tags: z.array(z.string()).optional(),
        // 即刻原文 ID；有值时表示该笔记来自即刻同步，可用于去重与下架
        jikePostId: z.string().optional(),
    }),
});

export const collections = { posts, works, library, notes };
