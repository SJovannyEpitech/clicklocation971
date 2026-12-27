"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";

const PHONE = "(max-width: 639px)";

/**
 * La boucle du haut de l'accueil (5,3 s, sans son). Une image fixe s'affiche tout de suite, la vidéo prend sa place dès
 * qu'elle joue. Elle s'arrête hors de l'écran et ne démarre pas seule avec « réduire les animations » ou l'économie de données.
 */
export default function HeroVideo() {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    const still = !!saveData || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) el.pause();
      else if (!still) el.play().catch(() => {});
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  return (
    <div className="hero__media">
      <picture>
        <source media={PHONE} srcSet="/hero/boucle-mobile.webp" />
        <img src="/hero/boucle.webp" alt="" width={1920} height={1012} fetchPriority="high" />
      </picture>
      <video
        ref={video} data-ready={ready || undefined} muted loop playsInline preload="none" aria-hidden="true" tabIndex={-1}
        onPlaying={() => setReady(true)}
      >
        <source media={PHONE} src="/hero/boucle-mobile.mp4" type="video/mp4" />
        <source src="/hero/boucle.mp4" type="video/mp4" />
      </video>
    </div>
  );
}
