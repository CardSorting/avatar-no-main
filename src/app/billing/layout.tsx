import type { Metadata } from "next";
import { BRAND, brandTitle } from "@/lib/branding";

export const metadata: Metadata = {
  title: brandTitle("Billing"),
  description: `Credit purchases and checkout on ${BRAND.name}.`,
};

export default function BillingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
