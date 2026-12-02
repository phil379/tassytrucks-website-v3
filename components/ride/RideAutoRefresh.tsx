'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * The light live feel for /ride/<token> (LIVE_MAP_01): while a ride is
 * active, re-render the server page every ~20 seconds so the stage board
 * and the live map move without the rider touching anything. The page
 * mounts this only for active views; a completed or cancelled ride is
 * never polled. Refreshing re-runs the same token-gated server read —
 * no new data path is opened to the client.
 */
export default function RideAutoRefresh({ intervalMs = 20_000 }: { intervalMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), intervalMs);
    return () => clearInterval(id);
  }, [router, intervalMs]);
  return null;
}
