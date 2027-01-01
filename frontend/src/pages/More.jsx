import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const run = async (q) => { const { data, error } = await q; if (error) throw error; return data; };
const Box = ({ title, children }) => <section className="card p-4 space-y-3"><h2 className="text-lg font-semibold">{title}</h2>{children}</section>;
const Wrap = ({ children }) => <div className="max-w-xl mx-auto px-4 py-4 space-y-4">{children}</div>;
const Call = ({ label, phone }) => <p>{label}: {phone ? <a href={`tel:${phone}`}>{phone}</a> : 'No number'}</p>;

function useData(load) {
  const [state, set] = useState({ loading: true });
  const refresh = () => load().then((data) => set({ data })).catch((e) => set({ error: e.message }));
  useEffect(() => { refresh(); }, []);
  return { ...state, refresh };
}

export function Occupancy() {
  const { data, error, loading } = useData(() => Promise.all([
    run(supabase.from('buses').select('_id,name,capacity')), run(supabase.from('assignments').select('bus')),
  ]));
  if (loading) return <Wrap>Loading...</Wrap>;
  if (error) return <Wrap>{error}</Wrap>;
  const [buses, assigned] = data;
  return (
    <Wrap>
      <Box title="Bus occupancy">
        {!buses.length && <p>No buses yet</p>}
        {buses.map((b) => {
          const n = assigned.filter((a) => a.bus === b._id).length;
          const pct = b.capacity ? Math.round((n / b.capacity) * 100) : 0;
          const color = pct >= 90 ? 'bg-danger' : pct >= 60 ? 'bg-warning' : 'bg-success';
          return (
            <div key={b._id}>
              <p>{b.name}: {n} / {b.capacity} ({pct}%)</p>
              <div className="progress"><div className={`progress-bar ${color}`} style={{ width: `${Math.min(pct, 100)}%` }} /></div>
            </div>
          );
        })}
      </Box>
    </Wrap>
  );
}

export function AdminContacts() {
  const { data, error, loading, refresh } = useData(() => Promise.all([
    run(supabase.from('contacts').select('*, who:profiles(name)').order('id')),
    run(supabase.from('profiles').select('_id,name,phone,role').in('role', ['driver', 'student']).order('name')),
  ]));
  const [form, setForm] = useState({ label: '', phone: '', student: '' });
  const [problem, setProblem] = useState('');
  if (loading) return <Wrap>Loading...</Wrap>;
  if (error) return <Wrap>{error}</Wrap>;
  const [contacts, people] = data;
  const change = async (q) => {
    try { await run(q); setProblem(''); refresh(); return true; } catch (e) { setProblem(e.message); return false; }
  };
  const add = async () => {
    if (!form.label.trim() || !form.phone.trim()) return setProblem('Name and phone are required');
    if (await change(supabase.from('contacts').insert({ ...form, student: form.student || null }))) setForm({ label: '', phone: '', student: '' });
  };
  const input = (key, placeholder) => <input className="form-control" placeholder={placeholder} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />;
  return (
    <Wrap>
      <Box title="Add contact">
        {input('label', 'Name, e.g. Transport office')}
        {input('phone', 'Phone number')}
        <select className="form-select" value={form.student} onChange={(e) => setForm({ ...form, student: e.target.value })}>
          <option value="">Visible to all students</option>
          {people.filter((p) => p.role === 'student').map((p) => <option key={p._id} value={p._id}>Parent of {p.name}</option>)}
        </select>
        <button className="btn btn-primary w-100" onClick={add}>Add</button>
        {problem && <p className="text-danger">{problem}</p>}
      </Box>
      <Box title="Office and parents">
        {contacts.map((c) => (
          <div key={c.id} className="d-flex justify-content-between">
            <Call label={c.who ? `${c.label} (parent of ${c.who.name})` : c.label} phone={c.phone} />
            <button className="btn btn-sm btn-outline-danger" onClick={() => change(supabase.from('contacts').delete().eq('id', c.id))}>Delete</button>
          </div>
        ))}
      </Box>
      <Box title="Drivers">
        {people.filter((p) => p.role === 'driver').map((p) => <Call key={p._id} label={p.name} phone={p.phone} />)}
      </Box>
    </Wrap>
  );
}

export function StudentContacts() {
  const { data, error } = useData(() => Promise.all([run(supabase.rpc('my_driver')), run(supabase.from('contacts').select('*').order('id'))]));
  const [drivers = [], contacts = []] = data || [];
  return (
    <Wrap>
      <Box title="Emergency contacts">
        {error && <p>{error}</p>}
        {drivers.map((d, i) => <Call key={i} label={`Driver ${d.name}`} phone={d.phone} />)}
        {contacts.map((c) => <Call key={c.id} label={c.label} phone={c.phone} />)}
        <Call label="Emergency" phone="112" />
      </Box>
    </Wrap>
  );
}
