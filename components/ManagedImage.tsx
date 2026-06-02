import React, { useCallback, useEffect, useRef, useState } from 'react';

type ManagedImageProps = Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  src?: string;
  unloadWhenHidden?: boolean;
  rootMargin?: string;
};

export const ManagedImage: React.FC<ManagedImageProps> = ({
  src,
  loading = 'lazy',
  decoding = 'async',
  unloadWhenHidden = loading !== 'eager',
  rootMargin = '640px',
  onError,
  ...props
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [shouldLoad, setShouldLoad] = useState(!unloadWhenHidden);

  const releaseImage = useCallback((img: HTMLImageElement | null) => {
    if (!img) return;
    img.removeAttribute('src');
    img.removeAttribute('srcset');
    img.onload = null;
    img.onerror = null;
  }, []);

  const setImageRef = useCallback((node: HTMLImageElement | null) => {
    if (imgRef.current && imgRef.current !== node) {
      releaseImage(imgRef.current);
    }

    imgRef.current = node;
  }, [releaseImage]);

  useEffect(() => {
    const img = imgRef.current;
    if (!img || !unloadWhenHidden) {
      setShouldLoad(true);
      return;
    }

    if (typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = Boolean(entry?.isIntersecting);
        setShouldLoad(visible);
        if (!visible) {
          img.removeAttribute('src');
          img.removeAttribute('srcset');
        }
      },
      { rootMargin }
    );

    observer.observe(img);
    return () => observer.disconnect();
  }, [rootMargin, src, unloadWhenHidden]);

  useEffect(() => {
    return () => {
      releaseImage(imgRef.current);
    };
  }, [releaseImage]);

  return (
    <img
      ref={setImageRef}
      src={shouldLoad ? src : undefined}
      loading={loading}
      decoding={decoding}
      onError={(event) => {
        const img = event.currentTarget;
        img.removeAttribute('src');
        img.removeAttribute('srcset');
        onError?.(event);
      }}
      {...props}
    />
  );
};
