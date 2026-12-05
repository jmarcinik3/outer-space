import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

// A card row that scrolls sideways: mouse drag and vertical wheel scroll it, edges fade where cards hide.
// Spread `props` on the row element. A drag past 4px swallows the click so no card gets picked.
export function useScrollRow() {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const [fades, setFades] = useState('');
  const update = () => {
    const v = ref.current;
    if (!v) return;
    const f = (v.scrollLeft > 1 ? 'l' : '') + (v.scrollLeft < v.scrollWidth - v.clientWidth - 1 ? 'r' : '');
    setFades((old) => (old === f ? old : f));
  };
  useEffect(update);
  // The page scrolls on once the row hits its end.
  useEffect(() => {
    const v = ref.current!;
    const onWheel = (e: WheelEvent) => {
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const max = v.scrollWidth - v.clientWidth;
      if ((d < 0 && v.scrollLeft <= 0) || (d > 0 && v.scrollLeft >= max - 1)) return;
      e.preventDefault();
      v.scrollLeft += d;
    };
    v.addEventListener('wheel', onWheel, { passive: false });
    return () => v.removeEventListener('wheel', onWheel);
  }, []);
  const style: CSSProperties = {
    display: 'flex', gap: 8, flex: 1, minWidth: 0, overflowX: 'auto',
    maskImage: `linear-gradient(to right, ${fades.includes('l') ? 'transparent' : '#000'}, #000 24px, #000 calc(100% - 24px), ${fades.includes('r') ? 'transparent' : '#000'})`,
  };
  return {
    ref,
    className: 'no-scrollbar',
    onScroll: update,
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse' && e.button === 0) drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft, moved: false };
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      if (!d || !(e.buttons & 1)) return;
      if (Math.abs(e.clientX - d.x) > 4) d.moved = true;
      if (d.moved) e.currentTarget.scrollLeft = d.left - (e.clientX - d.x);
    },
    onPointerUp: () => setTimeout(() => (drag.current = null)),
    onClickCapture: (e: React.MouseEvent) => {
      if (drag.current?.moved) e.stopPropagation();
    },
    style,
  };
}
