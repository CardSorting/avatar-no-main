'use client';

/**
 * Tiny realtime client component.
 *
 * Drop this into a Server Component page. It resolves the current Firebase user,
 * joins that user's realtime channel ("user:{uid}"), and forwards generation
 * lifecycle events both to optional callbacks and as window CustomEvents
 * ("avatar:generation_completed", etc.) so loosely-coupled UI can react without
 * turning the whole page into a Client Component.
 */
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '@/src/infrastructure/firebase';
import { joinChannel } from '@/src/infrastructure/realtime/socketClient';

export interface GenerationEvent {
  generationId?: string;
  imageUrl?: string;
  creditsRemaining?: number;
  creditCost?: number;
  error?: string;
  [key: string]: unknown;
}

interface GenerationRealtimeProps {
  onStarted?: (event: GenerationEvent) => void;
  onProgress?: (event: GenerationEvent) => void;
  onCompleted?: (event: GenerationEvent) => void;
  onFailed?: (event: GenerationEvent) => void;
  /** Revalidate server-rendered data after a completed generation. Default: true. */
  refreshOnComplete?: boolean;
}

export function GenerationRealtime(props: GenerationRealtimeProps): null {
  const router = useRouter();

  // Hold the latest callbacks in a ref so changing inline props doesn't re-join.
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    let active = true;
    let leave = () => {};

    const emit = (name: string, detail: GenerationEvent) => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(`avatar:${name}`, { detail }));
      }
    };

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      leave();
      leave = () => {};

      if (!user || user.isAnonymous) {
        return;
      }

      joinChannel(`user:${user.uid}`, {
        generation_started: (payload) => {
          const event = payload as GenerationEvent;
          propsRef.current.onStarted?.(event);
          emit('generation_started', event);
        },
        // Progress updates are high-frequency UI state only — no router refresh.
        generation_progress: (payload) => {
          const event = payload as GenerationEvent;
          propsRef.current.onProgress?.(event);
          emit('generation_progress', event);
        },
        generation_completed: (payload) => {
          const event = payload as GenerationEvent;
          propsRef.current.onCompleted?.(event);
          emit('generation_completed', event);
          if (propsRef.current.refreshOnComplete !== false) {
            router.refresh();
          }
        },
        generation_failed: (payload) => {
          const event = payload as GenerationEvent;
          propsRef.current.onFailed?.(event);
          emit('generation_failed', event);
          // Credits were refunded server-side; resync any server-rendered balance.
          router.refresh();
        },
      })
        .then((handle) => {
          if (active) {
            leave = handle.leave;
          } else {
            handle.leave();
          }
        })
        .catch((error) => {
          console.warn('Realtime channel join failed:', error);
        });
    });

    return () => {
      active = false;
      unsubscribe();
      leave();
    };
  }, [router]);

  return null;
}
