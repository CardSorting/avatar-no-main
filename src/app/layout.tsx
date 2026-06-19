import type { Metadata } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { currentUser } from "@/lib/firebase/session";
import { getUserCredits } from "@/lib/credits";
import { ensureHydrated } from "@/lib/store";

/**
 * Root layout. Replaces legacy Phoenix components/layouts/{root,app}.html.heex.
 */
export const metadata: Metadata = {
  title: "Galx — Avatar Forge",
  description:
    "Prompt-led avatar generation with sealed-case gacha pulls and a character-centric auction marketplace.",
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
      <body className="min-h-screen bg-ink text-[#e7e7ef] antialiased">
        <div className="flex min-h-screen flex-col">
          <SiteHeader user={user} creditsRemaining={creditsRemaining} />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
