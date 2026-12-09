'use client';

import { ChevronLeft, ChevronRight, Maximize } from 'lucide-react';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';

import { cn } from '@/lib/utils';

type Slide = { src: string; srcSet: string; alt: string };

type Labels = {
  prev: string;
  next: string;
  fullscreen: string;
  viewer: string;
};

/** Slayt değişince yayılan olay; `#n` adresi tek doğruluk kaynağı. */
const CHANGE_EVENT = 'deck:change';

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/** `#3` → 2 (sıfırdan). Geçersiz ya da yoksa ilk slayt. */
function readIndex() {
  const n = Number(window.location.hash.slice(1));
  return Number.isInteger(n) && n > 0 ? n - 1 : 0;
}

const noop = () => () => {};

/**
 * Slayt görünümü. Her an **tek slayt** gösteriliyor ve sahnenin ortasına
 * oturtuluyor; yanındaki slaytlar önden yüklensin diye görünmez olarak
 * hazır duruyor.
 *
 * Önceki sürüm slaytları yatay bir kaydırma şeridine diziyordu. Şerit bir
 * slayt sınırında durmadığında (tarayıcı yakınlaştırması, trackpad, Safari)
 * slaytın bir kenarı kesilip yanında boşluk kalıyordu. Burada kaydırma yok:
 * geçiş yalnızca slayt numarasını değiştiriyor.
 *
 * Gezinme: alttaki düğmeler, klavye (← →, PageUp/PageDown, boşluk,
 * Home/End), dokunmatik ekranda yatay kaydırma hareketi. Geçerli slayt
 * adresin sonunda (`#3`), yani belirli bir slayt link olarak paylaşılabiliyor.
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
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const total = slides.length;

  const fromHash = useSyncExternalStore(subscribe, readIndex, () => 0);
  const index = Math.min(total - 1, fromHash);
  // Tam ekran desteği yalnızca tarayıcıda bilinir (iPhone Safari'de yok).
  const canFullscreen = useSyncExternalStore(
    noop,
    () => Boolean(document.fullscreenEnabled),
    () => false,
  );

  const go = useCallback(
    (target: number) => {
      const next = Math.max(0, Math.min(total - 1, target));
      if (next === readIndex()) return;
      const hash = next === 0 ? '' : `#${next + 1}`;
      history.replaceState(null, '', `${window.location.pathname}${hash}`);
      window.dispatchEvent(new Event(CHANGE_EVENT));
    },
    [total],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const from = readIndex();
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
      {/* Sahne. `container-type: size` sayesinde slayt kutusu, sahnenin
          genişliği ile yüksekliğinden çıkan genişliğin küçüğü kadar oluyor:
          her pencere oranında tam 16:9, hiçbir kenarı kesilmeden ortada.
          `touch-action`: yatay hareketi tarayıcı kaydırma sanmasın, bize
          gelsin; dikey kaydırma ve iki parmakla yakınlaştırma serbest. */}
      <div
        role="region"
        aria-roledescription="carousel"
        aria-label={labels.viewer}
        className="flex min-h-0 flex-1 items-center justify-center p-3 [container-type:size] [touch-action:pan-y_pinch-zoom] sm:p-6"
        onPointerDown={(event) => {
          if (event.pointerType === 'mouse') return;
          swipeRef.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerUp={(event) => {
          const start = swipeRef.current;
          swipeRef.current = null;
          if (!start) return;
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
          go(readIndex() + (dx < 0 ? 1 : -1));
        }}
        onPointerCancel={() => {
          swipeRef.current = null;
        }}
      >
        <div
          className="relative shrink-0 shadow-[0_0_0_1px_rgb(255_255_255/0.08)]"
          style={{
            width: `min(100cqw, calc(100cqh * ${width} / ${height}))`,
            aspectRatio: `${width} / ${height}`,
          }}
        >
          {slides.map((slide, i) => {
            // Yalnız geçerli slayt ve iki komşusu sayfada: komşular görünmez
            // ama yüklenmiş olur, geçiş anında boş kare görünmez.
            if (Math.abs(i - index) > 1) return null;
            const current = i === index;
            return (
              /* Düz `<img>`: dosyalar zaten boyutlandırılmış statik JPEG'ler,
                 görsel optimizasyonundan geçirmenin kazancı yok. */
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                key={slide.src}
                src={slide.src}
                srcSet={slide.srcSet}
                sizes="100vw"
                alt={current ? slide.alt : ''}
                aria-hidden={current ? undefined : true}
                width={width}
                height={height}
                decoding="async"
                draggable={false}
                className={cn(
                  'absolute inset-0 h-full w-full select-none',
                  !current && 'invisible',
                )}
              />
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-center gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => go(readIndex() - 1)}
          disabled={index === 0}
          aria-label={labels.prev}
          className={buttonClass}
        >
          <ChevronLeft className="size-5" />
        </button>
        <span
          aria-live="polite"
          className="min-w-16 text-center text-sm tabular-nums"
        >
          {index + 1} / {total}
        </span>
        <button
          type="button"
          onClick={() => go(readIndex() + 1)}
          disabled={index === total - 1}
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
