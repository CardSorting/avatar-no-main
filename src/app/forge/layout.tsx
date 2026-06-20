import type { Metadata } from "next";
import { brandTitle } from "@/lib/branding";

export const metadata: Metadata = {
  title: brandTitle("Forge"),
};

export default function ForgeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
