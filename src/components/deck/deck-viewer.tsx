'use client';

import { ChevronLeft, ChevronRight, Maximize } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { cn } from '@/lib/utils';

type Slide = { src: string; srcSet: string; alt: string };

const noop = () => () => {};

type Labels = {
  prev: string;
  next: string;
  fullscreen: string;
  viewer: string;
};

/**
 * Slayt görünümü. Slaytlar yatay bir `scroll-snap` şeridinde: telefonda
 * kaydırma tarayıcının kendi hareketi, masaüstünde oklar, klavye (← →,
 * PageUp/PageDown, boşluk, Home/End) ve alttaki düğmeler aynı şeridi
 * kaydırıyor. Hangi slaytta olunduğu adresin sonuna `#3` gibi yazılıyor;
 * böylece belirli bir slayt link olarak paylaşılabiliyor.
 */
export function DeckViewer({
  slides,
  width,
  height,
  labels,
}: {
  slides: Slide[];
  width: number;
  height: number;
  labels: Labels;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  /*
    Gidilmekte olan slayt. Yumuşak kaydırma sürerken `current` hâlâ eski
    slaytı gösterir; art arda basılan oklar ondan sayarsa slayt atlanırdı.
    Düğme ve klavye buradan sayıyor, `pending` iken kaydırma olayı hedefi
    ezmiyor; elle kaydırmada (parmak, trackpad) hedef konumu izliyor.
  */
  const targetRef = useRef(0);
  const pendingRef = useRef(false);
  // Tam ekran desteği yalnızca tarayıcıda bilinir (iPhone Safari'de yok).
  const canFullscreen = useSyncExternalStore(
    noop,
    () => Boolean(document.fullscreenEnabled),
    () => false,
  );
  const total = slides.length;

  const go = useCallback(
    (index: number, smooth = true) => {
      const track = trackRef.current;
      if (!track) return;
      const target = Math.max(0, Math.min(total - 1, index));
      targetRef.current = target;
      pendingRef.current = smooth;
      track.scrollTo({
        left: target * track.clientWidth,
        behavior: smooth ? 'smooth' : 'instant',
      });
    },
    [total],
  );

  // Adresteki `#n` ile açılış.
  useEffect(() => {
    const fromHash = Number(window.location.hash.slice(1));
    if (Number.isInteger(fromHash) && fromHash > 1) go(fromHash - 1, false);
  }, [go]);

  // Kaydırma konumundan geçerli slayt; adres de buna göre güncelleniyor.
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const index = Math.round(track.scrollLeft / track.clientWidth);
        setCurrent(index);
        if (!pendingRef.current) targetRef.current = index;
        else if (index === targetRef.current) pendingRef.current = false;
        const hash = index === 0 ? '' : `#${index + 1}`;
        if (window.location.hash !== hash)
          history.replaceState(null, '', `${window.location.pathname}${hash}`);
      });
    };
    track.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      track.removeEventListener('scroll', onScroll);
    };
  }, []);

  // Pencere boyutu değişince (döndürme, tam ekran) aynı slaytta kal.
  useEffect(() => {
    const onResize = () => go(targetRef.current, false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [go]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const from = targetRef.current;
      const keys: Record<string, number> = {
        ArrowRight: from + 1,
        PageDown: from + 1,
        ' ': from + 1,
        ArrowLeft: from - 1,
        PageUp: from - 1,
        Home: 0,
        End: total - 1,
      };
      const target = keys[event.key];
      if (target === undefined) return;
      event.preventDefault();
      go(target);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, total]);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void frameRef.current?.requestFullscreen();
  };

  const buttonClass =
    'focus-visible:ring-ring inline-flex size-10 items-center justify-center border border-foreground/15 transition-colors hover:bg-foreground/10 focus-visible:ring-2 focus-visible:outline-none disabled:opacity-30 disabled:hover:bg-transparent';

  return (
    <div ref={frameRef} className="bg-background flex min-h-0 flex-1 flex-col">
      <div
        ref={trackRef}
        role="region"
        aria-roledescription="carousel"
        aria-label={labels.viewer}
        tabIndex={0}
        className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] focus-visible:outline-none [&::-webkit-scrollbar]:hidden"
      >
        {slides.map((slide, index) => (
          <div
            key={slide.src}
            role="group"
            aria-roledescription="slide"
            aria-label={slide.alt}
            className="flex w-full shrink-0 snap-center items-center justify-center p-3 [container-type:size] sm:p-6"
          >
            {/* Görselin kutusu slaytın kendisi kadar: genişlik, alanın
                genişliği ile yüksekliğinden çıkan genişliğin küçüğü (`cq`
                birimleri bu kutunun iç ölçüsü). `object-contain` ile tam alan
                kaplayan bir kutu, oran farklı olunca slaytın yanında boşluk
                bırakıyor ve slayt kesilmiş gibi görünüyordu.

                Düz `<img>`: dosyalar zaten boyutlandırılmış statik JPEG'ler,
                görsel optimizasyonundan geçirmenin kazancı yok. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={slide.src}
              srcSet={slide.srcSet}
              sizes="100vw"
              alt={slide.alt}
              width={width}
              height={height}
              loading={index < 2 ? 'eager' : 'lazy'}
              decoding="async"
              style={{
                width: `min(100cqw, calc(100cqh * ${width} / ${height}))`,
                aspectRatio: `${width} / ${height}`,
              }}
              className="h-auto max-w-none shadow-[0_0_0_1px_rgb(255_255_255/0.08)]"
            />
          </div>
        ))}
      </div>

      <div className="flex items-center justify-center gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => go(targetRef.current - 1)}
          disabled={current === 0}
          aria-label={labels.prev}
          className={buttonClass}
        >
          <ChevronLeft className="size-5" />
        </button>
        <span
          aria-live="polite"
          className="min-w-16 text-center text-sm tabular-nums"
        >
          {current + 1} / {total}
        </span>
        <button
          type="button"
          onClick={() => go(targetRef.current + 1)}
          disabled={current === total - 1}
          aria-label={labels.next}
          className={buttonClass}
        >
          <ChevronRight className="size-5" />
        </button>
        {canFullscreen && (
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={labels.fullscreen}
            className={cn(buttonClass, 'ml-2 max-sm:hidden')}
          >
            <Maximize className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
}
