import { hasOwnPage } from "../lib/papers";
import type { APIRoute } from "astro";
import papersData from "../data/papers.json";
import projectsData from "../data/projects.json";
import type { Paper, Project } from "../lib/types";

export const prerender = true;

interface SearchEntry {
  title: string;
  subtitle: string | null;
  url: string;
  type: "page" | "paper" | "project";
}

function withBase(p: string): string {
  const base = import.meta.env.BASE_URL;
  const trimmedBase = base.endsWith("/") ? base.slice(0, -1) : base;
  const trimmedPath = p.startsWith("/") ? p : `/${p}`;
  return `${trimmedBase}${trimmedPath}`;
}

const pages: SearchEntry[] = [
  { title: "Home", subtitle: null, url: withBase("/"), type: "page" },
  { title: "Research", subtitle: null, url: withBase("/research"), type: "page" },
  { title: "Papers", subtitle: null, url: withBase("/papers"), type: "page" },
  { title: "Projects", subtitle: null, url: withBase("/projects"), type: "page" },
  { title: "Resume", subtitle: null, url: withBase("/resume"), type: "page" },
  { title: "Career", subtitle: null, url: withBase("/career"), type: "page" },
  { title: "News", subtitle: null, url: withBase("/news"), type: "page" },
];

// Only papers with a real destination (a detail page, or a DOI/publisher
// link) are indexed — never a search result that leads nowhere.
const papers: SearchEntry[] = (papersData as Paper[])
  .map((p): SearchEntry | null => {
    const url = hasOwnPage(p) ? withBase(`/papers/${p.slug}`) : p.paperUrl;
    if (!url) return null;
    return { title: p.title, subtitle: p.venue, url, type: "paper" };
  })
  .filter((e): e is SearchEntry => e !== null);

const projects: SearchEntry[] = (projectsData as Project[]).map((p) => ({
  title: p.title,
  subtitle: p.description,
  url: withBase(`/projects#${p.slug}`),
  type: "project",
}));

const entries: SearchEntry[] = [...pages, ...papers, ...projects];

export const GET: APIRoute = () => {
  return new Response(JSON.stringify(entries), {
    headers: { "Content-Type": "application/json" },
  });
};
