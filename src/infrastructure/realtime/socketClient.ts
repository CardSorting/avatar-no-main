/**
 * Minimal Phoenix Channels client.
 *
 * Connects to the Phoenix realtime socket using a Firebase ID token, joins
 * channels, and cleans up. Firebase stays the source of truth for auth: the
 * token is supplied as a connect param and re-supplied on reconnect.
 */
import { Socket, Channel } from 'phoenix';
import { getFreshIdToken } from '../authToken';
import { auth } from '../firebase';

function resolveRealtimeUrl(): string {
  if (process.env.NEXT_PUBLIC_REALTIME_URL) {
    return process.env.NEXT_PUBLIC_REALTIME_URL;
  }

  const apiUrl = process.env.NEXT_PUBLIC_AVATAR_API_URL || 'http://localhost:4000/api/avatar';

  try {
    const url = new URL(apiUrl);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.pathname = '/socket';
    url.search = '';
    return url.toString().replace(/\/$/, '');
  } catch {
    return 'ws://localhost:4000/socket';
  }
}

const REALTIME_URL = resolveRealtimeUrl();

let socket: Socket | null = null;
let currentToken: string | null = null;
let tokenListenerBound = false;

async function ensureSocket(): Promise<Socket> {
  currentToken = await getFreshIdToken();

  // Keep the token fresh so reconnects re-authenticate; drop the socket on sign-out.
  if (!tokenListenerBound) {
    auth.onIdTokenChanged(async (user) => {
      if (user && !user.isAnonymous) {
        try {
          currentToken = await user.getIdToken();
        } catch {
          /* keep the previous token; the next reconnect will retry */
        }
      } else {
        currentToken = null;
        disconnectRealtime();
      }
    });
    tokenListenerBound = true;
  }

  if (socket) {
    return socket;
  }

  // `params` is a function so the latest token is used on every (re)connect.
  socket = new Socket(REALTIME_URL, { params: () => ({ token: currentToken }) });
  socket.connect();
  return socket;
}

export type EventHandlers = Record<string, (payload: unknown) => void>;

export interface ChannelHandle {
  channel: Channel;
  leave: () => void;
}

/**
 * Joins a topic, wiring the given event handlers. Resolves once the join is
 * acknowledged; rejects on error/timeout (e.g. failed authorization).
 */
export async function joinChannel(topic: string, handlers: EventHandlers): Promise<ChannelHandle> {
  const sock = await ensureSocket();
  const channel = sock.channel(topic, {});

  for (const [event, handler] of Object.entries(handlers)) {
    channel.on(event, handler);
  }

  await new Promise<void>((resolve, reject) => {
    channel
      .join()
      .receive('ok', () => resolve())
      .receive('error', (resp) => reject(new Error(`channel join failed: ${JSON.stringify(resp)}`)))
      .receive('timeout', () => reject(new Error('channel join timed out')));
  });

  return {
    channel,
    leave: () => {
      try {
        channel.leave();
      } catch {
        /* noop */
      }
    },
  };
}

/** Disconnects the shared socket (e.g. on sign-out). */
export function disconnectRealtime(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
