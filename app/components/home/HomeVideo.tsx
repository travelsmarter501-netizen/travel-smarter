"use client";

import { useState } from "react";
import { useLanguage } from "../../lib/language";

/**
 * The product video and its poster (public/video): the owner's 18-second phone recording of the live site (2026-12-13, 384x848) with
 * music added on the owner's request: the first 18 s of "Background Upbeat - Version 4 (Happy Upbeat)" by BombinSound (Pixabay Content
 * License, commercial use, no credit required; not marked Content ID), at 55% volume with short fades. Original silent file in git history. The phone's own bars (status bar, address bar and translate bar above, the browser bar below) are cut out of the file itself:
 * it holds the site area alone (rows 151-781 of 848, 384x630). The poster is a
 * frame of that same area (14 s, a Prague plan day).
 */
export const HOME_VIDEO_SRC = "/video/home-video-2026-12-16-site.mp4";
export const HOME_VIDEO_POSTER = "/video/home-video-poster.jpg";

/**
 * The product video, as plain as a video can be (2026-12-16: on the owner's iPhone the earlier player stayed grey at 00:00 and then white,
 * while the same file opened directly played): the browser's own controls from the start, the file set on the element itself, no custom
 * play button, no CSS cropping (the file is already cropped to the site area: rows 151-781 of the recording, 384x630, 30 fps, H.264 Main
 * 3.1), no overflow clipping around it. Under it, a plain link to the file, which plays wherever the page player does not. The poster is
 * the only file loaded before the visitor asks for the video (preload="metadata" loads only its header, once the player is on screen).
 */
export default function HomeVideo() {
  const { t } = useLanguage();
  const copy = t.home.video;
  const [failed, setFailed] = useState(false);

  return (
    <div className="mx-auto w-full max-w-[22rem]">
      <video
        className="block aspect-[384/630] h-auto w-full rounded-2xl border border-line bg-surface shadow-md"
        width={384}
        height={630}
        src={HOME_VIDEO_SRC}
        poster={HOME_VIDEO_POSTER}
        controls
        playsInline
        preload="metadata"
        aria-label={copy.title}
        onError={() => setFailed(true)}
      />
      {failed && <p className="mt-2 text-center text-xs text-muted">{copy.unavailable}</p>}
      <p className="mt-2 text-center text-xs">
        <a href={HOME_VIDEO_SRC} target="_blank" rel="noopener" className="text-muted underline underline-offset-2 hover:text-ink">
          {copy.openDirect}
        </a>
      </p>
    </div>
  );
}
