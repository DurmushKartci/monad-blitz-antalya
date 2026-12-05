'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { ClockResponse, ServerEvent } from '@gunes-payi/shared';
import { api } from './api';
import { subscribeEvents } from './events';

interface LiveState { online: boolean; clock: ClockResponse | null; event: ServerEvent | null; stopped: boolean }
const initial: LiveState = { online: false, clock: null, event: null, stopped: false };
const Context = createContext<LiveState>(initial);

/** One application stream; connection status is independent of whether the demo clock runs. */
export function LiveProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(initial);
  useEffect(() => {
    let active = true;
    let tickReceived = false;
    api.getClock().then(clock => {
      if (active && !tickReceived) setState(s => ({ ...s, clock }));
    }).catch(() => {});
    const stop = subscribeEvents({
      onStatus: status => setState(s => ({ ...s, online: status === 'live' })),
      onTick: e => { tickReceived = true; setState(s => ({ ...s, clock: e.data.clock, stopped: e.data.clock.running ? false : s.stopped })); },
      onDemoStopped: () => setState(s => ({ ...s, stopped: true, clock: s.clock ? { ...s.clock, running: false, nextSettlementInSec: 0 } : null })),
      onEvent: event => setState(s => ({ ...s, event })),
    });
    return () => { active = false; stop(); };
  }, []);
  return <Context.Provider value={state}>{children}</Context.Provider>;
}
export const useLive = () => useContext(Context);
