import { useState } from 'react';

interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandMarkProps['size']>, string> = {
  sm: 'h-7 w-7 rounded-lg',
  md: 'h-9 w-9 rounded-xl',
  lg: 'h-14 w-14 rounded-2xl',
  xl: 'h-20 w-20 rounded-2xl',
};

export function BrandMark({ size = 'md', className = '' }: BrandMarkProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} ${className} flex shrink-0 items-center justify-center border border-[var(--border-strong)] bg-[var(--accent-gold-soft)] font-[var(--font-display)] font-semibold tracking-wider text-[var(--accent-gold)]`}
        aria-label="SV AI emblem"
      >
        SV
      </div>
    );
  }

  return (
    <div
      className={`${SIZE_CLASSES[size]} ${className} relative shrink-0 overflow-hidden border border-[var(--border-strong)] bg-[#000000]`}
    >
      <img
        src="/assets/aistudio/Luminous_Golden_Vaishnava_Tilak_Emblem_34155a5a.png"
        alt="SV AI emblem"
        draggable={false}
        onError={() => setFailed(true)}
        className="h-full w-full scale-[1.08] object-cover object-[center_47%] mix-blend-screen"
      />
    </div>
  );
}
