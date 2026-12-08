// Quality & safety: grievances (resolve), incidents (close), patient education, indicators vs target.
const AppError = require('../../utils/appError');
const audit = require('../../utils/audit');
const { page, list } = require('../../utils/paginate');
const { withTransaction } = require('../../db/pool');
const repo = require('./quality.repo');

async function checkPatient(c, patientId) {
  if (patientId && !(await repo.patientExists(patientId, c))) throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found');
}

exports.addGrievance = (input, user) => withTransaction(async (c) => {
  await checkPatient(c, input.patientId);
  const g = await repo.insertGrievance(input, user.id, c);
  await audit(c, user, `GRIEVANCE ${input.grievanceType}`, 'grievances', g.id);
  return g;
});
exports.listGrievances = async (q) => { const p = page(q); const { rows, total } = await repo.listGrievances({ ...q, ...p }); return list(rows, total, p); };
exports.resolveGrievance = (id, { note }, user) => withTransaction(async (c) => {
  const g = await repo.lockGrievance(id, c);
  if (!g) throw new AppError(404, 'GRIEVANCE_NOT_FOUND', 'Grievance not found');
  if (g.status === 'RESOLVED') throw new AppError(409, 'ALREADY_RESOLVED', 'Grievance is already resolved');
  const row = await repo.resolveGrievance(id, note, user.id, c);
  await audit(c, user, 'RESOLVE_GRIEVANCE', 'grievances', id);
  return row;
});

// used by other modules (e.g. Panchakarma adverse event) inside THEIR transaction
exports.createIncidentInTx = async (client, input, user) => {
  const i = await repo.insertIncident(input, user.id, client);
  await audit(client, user, `INCIDENT ${input.incidentType} (${input.severity})`, 'incidents', i.id);
  return i;
};
exports.addIncident = (input, user) => withTransaction(async (c) => { await checkPatient(c, input.patientId); return exports.createIncidentInTx(c, input, user); });
exports.listIncidents = async (q) => { const p = page(q); const { rows, total } = await repo.listIncidents({ ...q, ...p }); return list(rows, total, p); };
exports.closeIncident = (id, { note }, user) => withTransaction(async (c) => {
  const i = await repo.lockIncident(id, c);
  if (!i) throw new AppError(404, 'INCIDENT_NOT_FOUND', 'Incident not found');
  if (i.status === 'CLOSED') throw new AppError(409, 'ALREADY_CLOSED', 'Incident is already closed');
  const row = await repo.closeIncident(id, note, user.id, c);
  await audit(c, user, 'CLOSE_INCIDENT', 'incidents', id);
  return row;
});

exports.addEducation = (input, user) => withTransaction(async (c) => {
  await checkPatient(c, input.patientId);
  const e = await repo.insertEducation(input, user.id, c);
  await audit(c, user, `PATIENT_EDUCATION ${input.topic} (${input.language})`, 'patient_education', e.id);
  return e;
});
exports.listEducation = async (q) => { const p = page(q); const { rows, total } = await repo.listEducation({ ...q, ...p }); return list(rows, total, p); };

exports.indicators = async () => {
  const f = await repo.indicatorFacts();
  const pct = (a, b) => (b === 0 ? null : Math.round((a / b) * 1000) / 10);
  const row = (indicator, value, target, ok) => ({ indicator, value, target, status: ok ? 'On target' : 'Needs action' });
  const vp = pct(f.vitals.done, f.vitals.total), gp = pct(f.grievances.within7, f.grievances.resolved);
  const dp = pct(f.discharges.with_summary, f.discharges.total), cp = pct(f.consent.ok, f.consent.total);
  return [
    row('Admitted patients with vitals recorded today', `${f.vitals.done} of ${f.vitals.total}`, 'All admitted patients', vp === null || vp === 100),
    row('Grievances resolved within 7 days', gp === null ? 'No resolved grievances' : `${gp}%`, '90% or more', gp === null || gp >= 90),
    row('Open grievances older than 7 days', String(f.grievances.old_open), 'None', f.grievances.old_open === 0),
    row('Adverse drug reactions not yet reviewed', String(f.adr.open), 'Review each', f.adr.open === 0),
    row('Discharges with a discharge summary', `${f.discharges.with_summary} of ${f.discharges.total}`, 'All discharges', dp === null || dp === 100),
    row('Patients with data-protection consent and rights explained', `${f.consent.ok} of ${f.consent.total}`, 'All patients', cp === null || cp === 100),
    row('Prescriptions dispensed after an allergy override (30 days)', String(f.overrides.n), 'Review each', f.overrides.n === 0),
  ];
};
