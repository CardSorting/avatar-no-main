import type { Metadata } from "next";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { currentUser } from "@/lib/firebase/session";

/**
 * Root layout. Replaces backend/lib/avatar_backend_web/components/layouts/{root,app}.html.heex.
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
  return (
    <html lang="en">
      <body className="min-h-screen bg-ink text-[#e7e7ef] antialiased">
        <div className="flex min-h-screen flex-col">
          <SiteHeader user={user} />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
