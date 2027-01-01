// Socket.io ki jagah Supabase Realtime. Pages wale event names same hain.
import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

export const refreshSocketAuth = () => {};
export const disconnectSocket = () => supabase.removeAllChannels();
const socket = { emit: () => {}, on: () => {}, off: () => {} };

const emitLocation = (p) => {
  supabase.from('trips').update({ lastLocation: { lat: p.lat, lng: p.lng, speed: p.speed ?? 0 } })
    .eq('_id', p.tripId).eq('status', 'ONGOING')
    .then(({ error }) => error && console.error('location update:', error.message));
  return true;
};

export const useSocket = (handlers = {}) => {
  const ref = useRef(handlers);
  ref.current = handlers;
  const [isConnected, setConnected] = useState(false);

  useEffect(() => {
    const fire = (name, payload) => ref.current[name]?.(payload);
    const channel = supabase.channel(`trips-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trips' }, ({ eventType, new: t }) => {
        if (eventType === 'INSERT') fire('bus:trip_started', t);
        else if (t.status === 'COMPLETED') fire('bus:trip_ended', t);
        else if (t.lastLocation) fire('trip:location_update', { tripId: t._id, busId: t.bus, ...t.lastLocation });
      })
      .subscribe((s) => setConnected(s === 'SUBSCRIBED'));
    return () => { supabase.removeChannel(channel); };
  }, []);

  return { socket, isConnected, isAuthenticated: isConnected, bufferSize: 0, lastEmitTs: 0, emitLocation };
};
