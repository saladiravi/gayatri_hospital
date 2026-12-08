const { exec } = require('../../db/pool');

exports.insertGrievance = async (g, userId, client) =>
  (await exec(client)('INSERT INTO grievances (patient_id, grievance_type, details, raised_by) VALUES ($1,$2,$3,$4) RETURNING *',
    [g.patientId ?? null, g.grievanceType, g.details, userId])).rows[0];
exports.listGrievances = async ({ status, limit, offset }) => {
  const rows = (await exec()(
    `SELECT g.*, p.uhid, p.name AS patient, (COALESCE(g.resolved_at, now())::date - g.raised_at::date) AS days_open
       FROM grievances g LEFT JOIN patients p ON p.id = g.patient_id WHERE ($1::text IS NULL OR g.status = $1)
      ORDER BY g.id DESC LIMIT $2 OFFSET $3`, [status || null, limit, offset])).rows;
  const total = (await exec()('SELECT count(*)::int AS n FROM grievances WHERE ($1::text IS NULL OR status = $1)', [status || null])).rows[0].n;
  return { rows, total };
};
exports.lockGrievance = async (id, client) => (await exec(client)('SELECT * FROM grievances WHERE id = $1 FOR UPDATE', [id])).rows[0];
exports.resolveGrievance = async (id, note, userId, client) =>
  (await exec(client)(
    "UPDATE grievances SET status = 'RESOLVED', resolved_by = $3, resolved_at = now(), resolution_note = $2 WHERE id = $1 RETURNING *", [id, note, userId])).rows[0];

exports.insertIncident = async (i, userId, client) =>
  (await exec(client)(
    `INSERT INTO incidents (incident_type, severity, patient_id, description, immediate_action, reported_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [i.incidentType, i.severity, i.patientId ?? null, i.description, i.immediateAction ?? null, userId])).rows[0];
exports.listIncidents = async ({ status, limit, offset }) => {
  const rows = (await exec()(
    `SELECT i.*, p.uhid, p.name AS patient FROM incidents i LEFT JOIN patients p ON p.id = i.patient_id
      WHERE ($1::text IS NULL OR i.status = $1) ORDER BY i.id DESC LIMIT $2 OFFSET $3`, [status || null, limit, offset])).rows;
  const total = (await exec()('SELECT count(*)::int AS n FROM incidents WHERE ($1::text IS NULL OR status = $1)', [status || null])).rows[0].n;
  return { rows, total };
};
exports.lockIncident = async (id, client) => (await exec(client)('SELECT * FROM incidents WHERE id = $1 FOR UPDATE', [id])).rows[0];
exports.closeIncident = async (id, note, userId, client) =>
  (await exec(client)("UPDATE incidents SET status = 'CLOSED', closed_by = $3, closed_at = now(), review_note = $2 WHERE id = $1 RETURNING *", [id, note, userId])).rows[0];

exports.insertEducation = async (e, userId, client) =>
  (await exec(client)('INSERT INTO patient_education (patient_id, topic, language, given_by) VALUES ($1,$2,$3,$4) RETURNING *',
    [e.patientId, e.topic, e.language, userId])).rows[0];
exports.listEducation = async ({ patientId, limit, offset }) => {
  const rows = (await exec()(
    `SELECT e.*, p.uhid, p.name AS patient, u.full_name AS given_by_name FROM patient_education e JOIN patients p ON p.id = e.patient_id
       JOIN users u ON u.id = e.given_by WHERE ($1::bigint IS NULL OR e.patient_id = $1) ORDER BY e.id DESC LIMIT $2 OFFSET $3`, [patientId || null, limit, offset])).rows;
  const total = (await exec()('SELECT count(*)::int AS n FROM patient_education WHERE ($1::bigint IS NULL OR patient_id = $1)', [patientId || null])).rows[0].n;
  return { rows, total };
};
exports.patientExists = async (id, client) => (await exec(client)('SELECT 1 FROM patients WHERE id = $1', [id])).rowCount > 0;

// ---- indicator numbers ----
exports.indicatorFacts = async () => {
  const one = async (sql) => (await exec()(sql)).rows[0];
  return {
    vitals: await one(`SELECT count(*)::int AS total,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM vitals v WHERE v.patient_id = a.patient_id AND v.recorded_at::date = CURRENT_DATE))::int AS done
        FROM admissions a WHERE a.status = 'ADMITTED'`),
    grievances: await one(`SELECT count(*) FILTER (WHERE status = 'RESOLVED')::int AS resolved,
        count(*) FILTER (WHERE status = 'RESOLVED' AND resolved_at::date - raised_at::date <= 7)::int AS within7,
        count(*) FILTER (WHERE status = 'OPEN' AND CURRENT_DATE - raised_at::date > 7)::int AS old_open FROM grievances`),
    adr: await one(`SELECT count(*)::int AS open FROM incidents WHERE incident_type = 'Adverse drug reaction' AND status = 'OPEN'`),
    discharges: await one(`SELECT count(*)::int AS total,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM discharge_summaries s WHERE s.admission_id = a.id))::int AS with_summary
        FROM admissions a WHERE a.status = 'DISCHARGED'`),
    consent: await one(`SELECT count(*)::int AS total, count(*) FILTER (WHERE dpdp_consent AND rights_explained)::int AS ok FROM patients`),
    overrides: await one(`SELECT count(*)::int AS n FROM prescriptions pr JOIN consultations c ON c.id = pr.consultation_id
        WHERE pr.status = 'DISPENSED' AND c.allergy_override_reason IS NOT NULL AND pr.dispensed_at > now() - interval '30 days'`),
  };
};
