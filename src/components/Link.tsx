import NextLink, { type LinkProps as NextLinkProps } from "next/link";
import React from "react";
import { CLIENT_CONFIG } from "@/lib/client/config";

export interface LinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, keyof NextLinkProps>,
    NextLinkProps {
  children?: React.ReactNode;
}

/**
 * Custom Next.js Link component wrapper.
 * Uses Next.js intelligent prefetching by default. Large/infinite lists can
 * still opt out explicitly with prefetch={false}.
 */
export const Link = React.forwardRef<HTMLAnchorElement, LinkProps>(
  ({ prefetch = CLIENT_CONFIG.defaultPrefetch, ...props }, ref) => {
    return <NextLink ref={ref} prefetch={prefetch} {...props} />;
  },
);

Link.displayName = "Link";

export default Link;
