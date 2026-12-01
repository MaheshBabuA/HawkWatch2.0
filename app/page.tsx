'use client';

import { useCallback, useState } from 'react';
import HawkWatchMonitor from '@/components/HawkWatchMonitor';
import ChatInterface from '@/components/chat-interface';
import type { Timestamp } from '@/app/types';

export default function HomePage() {
  const [incidents, setIncidents] = useState<Timestamp[]>([]);

  const handleIncidentLogged = useCallback((incident: Timestamp) => {
    setIncidents((prev) => [incident, ...prev].slice(0, 30));
  }, []);

  return (
    <main className="min-h-[calc(100vh-8rem)] bg-black text-white py-2">
      <HawkWatchMonitor onIncidentLogged={handleIncidentLogged} />
      <ChatInterface timestamps={incidents} />
    </main>
  );
}
