import { libraryStore } from '@/data/libraryStore';
import type { Film } from '@/data/types';

export function resolvePosterImageSrc(film: Film, width: 'w185' | 'w342' | 'w780' = 'w342'): string | undefined {
  if (film.posterPath) {
    const normalized = film.posterPath.startsWith('/') ? film.posterPath.slice(1) : film.posterPath;
    return `/api/poster/${width}/${normalized}`;
  }
  return film.posterDataUrl;
}

export function resolveBackdropImageSrc(film: Film, width: 'w780' | 'w1280' = 'w1280'): string | undefined {
  if (film.backdropPath) {
    const normalized = film.backdropPath.startsWith('/') ? film.backdropPath.slice(1) : film.backdropPath;
    return `/api/poster/${width}/${normalized}`;
  }
  return resolvePosterImageSrc(film, 'w780');
}

function rgbToOklchSpine(r: number, g: number, b: number): { spineColor: string; spineInk: string } {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const lum = (max + min) / 2;
  const delta = max - min;

  let hue = 60;
  if (delta > 0.01) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    if (max === rn) {
      hue = ((gn - bn) / delta) % 6;
    } else if (max === gn) {
      hue = (bn - rn) / delta + 2;
    } else {
      hue = (rn - gn) / delta + 4;
    }
    hue = Math.round(((hue * 60) + 360) % 360);
  }

  const clampedLightness = Math.max(0.41, Math.min(0.64, Number((0.36 + lum * 0.34).toFixed(2))));
  const chroma = Math.max(0.05, Math.min(0.16, Number((delta * 0.19).toFixed(2))));

  return {
    spineColor: `oklch(${clampedLightness} ${chroma} ${hue})`,
    spineInk: clampedLightness > 0.58 ? 'oklch(0.16 0.02 60)' : 'oklch(0.95 0.01 75)',
  };
}

export async function extractPaletteFromImageUrl(
  imageUrl: string,
): Promise<{ spineColor: string; spineInk: string } | null> {
  if (typeof fetch !== 'function' || typeof createImageBitmap !== 'function' || typeof document === 'undefined') {
    return null;
  }

  try {
    const response = await fetch(imageUrl, { mode: 'cors' });
    if (!response.ok) {
      return null;
    }
    const blob = await response.blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 24;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return null;
    }
    ctx.drawImage(bitmap, 0, 0, 16, 24);
    bitmap.close();

    const data = ctx.getImageData(0, 0, 16, 24).data;
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let weightSum = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const spread = Math.max(r, g, b) - Math.min(r, g, b);
      const weight = 1 + spread / 48;
      rSum += r * weight;
      gSum += g * weight;
      bSum += b * weight;
      weightSum += weight;
    }

    if (weightSum === 0) {
      return null;
    }

    return rgbToOklchSpine(rSum / weightSum, gSum / weightSum, bSum / weightSum);
  } catch {
    return null;
  }
}

export function scheduleIdlePaletteExtraction(film: Film): () => void {
  if (film.paletteExtracted || !film.posterPath) {
    return () => {};
  }

  const posterUrl = resolvePosterImageSrc(film, 'w185');
  if (!posterUrl) {
    return () => {};
  }

  let cancelled = false;
  const run = async () => {
    if (cancelled) {
      return;
    }
    const palette = await extractPaletteFromImageUrl(posterUrl);
    if (!cancelled && palette) {
      await libraryStore.updateFilm(film.id, {
        spineColor: palette.spineColor,
        spineInk: palette.spineInk,
        paletteExtracted: true,
      });
    }
  };

  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    const id = window.requestIdleCallback(() => {
      void run();
    });
    return () => {
      cancelled = true;
      window.cancelIdleCallback(id);
    };
  }

  const timeoutId = globalThis.setTimeout(() => {
    void run();
  }, 120);
  return () => {
    cancelled = true;
    globalThis.clearTimeout(timeoutId);
  };
}
