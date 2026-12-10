import { useRuntimeConfig } from "#imports";
import { useJsonLd } from "~/composables/useJsonLd";
import { useSeo } from "~/composables/useSeo";
import { findGuide } from "#shared/guides";
import { monthAndYear, pageSeo, pageUpdated } from "#shared/seo";
import {
  articleNode,
  breadcrumbNode,
  schoolGraph,
  webPageNode,
  withFaq,
} from "#shared/structured-data";

/**
 * What every guide declares about itself, in one call: the title and
 * description, and a graph with the page, the article it carries, its
 * questions and its place under /ghid. The prose is each page's own.
 */
export const useGuidePage = (slug: string, faq: { question: string; answer: string }[]) => {
  const guide = findGuide(slug);
  if (!guide) throw new Error(`No guide declared for ${slug}`);

  const seo = pageSeo(`/ghid/${slug}`);
  useSeo(seo);

  const site = String(useRuntimeConfig().public.siteUrl);
  useJsonLd([
    ...schoolGraph(site),
    withFaq(webPageNode(site, seo), faq),
    articleNode(site, seo, guide.published),
    breadcrumbNode(site, [
      { name: "Acasă", path: "/" },
      { name: "Ghiduri", path: "/ghid" },
      { name: guide.title, path: seo.path },
    ]),
  ]);

  return { guide, updated: monthAndYear(pageUpdated(seo)) };
};
