import { useEffect, useRef, useState } from 'react';
import { BrandEmblem } from './BrandMark.jsx';

/**
 * Imagen gastronómica resiliente con soporte seguro para caché del navegador,
 * carga inmediata opcional (chat/modales) y respaldo elegante de marca.
 */
export default function DishImage({
  src,
  alt,
  className = '',
  fallbackText = 'El Buen Sabor',
  eager = false,
}) {
  const imgRef = useRef(null);
  const prevSrcRef = useRef(src);
  const [failed, setFailed] = useState(!src);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (prevSrcRef.current !== src) {
      prevSrcRef.current = src;
      setFailed(!src);
      setLoaded(false);
    }

    if (!src) {
      setFailed(true);
      setLoaded(false);
      return;
    }

    const img = imgRef.current;
    if (img && img.complete) {
      if (img.naturalWidth > 0) {
        setLoaded(true);
        setFailed(false);
      } else {
        setFailed(true);
      }
    }
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#241F1C] to-[#3B181B] text-[#D5AB67] ${className}`}
      >
        <BrandEmblem size={36} variant="dark" />
        <span className="font-display mt-2 px-3 text-center text-xs font-semibold tracking-wide text-[#FAF7F2]/85">
          {fallbackText}
        </span>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#F3EDE3] ${className}`}>
      {!loaded && (
        <div className="absolute inset-0 animate-pulse bg-gradient-to-r from-[#F3EDE3] via-[#FAF7F2] to-[#F3EDE3]" />
      )}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        onLoad={() => {
          setLoaded(true);
          setFailed(false);
        }}
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover transition-opacity duration-200 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
