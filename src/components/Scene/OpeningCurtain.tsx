import { useEffect, useState } from 'react';

const CURTAIN_SEEN_KEY = 'opium_curtain_seen_v1';
const LETTERS = ['O', 'P', 'I', 'U', 'M'] as const;

export interface OpeningCurtainProps {
  enabled: boolean;
  onSettling?: () => void;
}

export function OpeningCurtain({ enabled, onSettling }: OpeningCurtainProps) {
  const [stage, setStage] = useState<'idle' | 'parting' | 'done'>(() => {
    if (!enabled || typeof window === 'undefined') return 'done';
    try {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        return 'done';
      }
      if (window.sessionStorage.getItem(CURTAIN_SEEN_KEY) === '1') {
        return 'done';
      }
    } catch {
      return 'done';
    }
    return 'idle';
  });

  useEffect(() => {
    if (stage !== 'idle') return;
    try {
      window.sessionStorage.setItem(CURTAIN_SEEN_KEY, '1');
    } catch {
      // Ignore private mode storage restriction
    }

    const partTimer = window.setTimeout(() => {
      setStage('parting');
      onSettling?.();
    }, 680);

    const doneTimer = window.setTimeout(() => {
      setStage('done');
    }, 1420);

    return () => {
      window.clearTimeout(partTimer);
      window.clearTimeout(doneTimer);
    };
  }, [stage, onSettling]);

  if (stage === 'done') {
    return null;
  }

  const isParting = stage === 'parting';

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[70] flex items-center justify-center overflow-hidden ${
        isParting ? 'pointer-events-none' : ''
      }`}
    >
      {/* Left & Right Deep Emerald Velvet Drapes */}
      <div
        className="salon-grain absolute inset-y-0 left-0 w-1/2 bg-[#064E3B] transition-transform duration-[640ms]"
        style={{
          transitionTimingFunction: 'var(--ease-curtain)',
          transform: isParting ? 'translateX(-100%)' : 'translateX(0)',
          boxShadow: 'inset -24px 0 60px rgba(4, 30, 22, 0.55)',
        }}
      />
      <div
        className="salon-grain absolute inset-y-0 right-0 w-1/2 bg-[#064E3B] transition-transform duration-[640ms]"
        style={{
          transitionTimingFunction: 'var(--ease-curtain)',
          transform: isParting ? 'translateX(100%)' : 'translateX(0)',
          boxShadow: 'inset 24px 0 60px rgba(4, 30, 22, 0.55)',
        }}
      />

      {/* Warm candlelight center bloom + Antique Gold Archival Hairline */}
      <div
        className="relative z-10 flex flex-col items-center px-6 text-center transition-all duration-300"
        style={{
          opacity: isParting ? 0 : 1,
          transform: isParting ? 'scale(0.96)' : 'scale(1)',
        }}
      >
        <div
          className="font-display flex items-center gap-[0.14em] text-5xl tracking-[0.16em] text-[#F8E7C9] sm:text-6xl"
          style={{ textShadow: '0 6px 26px rgba(3, 24, 18, 0.45)' }}
        >
          {LETTERS.map((ch, idx) => (
            <span key={ch} className="overflow-hidden">
              <span
                className="curtain-glyph"
                style={{ animationDelay: `${110 + idx * 42}ms` }}
              >
                {ch}
              </span>
            </span>
          ))}
        </div>

        <span
          className="mt-4 block h-px w-36 origin-center bg-[#F8E7C9]/30 transition-transform duration-500"
          style={{ transitionTimingFunction: 'var(--ease-cinema)' }}
        />

        <p className="font-mono mt-3 text-[11px] uppercase tracking-[0.26em] text-[#EAB65C]">
          Private Screening Salon
        </p>
      </div>
    </div>
  );
}
