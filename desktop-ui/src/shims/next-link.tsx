import React from "react";
import { Link as RouterLink, LinkProps } from "react-router-dom";

interface NextLinkProps extends Omit<LinkProps, "to"> {
  href: string | { pathname?: string; query?: Record<string, any> };
  prefetch?: boolean;
  replace?: boolean;
  scroll?: boolean;
  children?: React.ReactNode;
}

export default function Link({ href, children, prefetch: _p, scroll: _s, ...rest }: NextLinkProps) {
  let to = "/";
  if (typeof href === "string") {
    to = href;
  } else if (href && typeof href === "object") {
    to = href.pathname || "/";
    if (href.query) {
      const qs = new URLSearchParams(href.query as Record<string, string>).toString();
      if (qs) to += `?${qs}`;
    }
  }

  if (to.startsWith("http://") || to.startsWith("https://") || to.startsWith("mailto:") || to.startsWith("tel:")) {
    return (
      <a href={to} {...(rest as any)}>
        {children}
      </a>
    );
  }

  return (
    <RouterLink to={to} {...rest}>
      {children}
    </RouterLink>
  );
}
