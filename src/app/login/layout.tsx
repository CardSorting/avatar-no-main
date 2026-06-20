import type { Metadata } from "next";
import { brandTitle, BRAND } from "@/lib/branding";

export const metadata: Metadata = {
  title: brandTitle("Sign in"),
  description: `Sign in to ${BRAND.name} with Google to open packs and trade on the marketplace.`,
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
