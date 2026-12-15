import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { LiveSession } from '../types';

interface LiveTimerContextType {
  sessions: LiveSession[];
  loading: boolean;
  refreshSessions: () => Promise<void>;
  startSession: (data: any) => Promise<any>;
  pauseSession: (sessionId: number, reason?: string) => Promise<boolean>;
  resumeSession: (sessionId: number) => Promise<boolean>;
  transferStation: (sessionId: number, newStationId: number) => Promise<boolean>;
  stopSession: (sessionId: number, options?: any) => Promise<any>;
}

const LiveTimerContext = createContext<LiveTimerContextType | undefined>(undefined);

export const LiveTimerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sessions, setSessions] = useState<LiveSession[]>([]);
  const [loading, setLoading] = useState(false);
  const intervalRef = useRef<any>(null);

  const fetchLive = async () => {
    try {
      const res = await fetch('/api/sessions/live');
      const data = await res.json();
      if (data && data.success && Array.isArray(data.sessions)) {
        setSessions(data.sessions);
      }
    } catch (e) {
      console.error('Failed to load live sessions', e);
    }
  };

  useEffect(() => {
    fetchLive();
    // Poll server every 2 seconds for fresh accurate server billing numbers
    intervalRef.current = setInterval(fetchLive, 2000);
    return () => clearInterval(intervalRef.current);
  }, []);

  // Local second-by-second increment tick for ultra-smooth UI timer display
  useEffect(() => {
    const tick = setInterval(() => {
      setSessions(prev =>
        (Array.isArray(prev) ? prev : []).map(s => {
          if (s && s.status === 'RUNNING') {
            const elapsed = (s.liveElapsedSeconds || 0) + 1;
            return {
              ...s,
              liveElapsedSeconds: elapsed,
              liveDurationMins: Math.ceil(elapsed / 60)
            };
          }
          return s;
        })
      );
    }, 1000);
    return () => clearInterval(tick);
  }, []);

  const startSession = async (data: any) => {
    const res = await fetch('/api/sessions/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const result = await res.json();
    if (result.success) {
      await fetchLive();
    }
    return result;
  };

  const pauseSession = async (sessionId: number, reason = 'Staff paused') => {
    const res = await fetch(`/api/sessions/${sessionId}/pause`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason })
    });
    const result = await res.json();
    if (result.success) {
      await fetchLive();
      return true;
    }
    return false;
  };

  const resumeSession = async (sessionId: number) => {
    const res = await fetch(`/api/sessions/${sessionId}/resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    const result = await res.json();
    if (result.success) {
      await fetchLive();
      return true;
    }
    return false;
  };

  const transferStation = async (sessionId: number, newStationId: number) => {
    const res = await fetch(`/api/sessions/${sessionId}/transfer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newStationId })
    });
    const result = await res.json();
    if (result.success) {
      await fetchLive();
      return true;
    }
    return false;
  };

  const stopSession = async (sessionId: number, options = {}) => {
    const res = await fetch(`/api/sessions/${sessionId}/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options)
    });
    const result = await res.json();
    if (result.success) {
      await fetchLive();
    }
    return result;
  };

  return (
    <LiveTimerContext.Provider value={{
      sessions,
      loading,
      refreshSessions: fetchLive,
      startSession,
      pauseSession,
      resumeSession,
      transferStation,
      stopSession
    }}>
      {children}
    </LiveTimerContext.Provider>
  );
};

export const useLiveTimers = () => {
  const context = useContext(LiveTimerContext);
  if (!context) throw new Error('useLiveTimers must be used within a LiveTimerProvider');
  return context;
};
