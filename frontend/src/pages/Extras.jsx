import { useEffect, useRef, useState } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import { supabase } from '../lib/supabase';

const run = async (q) => { const { data, error } = await q; if (error) throw error; return data; };
const act = async (q, ok) => { try { await run(q); toast.success(ok); return true; } catch (e) { toast.error(e.message); return false; } };

function usePoll(load) {
  const [state, set] = useState({ loading: true });
  const refresh = () => load().then((data) => set({ data })).catch((e) => set({ error: e.message }));
  useEffect(() => { refresh(); const t = setInterval(refresh, 10000); return () => clearInterval(t); }, []);
  return { ...state, refresh };
}

const Box = ({ title, children }) => <section className="card p-4 space-y-3"><h2 className="text-lg font-semibold">{title}</h2>{children}</section>;
const Wrap = ({ children }) => <div className="max-w-xl mx-auto px-4 py-4 space-y-4"><Toaster />{children}</div>;

// Stops between the bus (nearest stop) and the student's stop
const stopsAway = (v) => {
  const p = v?.trip?.lastLocation;
  if (!p || v.mySeq == null || !v.stops?.length) return null;
  const dist = (s) => Math.hypot(s.lat - p.lat, (s.lng - p.lng) * Math.cos((p.lat * Math.PI) / 180));
  const list = [...v.stops].sort((a, b) => a.seq - b.seq);
  const near = list.reduce((best, s, i) => (dist(s) < dist(list[best]) ? i : best), 0);
  return list.findIndex((s) => s.seq === v.mySeq) - near;
};

export function StudentPanel() {
  const { data: v, error, loading, refresh } = usePoll(() => run(supabase.rpc('student_view')));
  const [form, setForm] = useState({ rating: 5, driverRating: 5, comment: '' });
  const alerted = useRef(null);
  const away = stopsAway(v);

  useEffect(() => {
    if (away == null || away < 0 || away > 2 || v.absent || alerted.current === v.trip._id) return;
    alerted.current = v.trip._id;
    const msg = away ? `Your bus is ${away} stop(s) away` : 'Your bus is near your stop';
    toast(msg, { duration: 15000 });
    try { if (Notification.permission === 'granted') new Notification(msg); } catch { /* toast is enough */ }
  }, [away, v]);

  if (loading) return <Wrap>Loading...</Wrap>;
  if (error) return <Wrap>{error}</Wrap>;
  if (!v) return <Wrap>No bus is assigned to you yet.</Wrap>;

  const toggle = async () => {
    const id = (await supabase.auth.getUser()).data.user.id;
    const t = supabase.from('absences');
    await act(v.absent ? t.delete().eq('student', id) : t.insert({}), 'Saved');
    refresh();
  };
  const send = async () => {
    if (await act(supabase.from('feedback').insert({ ...form, bus: v.busId }), 'Thanks for your feedback')) setForm({ ...form, comment: '' });
  };

  return (
    <Wrap>
      <Box title={v.bus}>
        <p>{!v.trip ? 'Trip has not started' : away == null ? 'Trip is running' : away < 0 ? 'Bus has passed your stop' : `${away} stop(s) away`}</p>
        <p>Seats available: {v.seats}</p>
        <button className="btn btn-warning w-100" onClick={toggle}>{v.absent ? 'I am coming today' : 'Not coming today'}</button>
        <button className="btn btn-outline-secondary w-100" onClick={() => window.Notification?.requestPermission()}>Enable stop alerts</button>
      </Box>
      <Box title="Report a problem">
        <button className="btn btn-danger w-100" onClick={() => act(supabase.from('reports').insert({ bus: v.busId, kind: 'Breakdown' }), 'Report sent')}>Breakdown</button>
        <button className="btn btn-warning w-100" onClick={() => act(supabase.from('reports').insert({ bus: v.busId, kind: 'Traffic' }), 'Report sent')}>Traffic delay</button>
      </Box>
      <Box title="Feedback">
        {[['rating', 'Bus'], ['driverRating', 'Driver']].map(([key, label]) => (
          <label key={key} className="d-block">{label} rating
            <select className="form-select" value={form[key]} onChange={(e) => setForm({ ...form, [key]: +e.target.value })}>
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
            </select>
          </label>
        ))}
        <textarea className="form-control" maxLength={500} placeholder="Comment (optional)" value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} />
        <button className="btn btn-primary w-100" onClick={send}>Send</button>
      </Box>
    </Wrap>
  );
}

export function DriverPanel() {
  const { data, error } = usePoll(() => run(supabase.rpc('driver_skips')));
  const report = async (kind) => {
    const id = (await supabase.auth.getUser()).data.user.id;
    const { data: bus } = await supabase.from('buses').select('_id').eq('driver', id).limit(1).maybeSingle();
    if (!bus) return toast.error('No bus is assigned to you');
    act(supabase.from('reports').insert({ bus: bus._id, kind }), `${kind} reported`);
  };
  return (
    <Wrap>
      <Box title="Report a problem">
        <button className="btn btn-danger w-100" onClick={() => report('Breakdown')}>Breakdown</button>
        <button className="btn btn-warning w-100" onClick={() => report('Traffic')}>Traffic delay</button>
      </Box>
      <Box title="Not coming today">
        {error || (data?.length ? data.map((s, i) => <p key={i}>{s.name} · {s.stop || 'No stop'}</p>) : <p>No one so far</p>)}
      </Box>
    </Wrap>
  );
}

function AdminList({ title, empty, query, row }) {
  const { data, error, loading } = usePoll(() => run(query()));
  return (
    <Wrap>
      <Box title={title}>
        {loading ? <p>Loading...</p> : error ? <p>{error}</p> : data?.length ? data.map((x) => <p key={x.id}>{row(x)}</p>) : <p>{empty}</p>}
      </Box>
    </Wrap>
  );
}

export const AdminReports = () => (
  <AdminList title="Bus reports" empty="No reports"
    query={() => supabase.from('reports').select('*, bus:buses(name)').order('id', { ascending: false }).limit(50)}
    row={(r) => `${r.bus?.name}: ${r.kind} · ${new Date(r.createdAt).toLocaleString()}`} />
);

export const AdminFeedback = () => (
  <AdminList title="Feedback" empty="No feedback yet"
    query={() => supabase.from('feedback').select('*, bus:buses(name, driver:profiles(name)), student:profiles(name)').order('id', { ascending: false }).limit(50)}
    row={(f) => `${f.student?.name}: ${f.bus?.name} ${f.rating}★, driver ${f.bus?.driver?.name || '-'} ${f.driverRating}★ ${f.comment || ''}`} />
);
