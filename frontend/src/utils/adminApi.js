// Admin dashboard, students, drivers aur assignments ke Supabase queries.
import Papa from 'papaparse';
import { supabase } from '../lib/supabase';

const run = async (q) => {
  const { data, error } = await q;
  if (error) throw Object.assign(new Error(error.message), { response: { data: { message: error.message } } });
  return data;
};
const from = (t) => supabase.from(t);
const count = async (t, col, val) => {
  let q = from(t).select('*', { count: 'exact', head: true });
  if (col) q = q.eq(col, val);
  const { count: n, error } = await q;
  if (error) throw error;
  return n;
};
const ASSIGN = '*, student:profiles(_id,username,name), bus:buses(_id,name,numberPlate,driver:profiles(_id,name,username)), stop:stops(_id,name,sequence)';
const TRIP = '*, bus:buses(_id,name,numberPlate), driver:profiles(_id,username,name), route:routes(_id,name)';
const saveUser = (id, role, data) => run(supabase.rpc('admin_save_user', { p_id: id, p_role: role, d: data }));
const saveAssignment = (student, bus, stop) =>
  run(from('assignments').upsert({ student, bus, stop: stop || null }, { onConflict: 'student' }).select(ASSIGN).single());

async function bulkUpload(file) {
  const { data: rows } = Papa.parse(await file.text(), { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim().toLowerCase().replace(/\s+/g, '') });
  const buses = await run(from('buses').select('_id,name,numberPlate'));
  const result = { created: 0, skipped: 0, errors: [] };
  for (const [i, r] of rows.entries()) {
    const rollno = (r.rollno || r.rollnumber || r.username || '').trim().toUpperCase();
    try {
      if (!rollno) throw new Error('Missing roll number');
      const id = await saveUser(null, 'student', { username: rollno, name: (r.fullname || r.name || rollno).trim(), email: (r.email || r.emailid || r.mailid || '').trim() });
      result.created++;
      const wanted = (r.busname || r.bus || '').trim().toLowerCase();
      const bus = wanted && buses.find((b) => [b.name, b.numberPlate].some((v) => v.toLowerCase() === wanted));
      if (bus) await saveAssignment(id, bus._id);
    } catch (e) {
      result.skipped++;
      result.errors.push({ row: i + 2, rollno, reason: e.message });
    }
  }
  return { ...result, message: `${result.created} created, ${result.skipped} skipped.` };
}

// Jo path yahan ka nahi, uske liye undefined return hota hai.
export async function adminHandle(method, url, body) {
  const [a, b, c] = url.split('/').filter(Boolean);
  if (a !== 'admin') return undefined;

  if (b === 'dashboard') {
    const [busCount, driverCount, studentCount, activeTrips] = await Promise.all([
      count('buses'), count('profiles', 'role', 'driver'), count('profiles', 'role', 'student'), count('trips', 'status', 'ONGOING')]);
    return { busCount, driverCount, studentCount, activeTrips };
  }
  if (b === 'events') return [];
  if (b === 'trips') return run(from('trips').select(TRIP).eq('status', 'ONGOING'));
  if (b === 'analytics') {
    const since = new Date(Date.now() - 7 * 864e5).toISOString();
    const trips = await run(from('trips').select(TRIP).eq('status', 'COMPLETED').gte('endedAt', since));
    const mins = (list) => (list.length ? Math.round(list.reduce((s, t) => s + (new Date(t.endedAt) - new Date(t.startedAt)), 0) / list.length / 60000) : 0);
    const busStats = Object.values(Object.groupBy(trips, (t) => t.bus._id))
      .map((l) => ({ name: l[0].bus.name, numberPlate: l[0].bus.numberPlate, tripCount: l.length, avgDurationMinutes: mins(l), stopsReached: 0 }));
    return { period: '7 days', totalTrips: trips.length, averageDurationMinutes: mins(trips), totalStopsReached: 0, todayEvents: 0, busStats };
  }
  if (b === 'live-buses') {
    const trips = await run(from('trips').select(TRIP).eq('status', 'ONGOING').not('lastLocation', 'is', null));
    return trips.map((t) => ({ _id: t.bus._id, tripId: t._id, name: t.bus.name, numberPlate: t.bus.numberPlate, driverName: t.driver?.name, lastPosition: t.lastLocation, studentCount: 0, startedAt: t.startedAt }));
  }

  if (b === 'assignments') {
    if (method === 'get') return run(from('assignments').select(ASSIGN));
    if (method === 'delete') return run(from('assignments').delete().eq('_id', c));
    if (method === 'put') return run(from('assignments').update({ bus: body.busId, stop: body.stopId || null }).eq('_id', c));
    const id = body.studentId || (await saveUser(null, 'student', { username: body.rollNumber, name: body.name }));
    return saveAssignment(id, body.busId, body.stopId);
  }

  if (b === 'students' || b === 'drivers') {
    const role = b.slice(0, -1);
    if (method === 'get') return undefined;
    if (c === 'bulk-upload') return bulkUpload(body.get('file'));
    if (c === 'bulk-delete') {
      for (const id of body.studentIds) await run(supabase.rpc('admin_delete_user', { p_id: id }));
      return { message: 'Deleted' };
    }
    if (method === 'delete') return (await run(supabase.rpc('admin_delete_user', { p_id: c }))) ?? { message: 'Deleted' };
    const id = await saveUser(c || null, role, body);
    if (role === 'student' && body.busId) await saveAssignment(id, body.busId, body.stopId);
    return { _id: id };
  }
  return undefined;
}

export async function exportTrips(days) {
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const trips = await run(from('trips').select(TRIP).gte('startedAt', since).order('startedAt', { ascending: false }));
  if (!trips.length) throw new Error(`No trips in the last ${days} days`);
  const csv = Papa.unparse(trips.map((t) => ({
    Bus: t.bus?.name, NumberPlate: t.bus?.numberPlate, Driver: t.driver?.name, Route: t.route?.name,
    Status: t.status, Started: t.startedAt, Ended: t.endedAt || '',
  })), { escapeFormulae: true });
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  Object.assign(document.createElement('a'), { href: url, download: 'trip-history.csv' }).click();
  URL.revokeObjectURL(url);
}
