import { useEffect, useState } from "react";
import { heroPreloadImage } from "@/data/heroSlides";

const ROTATION_MS = 3000;

/**
 * Each slide has a portrait 900×1200 crop for phones. It is offered through
 * `srcset` only below 640px so desktop keeps the wide image and a small
 * phone download drops from ~100–170 KB to ~66–135 KB. Slide 1 has no
 * portrait version, so it simply uses the wide image everywhere.
 */
type Slide = { src: string; mobile?: string };
const slides: readonly Slide[] = [
  { src: heroPreloadImage.image },
  { src: "/images/hero/slide2-biometric.webp", mobile: "/images/hero/slide2-biometric-mobile.webp" },
  { src: "/images/hero/slide3-access.webp", mobile: "/images/hero/slide3-access-mobile.webp" },
  { src: "/images/hero/slide4-entry.webp", mobile: "/images/hero/slide4-entry-mobile.webp" },
  { src: "/images/hero/slide5-network.webp", mobile: "/images/hero/slide5-network-mobile.webp" },
];

/** Fade the decorative photo without moving the hero copy or actions. */
export function HeroPicture() {
  const [motionAllowed, setMotionAllowed] = useState(false);
  const [status, setStatus] = useState<Partial<Record<number, "loaded" | "failed">>>({});
  const [{ active, previous }, setSlide] = useState({ active: 0, previous: 0 });
  const readyToRotate = slides.slice(1).every((_, i) => status[i + 1]) &&
    slides.filter((_, i) => status[i] === "loaded").length > 1;

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setMotionAllowed(!preference.matches);
      if (preference.matches) setSlide({ active: 0, previous: 0 });
    };
    sync();
    preference.addEventListener("change", sync);
    return () => preference.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!motionAllowed || !readyToRotate) return;
    const available = slides.flatMap((_, i) => status[i] === "loaded" ? [i] : []);
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setSlide(({ active }) => ({
        active: available[(available.indexOf(active) + 1) % available.length]!,
        previous: active,
      }));
    }, ROTATION_MS);
    return () => window.clearInterval(timer);
  }, [motionAllowed, readyToRotate, status]);

  function recordImage(index: number, result: "loaded" | "failed") {
    setStatus((current) => current[index] === result ? current : { ...current, [index]: result });
  }

  return (
    <>
      <div className="home-hero__picture" aria-hidden="true">
        {slides.map((slide, index) => {
          if (index !== 0 && !(motionAllowed && status[0])) return null;
          return (
            <img
              key={slide.src}
              className={`home-hero__slide${index === active ? " is-active" : index === previous ? " is-previous" : ""}`}
              src={slide.src}
              srcSet={slide.mobile ? `${slide.src} 1600w, ${slide.mobile} 900w` : undefined}
              sizes={slide.mobile ? "(max-width: 639px) 900px, 1600px" : undefined}
              width={heroPreloadImage.width}
              height={heroPreloadImage.height}
              alt=""
              decoding={index === 0 ? undefined : "async"}
              fetchPriority={index === 0 ? "high" : "low"}
              onLoad={() => recordImage(index, "loaded")}
              onError={() => recordImage(index, "failed")}
              ref={(image) => {
                if (image?.complete) recordImage(index, image.naturalWidth ? "loaded" : "failed");
              }}
            />
          );
        })}
      </div>
    </>
  );
}
