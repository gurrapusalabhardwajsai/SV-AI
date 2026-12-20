import { useEffect, useState } from 'react';

interface StartupNamamScreenProps {
  onComplete: () => void;
}

const NAMAM_LOGO_SRC =
  '/assets/aistudio/Luminous_Golden_Vaishnava_Tilak_Emblem_34155a5a.png';

/**
 * Pure, minimal devotional startup screen displaying only the official
 * SV AI sacred Vaishnava Namam emblem on a deep black canvas.
 */
export function StartupNamamScreen({ onComplete }: StartupNamamScreenProps) {
  const [fadingOut, setFadingOut] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setReducedMotion(Boolean(prefersReduced));

    if (prefersReduced) {
      const fadeTimer = window.setTimeout(() => setFadingOut(true), 500);
      const doneTimer = window.setTimeout(() => onComplete(), 800);
      return () => {
        window.clearTimeout(fadeTimer);
        window.clearTimeout(doneTimer);
      };
    }

    // Total sequence ~2.25s: black -> golden glow & logo reveal -> subtle pulse -> brief hold -> smooth fade
    const fadeTimer = window.setTimeout(() => setFadingOut(true), 1750);
    const doneTimer = window.setTimeout(() => onComplete(), 2300);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <div
      role="presentation"
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-[#000000] transition-opacity duration-500 ease-out ${
        fadingOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="relative flex items-center justify-center">
        {/* Soft golden atmospheric aura */}
        <div
          className={`pointer-events-none absolute h-[22rem] w-[22rem] rounded-full sm:h-[30rem] sm:w-[30rem] ${
            reducedMotion ? 'opacity-70' : 'sv-namam-aura'
          }`}
          style={{
            background:
              'radial-gradient(circle, rgba(212,175,55,0.3) 0%, rgba(212,175,55,0.12) 30%, rgba(212,175,55,0.03) 56%, rgba(0,0,0,0) 74%)',
          }}
        />

        {/* Inner golden light pulse halo */}
        <div
          className={`pointer-events-none absolute h-[14rem] w-[14rem] rounded-full sm:h-[19rem] sm:w-[19rem] ${
            reducedMotion ? 'opacity-45' : 'sv-namam-pulse'
          }`}
          style={{
            background:
              'radial-gradient(circle, rgba(247,219,122,0.26) 0%, rgba(212,175,55,0.08) 46%, rgba(0,0,0,0) 72%)',
          }}
        />

        {/* Official SV AI sacred Namam emblem */}
        <img
          src={NAMAM_LOGO_SRC}
          alt=""
          draggable={false}
          className={`relative h-64 w-auto select-none object-contain mix-blend-screen sm:h-80 md:h-96 ${
            reducedMotion ? 'opacity-100' : 'sv-namam-logo-reveal'
          }`}
          style={{
            filter: 'drop-shadow(0 0 28px rgba(212, 175, 55, 0.34))',
          }}
        />
      </div>
    </div>
  );
}
