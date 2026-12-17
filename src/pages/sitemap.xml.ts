import type { APIRoute } from 'astro';
import { guideArticles } from '../data/guides';
import { categoryPath, listTools, toolPath } from '../tools/catalog';
import { toolCategories } from '../tools/types';

export const prerender = false;

export const GET: APIRoute = ({ site }) => {
  if (!site) return new Response(null, { status: 404 });

  const tools = listTools();
  const populatedCategories = new Set(tools.map(({ category }) => category));
  const paths = [
    '/',
    ...toolCategories.filter((category) => populatedCategories.has(category)).map((category) => categoryPath(category)),
    '/guides/',
    ...guideArticles.map(({ slug }) => `/guides/${slug}/`),
    ...tools.map((tool) => toolPath(tool)),
  ];
  const entries = paths.map((path) => `<url><loc>${new URL(path, site).href.replace(/&/g, '&amp;')}</loc></url>`);

  return new Response([
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    '</urlset>',
  ].join('\n'), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
