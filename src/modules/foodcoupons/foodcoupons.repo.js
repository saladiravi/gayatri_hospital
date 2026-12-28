const { exec } = require('../../db/pool');

const TODAY = "(now() AT TIME ZONE 'Asia/Kolkata')::date";

// room number comes from rooms, through admissions.room_id
const SELECT = `
  SELECT f.id, f.admission_id, f.code, to_char(f.coupon_date, 'YYYY-MM-DD') AS coupon_date,
         p.uhid, p.name AS patient, r.room_no,
         to_char(a.admitted_at, 'YYYY-MM-DD') AS admitted_date,
         f.diet_type, f.diet_remarks,
         CASE WHEN f.breakfast_served_at IS NULL THEN 'PENDING' ELSE 'SERVED' END AS breakfast,
         CASE WHEN f.lunch_served_at IS NULL THEN 'PENDING' ELSE 'SERVED' END AS lunch,
         CASE WHEN f.dinner_served_at IS NULL THEN 'PENDING' ELSE 'SERVED' END AS dinner,
         u.full_name AS added_by, u.role AS added_by_role,
         (SELECT min(x.created_at) FROM food_coupons x WHERE x.admission_id = f.admission_id) AS added_at
    FROM food_coupons f
    JOIN admissions a ON a.id = f.admission_id
    JOIN patients p ON p.id = a.patient_id
    LEFT JOIN rooms r ON r.id = a.room_id
    LEFT JOIN users u ON u.id = f.created_by`;

// admitted patients who have no coupon yet (for the dropdown)
exports.availableAdmissions = async () =>
  (await exec()(
    `SELECT a.id AS admission_id, p.uhid, p.name AS patient, r.room_no
       FROM admissions a JOIN patients p ON p.id = a.patient_id LEFT JOIN rooms r ON r.id = a.room_id
      WHERE a.discharged_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM food_coupons f WHERE f.admission_id = a.id)
      ORDER BY p.name`)).rows;

// locks the admission so two users cannot add a coupon at the same moment
exports.lockAdmission = async (id, client) =>
  (await exec(client)('SELECT id FROM admissions WHERE id = $1 AND discharged_at IS NULL FOR UPDATE', [id])).rows[0];

exports.hasCoupon = async (admissionId, client) =>
  (await exec(client)('SELECT 1 FROM food_coupons WHERE admission_id = $1', [admissionId])).rowCount > 0;

exports.insert = async (d, userId, client) => {
  // one insert at a time, so two users don't get the same code
  await exec(client)("SELECT pg_advisory_xact_lock(hashtext('food_coupon_code'))");

  return (await exec(client)(
    `INSERT INTO food_coupons (admission_id, code, diet_type, diet_remarks, created_by)
     SELECT $1, 'FC-' || lpad(n::text, GREATEST(length(n::text), 2), '0'), $2, $3, $4
       FROM (SELECT COALESCE(MAX(NULLIF(regexp_replace(code, '\\D', '', 'g'), '')::bigint), 0) + 1 AS n
               FROM food_coupons) next
     RETURNING id`,
    [d.admissionId, d.dietType, d.dietRemarks ?? null, userId])).rows[0];
};

// creates the missing days up to today, all meals pending, with the latest diet plan
exports.fillDays = () =>
  exec()(
    `INSERT INTO food_coupons (admission_id, coupon_date, code, diet_type, diet_remarks, created_by)
     SELECT l.admission_id, g.day::date, l.code, l.diet_type, l.diet_remarks, l.created_by
       FROM (SELECT DISTINCT ON (admission_id) * FROM food_coupons ORDER BY admission_id, coupon_date DESC) l
       JOIN admissions a ON a.id = l.admission_id AND a.discharged_at IS NULL
      CROSS JOIN LATERAL generate_series((l.coupon_date + 1)::timestamp, ${TODAY}::timestamp, interval '1 day') AS g(day)
     ON CONFLICT (admission_id, coupon_date) DO NOTHING`);

exports.list = async ({ search, dietType, mealStatus, limit, offset }) => {
  const filtered = `${SELECT}
      WHERE f.coupon_date = ${TODAY} AND a.discharged_at IS NULL
        AND ($1::text IS NULL OR p.name ILIKE '%' || $1 || '%' OR f.code ILIKE '%' || $1 || '%' OR r.room_no::text ILIKE '%' || $1 || '%')
        AND ($2::text IS NULL OR f.diet_type = $2)
        AND ($3::text IS NULL
             OR ($3 = 'PENDING' AND num_nulls(f.breakfast_served_at, f.lunch_served_at, f.dinner_served_at) > 0)
             OR ($3 = 'SERVED' AND num_nulls(f.breakfast_served_at, f.lunch_served_at, f.dinner_served_at) = 0))`;
  const args = [search || null, dietType || null, mealStatus || null];

  const rows = (await exec()(`${filtered} ORDER BY length(f.code), f.code LIMIT $4 OFFSET $5`, [...args, limit, offset])).rows;
  const total = (await exec()(`SELECT count(*)::int AS n FROM (${filtered}) x`, args)).rows[0].n;
  return { rows, total };
};
exports.findById = async (id, client) => (await exec(client)(`${SELECT} WHERE f.id = $1`, [id])).rows[0];

// true only for today's coupon of a patient who is still admitted
exports.isEditable = async (id, client) =>
  (await exec(client)(
    `SELECT 1 FROM food_coupons f JOIN admissions a ON a.id = f.admission_id
      WHERE f.id = $1 AND f.coupon_date = ${TODAY} AND a.discharged_at IS NULL FOR UPDATE OF f`, [id])).rowCount > 0;

exports.history = async (admissionId) =>
  (await exec()(`${SELECT} WHERE f.admission_id = $1 AND f.coupon_date < ${TODAY} ORDER BY f.coupon_date DESC`, [admissionId])).rows;

// column names come from this fixed list only
const MEALS = { breakfast: 'breakfast_served_at', lunch: 'lunch_served_at', dinner: 'dinner_served_at' };

exports.serve = async (id, meal, client) =>
  (await exec(client)(`UPDATE food_coupons SET ${MEALS[meal]} = now() WHERE id = $1 AND ${MEALS[meal]} IS NULL`, [id])).rowCount > 0;

exports.updateDiet = (id, d, client) =>
  exec(client)(
    `UPDATE food_coupons SET diet_type = COALESCE($2, diet_type),
            diet_remarks = CASE WHEN $3::boolean THEN $4 ELSE diet_remarks END
      WHERE id = $1`,
    [id, d.dietType ?? null, d.dietRemarks !== undefined, d.dietRemarks ?? null]);