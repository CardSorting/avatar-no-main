import type { Metadata } from "next";
import { brandTitle } from "@/lib/branding";

export const metadata: Metadata = {
  title: brandTitle("Studio"),
};

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return children;
}
