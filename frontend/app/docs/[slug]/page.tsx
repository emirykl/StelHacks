import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CONTENT } from "../content";
import { PAGES, pageOf } from "../nav";
import { Page } from "../ui";

export function generateStaticParams() {
  return PAGES.filter((page) => page.slug !== "introduction").map((page) => ({ slug: page.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: PageProps<"/docs/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = pageOf(slug);

  return page === undefined
    ? {}
    : { title: `${page.title} · StelHacks Docs`, description: page.summary };
}

export default async function DocsPage({ params }: PageProps<"/docs/[slug]">) {
  const { slug } = await params;

  const Body = CONTENT[slug];

  if (Body === undefined) {
    notFound();
  }

  return (
    <Page slug={slug}>
      <Body />
    </Page>
  );
}
