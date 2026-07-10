import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import { SiteFooter } from "@/components/SiteFooter";
import { AsyncSiteHeader, SiteHeaderSkeleton } from "@/components/AsyncSiteHeader";
import { BRAND, brandTitle } from "@/lib/branding";
import { WalletProvider } from "@/components/WalletProvider";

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

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-ink text-[#e7e7ef] antialiased" suppressHydrationWarning>
        <WalletProvider>
          <div className="flex min-h-screen flex-col">
            <Suspense fallback={<SiteHeaderSkeleton />}>
              <AsyncSiteHeader />
            </Suspense>
            <main className="flex-1">{children}</main>
            <SiteFooter />
          </div>
        </WalletProvider>
      </body>
    </html>
  );
}
