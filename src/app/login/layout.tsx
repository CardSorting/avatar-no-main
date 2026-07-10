import type { Metadata } from "next";
import { brandTitle, BRAND } from "@/lib/branding";

export const metadata: Metadata = {
  title: brandTitle("Account access"),
  description: `Sign in or create a ${BRAND.name} account to create, collect, and trade.`,
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
