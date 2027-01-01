import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const latest = (n) => supabase.from('app_updates').select('*').order('id', { ascending: false }).limit(n);

export function UpdateBanner() {
  const [update, setUpdate] = useState(null);
  useEffect(() => {
    const check = async () => {
      const { data } = await latest(1);
      const u = data?.[0];
      setUpdate(u && localStorage.getItem('tm_update') !== String(u.id) ? u : null);
    };
    check();
    const t = setInterval(check, 60000);
    return () => clearInterval(t);
  }, []);
  if (!update) return null;

  const apply = async () => {
    localStorage.setItem('tm_update', String(update.id));
    const regs = (await navigator.serviceWorker?.getRegistrations()) || [];
    await Promise.all(regs.map((r) => r.unregister()));
    const keys = (await window.caches?.keys()) || [];
    await Promise.all(keys.map((k) => caches.delete(k)));
    if (update.apk) { setUpdate(null); window.location.href = `/UniGo.apk?v=${update.id}`; }
    else window.location.reload();
  };

  return (
    <div className="alert alert-warning position-fixed start-0 end-0 bottom-0 m-3 shadow" style={{ zIndex: 3000 }}>
      <strong>Update {update.version} available</strong>
      <p className="mb-2">{update.notes}</p>
      <button className="btn btn-dark w-100" onClick={apply}>Update now</button>
    </div>
  );
}

export function AdminUpdates() {
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ version: '', notes: '', apk: false });
  const [status, setStatus] = useState('');
  const load = () => latest(20).then(({ data, error }) => (error ? setStatus(error.message) : setList(data)));
  useEffect(() => { load(); }, []);

  const publish = async () => {
    if (!form.version.trim()) return setStatus('Version is required');
    const { error } = await supabase.from('app_updates').insert(form);
    if (error) return setStatus(error.message);
    setForm({ version: '', notes: '', apk: false });
    setStatus('Update published');
    load();
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-4 space-y-4">
      <section className="card p-4 space-y-3">
        <h2 className="text-lg font-semibold">Publish update</h2>
        <input className="form-control" placeholder="Version, e.g. 1.1" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} />
        <textarea className="form-control" placeholder="What is new?" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        <label><input type="checkbox" checked={form.apk} onChange={(e) => setForm({ ...form, apk: e.target.checked })} /> New APK (download required)</label>
        <button className="btn btn-primary w-100" onClick={publish}>Publish</button>
        {status && <p>{status}</p>}
      </section>
      <section className="card p-4 space-y-3">
        <h2 className="text-lg font-semibold">History</h2>
        {list.map((u) => <p key={u.id}>{u.version} · {new Date(u.createdAt).toLocaleDateString()} · {u.notes}</p>)}
      </section>
    </div>
  );
}
