import Image from "next/image";

const SIZE_PX: Record<"sm" | "md" | "lg", number> = {
  sm: 32,
  md: 40,
  lg: 128,
};

/**
 * The Travel Smarter mark (the pin with the plane and the road), cut from the original logo with a transparent background
 * (public/brand/logo-mark.png, made from public/brand/logo.png.jpeg on 2026-12-13; the original stays in place). `wordmark` adds the name
 * as text beside it, so it stays sharp and readable at any size (the original's lettering is too small to read in a header).
 * `light` keeps the old prop working on dark backgrounds: the mark has no white box any more, so nothing else is needed.
 */
export default function Logo({ size = "md", wordmark = false, light = false }: { size?: "sm" | "md" | "lg"; wordmark?: boolean; light?: boolean }) {
  const px = SIZE_PX[size];
  return (
    <span className="inline-flex shrink-0 items-center gap-2">
      <Image src="/brand/logo-mark.png" alt={wordmark ? "" : "Travel Smarter"} width={px} height={px} priority={size !== "sm"} className="object-contain" style={{ width: px, height: px }} />
      {wordmark && (
        <span
          dir="ltr"
          className={`text-[1.15rem] font-bold leading-none tracking-tight ${light ? "text-white" : "text-brand-deep"}`}
          style={{ fontFamily: "var(--font-rubik), var(--font-cairo)" }}
        >
          Travel <span className="font-medium">Smarter</span>
        </span>
      )}
    </span>
  );
}
