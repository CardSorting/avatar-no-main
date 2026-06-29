import NextLink, { type LinkProps as NextLinkProps } from "next/link";
import React from "react";

export interface LinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, keyof NextLinkProps>,
    NextLinkProps {
  children?: React.ReactNode;
}

/**
 * Custom Next.js Link component wrapper.
 * Defaults prefetch to false to prevent dynamic rendering bottlenecks during viewport entry,
 * while matching React Ref forwarding standards.
 */
export const Link = React.forwardRef<HTMLAnchorElement, LinkProps>(
  ({ prefetch = false, ...props }, ref) => {
    return <NextLink ref={ref} prefetch={prefetch} {...props} />;
  },
);

Link.displayName = "Link";

export default Link;
