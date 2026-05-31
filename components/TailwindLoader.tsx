'use client';

import { useEffect } from 'react';

export default function TailwindLoader() {
  useEffect(() => {
    // Avoid appending multiple times if component re-renders
    if (document.querySelector('script[src="https://cdn.tailwindcss.com"]')) {
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://cdn.tailwindcss.com';
    script.async = true;
    document.head.appendChild(script);
  }, []);

  return null;
}
