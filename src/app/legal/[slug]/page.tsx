import { notFound } from "next/navigation";

/**
 * Legal pages. Replaces AvatarBackendWeb.LegalLive (/legal/{terms,privacy,marketplace}).
 * Content sourced from docs/legal.md in the original repo (summarized).
 */
export const dynamic = "force-static";

const PAGES: Record<string, { title: string; body: string }> = {
  terms: {
    title: "Terms of Service",
    body: "By using Galx — Avatar Forge you agree to the platform terms. Generated avatars are for personal and tradeable use within the marketplace. Full terms migrated from docs/legal.md.",
  },
  privacy: {
    title: "Privacy Policy",
    body: "We use Firebase Authentication (Google sign-in) and store your collection, credits, and marketplace activity. We do not sell personal data. Full policy migrated from docs/legal.md.",
  },
  marketplace: {
    title: "Marketplace Rules",
    body: "Bids escrow credits at bid time. Settlement transfers ownership to the winning bidder. Listings without bids may be cancelled. Full rules migrated from docs/legal.md.",
  },
};

export function generateStaticParams() {
  return Object.keys(PAGES).map((slug) => ({ slug }));
}

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = PAGES[slug];
  if (!page) notFound();

  return (
    <article className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-2xl font-semibold">{page.title}</h1>
      <p className="mt-4 leading-relaxed text-gray-300">{page.body}</p>
    </article>
  );
}
