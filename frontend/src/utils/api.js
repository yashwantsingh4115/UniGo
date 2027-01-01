// Purane REST paths ko Supabase queries me badalta hai, taaki pages same rahein.
import { supabase, toEmail } from '../lib/supabase';
import { adminHandle } from './adminApi';

const run = async (q) => {
  const { data, error } = await q;
  if (error) throw Object.assign(new Error(error.message), { response: { data: { message: error.message } } });
  return data;
};
const fail = (message) => { throw Object.assign(new Error(message), { response: { data: { message } } }); };
const uid = async () => (await supabase.auth.getSession()).data.session?.user.id;

export const me = async () => {
  const p = await run(supabase.from('profiles').select('*').eq('_id', await uid()).single());
  return { ...p, id: p._id };
};

const BUS = '*, driver:profiles(_id,username,name), route:routes(_id,name,stops)';
const clean = (b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v === '' ? null : v]));
const stopsOf = (list) => list.map((s, i) => ({ name: s.name || `Stop ${i + 1}`, lat: +(s.lat ?? s.latitude), lng: +(s.lng ?? s.longitude), seq: s.seq ?? s.sequence ?? i }));
const refreshRoute = async (route) => {
  const s = await run(supabase.from('stops').select('*').eq('route', route).order('sequence'));
  await run(supabase.from('routes').update({ stops: stopsOf(s) }).eq('_id', route));
};
const activeTrip = async () => run(supabase.from('trips').select('*').eq('status', 'ONGOING').eq('driver', await uid()).maybeSingle());
const endTrip = (id) => run(supabase.from('trips').update({ status: 'COMPLETED', endedAt: new Date().toISOString() }).eq('_id', id).select().single());

async function handle(method, url, body = {}) {
  const [a, b, c] = url.split('/').filter(Boolean);
  const key = `${method} /${a}${b ? `/${b}` : ''}`;

  if (key === 'get /auth/me' || key === 'get /students/me') return me();
  if (key === 'put /auth/profile') {
    const user = await me();
    if (body.password) {
      const { error } = await supabase.auth.signInWithPassword({ email: (await supabase.auth.getUser()).data.user.email, password: body.currentPassword });
      if (error) fail('Current password is incorrect');
      await run(supabase.auth.updateUser({ password: body.password }));
    }
    return run(supabase.from('profiles').update({ name: body.name, phone: body.phone, ...(body.password && { firstLogin: false }) }).eq('_id', user._id));
  }

  if (a === 'routes') {
    const t = () => supabase.from('routes');
    if (method === 'get') return run(t().select('*').order('createdAt', { ascending: false }));
    if (method === 'delete') return run(t().delete().eq('_id', b));
    const row = { name: body.name, geojson: body.geojson, ...(body.stops && { stops: stopsOf(body.stops) }) };
    return run((method === 'post' ? t().insert(row) : t().update(row).eq('_id', b)).select().single());
  }

  if (a === 'stops') {
    const t = () => supabase.from('stops');
    if (method === 'get') return run(t().select('*').eq('route', b).order('sequence'));
    const q = method === 'post' ? t().insert(body) : method === 'put' ? t().update(body).eq('_id', b) : t().delete().eq('_id', b);
    const row = await run(q.select().single());
    await refreshRoute(row.route);
    return row;
  }

  if (a === 'buses') {
    const t = () => supabase.from('buses');
    if (method === 'get') return run(t().select(BUS));
    if (method === 'delete') return run(t().delete().eq('_id', b));
    return run((method === 'post' ? t().insert(clean(body)) : t().update(clean(body)).eq('_id', b)).select().single());
  }

  if (key === 'get /admin/drivers' || key === 'get /admin/students')
    return run(supabase.from('profiles').select('*').eq('role', b.slice(0, -1)));

  if (a === 'trips') {
    if (b === 'active') return activeTrip();
    if (b === 'start') {
      const bus = await run(supabase.from('buses').select('*').eq('_id', body.busId).single());
      if (!bus.route) fail('No route is assigned to this bus');
      return (await activeTrip()) || run(supabase.from('trips').insert({ bus: bus._id, route: bus.route, driver: await uid() }).select().single());
    }
    if (b === 'end') return endTrip(body.tripId);
    if (c === 'end') return endTrip(b);
  }

  fail(`This feature has not been moved to Supabase yet: ${method.toUpperCase()} ${url}`);
}

const route = async (method, url, body) => {
  const clean = url.split('?')[0].replace(/\s/g, '');
  const result = await adminHandle(method, clean, body);
  return result === undefined ? handle(method, clean, body) : result;
};

const call = (method) => async (url, body) => ({ data: await route(method, url, body) });
export const api = { get: call('get'), post: call('post'), put: call('put'), delete: call('delete') };
