import type { Metadata } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { currentUser } from "@/lib/auth/session";
import { getUserCredits } from "@/lib/credits";
import { ensureHydrated } from "@/lib/store";
import { BRAND, brandTitle } from "@/lib/branding";

/**
 * Root layout. Replaces legacy Phoenix components/layouts/{root,app}.html.heex.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: brandTitle(),
    template: brandTitle("%s"),
  },
  description: BRAND.description,
  applicationName: BRAND.name,
  appleWebApp: { title: BRAND.name },
  openGraph: {
    siteName: BRAND.name,
    title: BRAND.name,
    description: BRAND.shortDescription,
  },
  twitter: {
    card: "summary",
    title: BRAND.name,
    description: BRAND.shortDescription,
  },
  icons: { icon: "/favicon.png" },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await currentUser();
  let creditsRemaining: number | null = null;
  if (user) {
    await ensureHydrated();
    creditsRemaining = getUserCredits(user.uid).creditsRemaining;
  }

  return (
    <html lang="en">
      <body className="min-h-screen bg-ink text-[#e7e7ef] antialiased" suppressHydrationWarning>
        <div className="flex min-h-screen flex-col">
          <SiteHeader user={user} creditsRemaining={creditsRemaining} />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
