import { useRef, useState, type ReactNode } from 'react';

export type SheetSnap = 'min' | 'mid' | 'full';

interface MobileBottomSheetProps {
  title: string;
  meta: string;
  snap: SheetSnap;
  onSnapChange: (snap: SheetSnap) => void;
  children: ReactNode;
}

export function MobileBottomSheet({
  title,
  meta,
  snap,
  onSnapChange,
  children,
}: MobileBottomSheetProps) {
  const startYRef = useRef<number | null>(null);
  const [dragOffset, setDragOffset] = useState(0);

  const cycleSnap = () => {
    if (snap === 'min') onSnapChange('mid');
    else if (snap === 'mid') onSnapChange('full');
    else onSnapChange('min');
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    startYRef.current = e.touches[0].clientY;
    setDragOffset(0);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startYRef.current === null) return;
    const delta = e.touches[0].clientY - startYRef.current;
    setDragOffset(delta);
  };

  const handleTouchEnd = () => {
    if (startYRef.current === null) return;
    const delta = dragOffset;
    startYRef.current = null;
    setDragOffset(0);

    if (delta < -40) {
      if (snap === 'min') onSnapChange('mid');
      else if (snap === 'mid') onSnapChange('full');
    } else if (delta > 40) {
      if (snap === 'full') onSnapChange('mid');
      else if (snap === 'mid') onSnapChange('min');
    }
  };

  // Sheet total height is 78dvh; translateY reveals min (54px), mid (44dvh), or full (78dvh)
  const baseTranslate =
    snap === 'full'
      ? 'translateY(0%)'
      : snap === 'mid'
        ? 'translateY(42%)'
        : 'translateY(calc(100% - 54px))';

  return (
    <div
      className="lg:hidden fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom,0px))] z-30 h-[76dvh] pointer-events-none"
    >
      <div
        className="pointer-events-auto h-full flex flex-col rounded-t-3xl bg-white/95 dark:bg-[#171717]/95 backdrop-blur-xl shadow-2xl border-t border-neutral-200 dark:border-neutral-800"
        style={{
          transform: dragOffset
            ? `translateY(calc(${snap === 'full' ? '0%' : snap === 'mid' ? '42%' : '100% - 54px'} + ${dragOffset}px))`
            : baseTranslate,
          transition: dragOffset ? 'none' : 'transform 240ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Tirador táctil + barra meta */}
        <button
          type="button"
          onClick={cycleSnap}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="w-full shrink-0 px-5 pt-2.5 pb-2.5 flex flex-col items-center gap-2 border-b border-neutral-100 dark:border-neutral-800 touch-none"
          aria-label={`Panel ${title}`}
        >
          <span className="h-1.5 w-11 rounded-full bg-neutral-300 dark:bg-neutral-700" />
          <div className="w-full flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-neutral-950 dark:text-neutral-100 truncate">
              {title}
            </span>
            <span className="text-xs font-semibold font-tabular text-neutral-500 dark:text-neutral-400 shrink-0">
              {meta}
            </span>
          </div>
        </button>

        {/* Contenido interno deslizable */}
        <div className="native-scroll flex-1 min-h-0">{children}</div>
      </div>
    </div>
  );
}
