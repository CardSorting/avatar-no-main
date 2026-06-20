import type { Metadata } from "next";
import { brandTitle } from "@/lib/branding";

export const metadata: Metadata = {
  title: brandTitle("Marketplace"),
};

export default function MarketplaceLayout({ children }: { children: React.ReactNode }) {
  return children;
}
