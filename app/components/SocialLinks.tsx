"use client";

import { BUSINESS_SOCIAL } from "../lib/businessInfo";
import { IconInstagram, IconTiktok } from "./icons";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

/** The brand's Instagram and TikTok, as two round icon buttons (44 px tap targets). Used in the footer and the "Who we are" section. */
export default function SocialLinks({ className = "" }: { className?: string }) {
  const links = [
    { href: BUSINESS_SOCIAL.instagram, label: "Instagram", Icon: IconInstagram },
    { href: BUSINESS_SOCIAL.tiktok, label: "TikTok", Icon: IconTiktok },
  ];
  return (
    <ul className={`flex items-center gap-2 ${className}`}>
      {links.map(({ href, label, Icon }) => (
        <li key={label}>
          <a
            href={href}
            target="_blank"
            rel="noopener"
            aria-label={label}
            title={label}
            className={`flex h-11 w-11 items-center justify-center rounded-full border border-line text-brand-deep transition-colors hover:border-brand hover:bg-surface hover:text-brand ${FOCUS}`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}
