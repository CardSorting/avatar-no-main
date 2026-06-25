import type { Metadata } from "next";
import { brandTitle } from "@/lib/branding";
import { StudioNav } from "@/components/studio/StudioNav";

export const metadata: Metadata = {
  title: brandTitle("Studio"),
};

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <StudioNav />
      {children}
    </>
  );
}
