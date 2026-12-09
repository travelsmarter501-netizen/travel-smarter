"use client";

import type { ReactNode } from "react";
import { useLanguage } from "../../lib/language";

/**
 * Shows the legal page in the visitor's site language: Arabic for Arabic, English for English. Hebrew visitors get the English
 * version (no Hebrew legal text exists; Hebrew is off in production). Both versions are rendered on the server and passed in.
 */
export default function LegalByLanguage({ ar, en }: { ar: ReactNode; en: ReactNode }) {
  const { language } = useLanguage();
  return <>{language === "ar" ? ar : en}</>;
}
