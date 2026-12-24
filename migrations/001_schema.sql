-- Sri Gayatri HMS : PostgreSQL schema (generated from the design document)
-- Requires PostgreSQL 13 or later

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- A. Security and audit
CREATE TABLE users (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username VARCHAR(20) NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9._-]{1,20}$'),
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('ADMIN', 'DOCTOR', 'NURSE', 'PHARMACY', 'RECEPTION', 'AUDIT')),
  password_hash TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_login_at TIMESTAMPTZ,
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE refresh_tokens (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  user_agent TEXT,
  ip_address INET,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_refresh_user ON refresh_tokens(user_id);

CREATE TABLE audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_id BIGINT REFERENCES users(id),
  username TEXT,
  role TEXT,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id TEXT,
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL
);
CREATE INDEX idx_audit_time ON audit_logs(logged_at DESC);
CREATE INDEX idx_audit_user ON audit_logs(user_id);
CREATE OR REPLACE FUNCTION fn_block_audit_change() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'audit_logs is insert-only'; END; $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_audit_immutable BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION fn_block_audit_change();

CREATE TABLE daily_counters (
  counter_date DATE NOT NULL,
  counter_name TEXT NOT NULL,
  value INT NOT NULL DEFAULT 0,
  PRIMARY KEY (counter_date, counter_name)
);

-- B. Patients, visits and appointments
CREATE SEQUENCE uhid_seq START 3001;
CREATE TABLE patients (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  uhid TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  age SMALLINT CHECK (age BETWEEN 0 AND 130),
  gender TEXT CHECK (gender IN ('Male','Female','Other')),
  phone VARCHAR(10) CHECK (phone ~ '^[0-9]{10}$'),
  address TEXT,
  emergency_contact TEXT,
  allergies TEXT NOT NULL DEFAULT 'None known',
  id_proof TEXT,
  abha_number TEXT,
  general_consent BOOLEAN NOT NULL DEFAULT false,
  dpdp_consent BOOLEAN NOT NULL DEFAULT false,
  rights_explained BOOLEAN NOT NULL DEFAULT false,
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_patients_name ON patients(lower(name));
CREATE INDEX idx_patients_phone ON patients(phone);
CREATE UNIQUE INDEX uq_patient_name_phone ON patients(lower(name), phone) WHERE phone IS NOT NULL;

CREATE TABLE visits (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patient_id BIGINT NOT NULL REFERENCES patients(id),
  visit_date DATE NOT NULL DEFAULT CURRENT_DATE,
  visit_type TEXT NOT NULL CHECK (visit_type IN ('OPD','IPD')),
  complaint TEXT,
  doctor_id BIGINT REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'WAITING' CHECK (status IN ('WAITING', 'CONSULTING', 'DONE', 'ADMITTED', 'CONVERTED_TO_IPD', 'DISCHARGED')),
  token_no INT,
  fee_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (fee_amount >= 0),
  converted_from_visit_id BIGINT REFERENCES visits(id),
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_visits_patient ON visits(patient_id, visit_date DESC);
CREATE INDEX idx_visits_day_status ON visits(visit_date, status);
CREATE UNIQUE INDEX uq_visit_token ON visits(visit_date, token_no) WHERE visit_type = 'OPD';
CREATE INDEX idx_visits_doctor_id ON visits(doctor_id);
CREATE INDEX idx_visits_converted_from_visit_id ON visits(converted_from_visit_id);

CREATE TABLE appointments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patient_id BIGINT NOT NULL REFERENCES patients(id),
  doctor_id BIGINT NOT NULL REFERENCES users(id),
  problem TEXT,
  appt_date DATE NOT NULL,
  appt_time TIME NOT NULL,
  duration_min SMALLINT NOT NULL DEFAULT 45,
  status TEXT NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN ('CONFIRMED', 'COMPLETED', 'CANCELLED')),
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_appt_day ON appointments(appt_date, doctor_id);
CREATE INDEX idx_appointments_patient_id ON appointments(patient_id);
CREATE INDEX idx_appointments_doctor_id ON appointments(doctor_id);

CREATE TABLE appointment_reminders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  appointment_id BIGINT NOT NULL REFERENCES appointments(id),
  channel TEXT NOT NULL DEFAULT 'SMS' CHECK (channel IN ('SMS','WHATSAPP')),
  send_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'SENT', 'FAILED')),
  sent_at TIMESTAMPTZ
);
CREATE INDEX idx_appointment_reminders_appointment_id ON appointment_reminders(appointment_id);

-- C. IPD: rooms, admissions, food
CREATE TABLE rooms (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  room_no INT NOT NULL UNIQUE,
  room_type TEXT NOT NULL CHECK (room_type IN ('General Ward','Semi Private Room','Private Room','ICU')),
  daily_charge NUMERIC(12,2) NOT NULL CHECK (daily_charge >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true
);
  
CREATE TABLE admissions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patient_id BIGINT NOT NULL REFERENCES patients(id),
  visit_id BIGINT NOT NULL REFERENCES visits(id),
  room_id BIGINT NOT NULL REFERENCES rooms(id),
  doctor_id BIGINT REFERENCES users(id),
  reason TEXT,
  general_consent BOOLEAN NOT NULL DEFAULT false,
  admitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  discharged_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'ADMITTED' CHECK (status IN ('ADMITTED', 'DISCHARGED')),
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_room_one_patient ON admissions(room_id) WHERE status = 'ADMITTED';
CREATE UNIQUE INDEX uq_patient_one_admission ON admissions(patient_id) WHERE status = 'ADMITTED';
CREATE INDEX idx_admissions_visit_id ON admissions(visit_id);
CREATE INDEX idx_admissions_doctor_id ON admissions(doctor_id);

CREATE TABLE food_coupons (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admission_id BIGINT NOT NULL REFERENCES admissions(id),
  coupon_date DATE NOT NULL DEFAULT CURRENT_DATE,
  code TEXT NOT NULL UNIQUE,
  diet_type TEXT NOT NULL DEFAULT 'Pathya (regular)' CHECK (diet_type IN ('Pathya (regular)','Diabetic','Light / liquid','Fasting / Upavasa')),
  diet_remarks TEXT,
  breakfast_served_at TIMESTAMPTZ,
  lunch_served_at TIMESTAMPTZ,
  dinner_served_at TIMESTAMPTZ,
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (admission_id, coupon_date)
);

-- D. Nursing and consultation
CREATE TABLE vitals (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patient_id BIGINT NOT NULL REFERENCES patients(id),
  visit_id BIGINT REFERENCES visits(id),
  admission_id BIGINT REFERENCES admissions(id),
  bp_systolic SMALLINT CHECK (bp_systolic BETWEEN 40 AND 300),
  bp_diastolic SMALLINT CHECK (bp_diastolic BETWEEN 20 AND 200),
  pulse SMALLINT CHECK (pulse BETWEEN 20 AND 250),
  temperature_f NUMERIC(4,1),
  spo2 SMALLINT CHECK (spo2 BETWEEN 0 AND 100),
  resp_rate SMALLINT,
  weight_kg NUMERIC(5,1),
  pain_score SMALLINT CHECK (pain_score BETWEEN 0 AND 10),
  note TEXT,
  recorded_by BIGINT NOT NULL REFERENCES users(id),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_vitals_patient ON vitals(patient_id, recorded_at DESC);
CREATE INDEX idx_vitals_visit_id ON vitals(visit_id);
CREATE INDEX idx_vitals_admission_id ON vitals(admission_id);

CREATE TABLE nursing_notes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admission_id BIGINT NOT NULL REFERENCES admissions(id),
  shift TEXT NOT NULL CHECK (shift IN ('Morning','Evening','Night')),
  note_text TEXT NOT NULL,
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_nursing_notes_admission_id ON nursing_notes(admission_id);

CREATE TABLE care_plans (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admission_id BIGINT NOT NULL REFERENCES admissions(id),
  goal TEXT NOT NULL,
  plan TEXT NOT NULL,
  review_date DATE,
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_care_plans_admission_id ON care_plans(admission_id);

CREATE TABLE consultations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  visit_id BIGINT NOT NULL UNIQUE REFERENCES visits(id),
  patient_id BIGINT NOT NULL REFERENCES patients(id),
  doctor_id BIGINT NOT NULL REFERENCES users(id),
  diagnosis TEXT,
  allergy_override_reason TEXT,
  follow_up_date DATE,
  notes TEXT,
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_consultations_patient_id ON consultations(patient_id);
CREATE INDEX idx_consultations_doctor_id ON consultations(doctor_id);

CREATE TABLE prescriptions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  consultation_id BIGINT NOT NULL UNIQUE REFERENCES consultations(id),
  patient_id BIGINT NOT NULL REFERENCES patients(id),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DISPENSED')),
  dispensed_by BIGINT REFERENCES users(id),
  dispensed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_prescriptions_patient_id ON prescriptions(patient_id);

-- E. Pharmacy
CREATE TABLE medicines (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  medicine_type TEXT NOT NULL CHECK (medicine_type IN ('Churna','Vati','Gulika','Kashayam','Taila','Arishta','Asava','Ghrita','Lehya','Bhasma','Capsule','Tablet','Syrup','Ointment','Other')),
  price NUMERIC(12,2) NOT NULL CHECK (price >= 0),
  reorder_level INT NOT NULL DEFAULT 0,
  usage_instruction TEXT,
  reorder_placed BOOLEAN NOT NULL DEFAULT false,
  reorder_placed_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_medicine_name ON medicines(lower(name));

CREATE TABLE medicine_batches (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  medicine_id BIGINT NOT NULL REFERENCES medicines(id),
  batch_no TEXT,
  received_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  quantity_received INT NOT NULL CHECK (quantity_received > 0),
  quantity_available INT NOT NULL CHECK (quantity_available >= 0),
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (expiry_date > received_date)
);
CREATE INDEX idx_batch_med_expiry ON medicine_batches(medicine_id, expiry_date);

CREATE TABLE prescription_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  prescription_id BIGINT NOT NULL REFERENCES prescriptions(id),
  medicine_id BIGINT NOT NULL REFERENCES medicines(id),
  dose TEXT,
  pattern TEXT,
  days SMALLINT CHECK (days > 0),
  quantity INT NOT NULL CHECK (quantity > 0),
  note TEXT
);
CREATE INDEX idx_prescription_items_prescription_id ON prescription_items(prescription_id);
CREATE INDEX idx_prescription_items_medicine_id ON prescription_items(medicine_id);

CREATE TABLE stock_movements (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  medicine_id BIGINT NOT NULL REFERENCES medicines(id),
  batch_id BIGINT REFERENCES medicine_batches(id),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('OPENING','RECEIVE','DISPENSE','ADJUST')),
  quantity INT NOT NULL,
  prescription_id BIGINT REFERENCES prescriptions(id),
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_stockmove_med ON stock_movements(medicine_id, created_at DESC);
CREATE INDEX idx_stock_movements_batch_id ON stock_movements(batch_id);
CREATE INDEX idx_stock_movements_prescription_id ON stock_movements(prescription_id);

-- F. Panchakarma
CREATE TABLE therapy_master (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('Purvakarma – Snehana','Purvakarma – Swedana','Pradhana karma (Shodhana)','Keraliya therapy','Local basti','Netra / Karna kriya','Other')),
  duration_min SMALLINT NOT NULL,
  charge NUMERIC(12,2) NOT NULL CHECK (charge >= 0),
  sessions_per_course SMALLINT NOT NULL DEFAULT 1,
  materials TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE therapists (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE therapy_rooms (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE therapy_sessions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patient_id BIGINT NOT NULL REFERENCES patients(id),
  visit_id BIGINT REFERENCES visits(id),
  admission_id BIGINT REFERENCES admissions(id),
  therapy_id BIGINT NOT NULL REFERENCES therapy_master(id),
  ordered_by BIGINT NOT NULL REFERENCES users(id),
  therapist_id BIGINT REFERENCES therapists(id),
  therapy_room_id BIGINT REFERENCES therapy_rooms(id),
  slot_start TIMESTAMPTZ,
  slot_end TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'AWAITING_SCHEDULE' CHECK (status IN ('AWAITING_SCHEDULE', 'SCHEDULED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
  charge_amount NUMERIC(12,2) NOT NULL,
  vip_extra_charge NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (vip_extra_charge >= 0),
  vitals_id BIGINT REFERENCES vitals(id),
  consent_verified BOOLEAN,
  checked_in_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  adverse_event TEXT CHECK (adverse_event IN ('NONE','MILD','MODERATE','SEVERE')),
  notes TEXT,
  cancel_reason TEXT,
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (slot_end IS NULL OR slot_end > slot_start),
  EXCLUDE USING gist (therapist_id WITH =, tstzrange(slot_start, slot_end) WITH &&) WHERE (therapist_id IS NOT NULL AND slot_start IS NOT NULL AND status NOT IN ('CANCELLED','AWAITING_SCHEDULE')),
  EXCLUDE USING gist (therapy_room_id WITH =, tstzrange(slot_start, slot_end) WITH &&) WHERE (therapy_room_id IS NOT NULL AND slot_start IS NOT NULL AND status NOT IN ('CANCELLED','AWAITING_SCHEDULE'))
);
CREATE INDEX idx_therapy_day ON therapy_sessions(slot_start);
CREATE INDEX idx_therapy_patient ON therapy_sessions(patient_id);
CREATE INDEX idx_therapy_sessions_visit_id ON therapy_sessions(visit_id);
CREATE INDEX idx_therapy_sessions_admission_id ON therapy_sessions(admission_id);
CREATE INDEX idx_therapy_sessions_therapy_id ON therapy_sessions(therapy_id);
CREATE INDEX idx_therapy_sessions_therapist_id ON therapy_sessions(therapist_id);
CREATE INDEX idx_therapy_sessions_therapy_room_id ON therapy_sessions(therapy_room_id);
CREATE INDEX idx_therapy_sessions_vitals_id ON therapy_sessions(vitals_id);

-- G. Laboratory and documents
CREATE TABLE documents (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patient_id BIGINT NOT NULL REFERENCES patients(id),
  doc_type TEXT NOT NULL CHECK (doc_type IN ('Consent','Medical','Video','Other','Lab report')),
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT,
  size_bytes BIGINT,
  uploaded_by BIGINT NOT NULL REFERENCES users(id),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_void BOOLEAN NOT NULL DEFAULT false,
  void_reason TEXT,
  voided_by BIGINT REFERENCES users(id),
  voided_at TIMESTAMPTZ
);
CREATE INDEX idx_docs_patient ON documents(patient_id);

CREATE TABLE lab_test_master (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('Haematology','Biochemistry','Hormones','Clinical pathology','Serology','Microbiology','Radiology','Cardiology','Other')),
  sample_type TEXT NOT NULL CHECK (sample_type IN ('Blood (EDTA)','Blood (serum)','Blood (fluoride)','Urine','Stool','Swab','Not applicable')),
  price NUMERIC(12,2) NOT NULL CHECK (price >= 0),
  turnaround TEXT NOT NULL CHECK (turnaround IN ('2 hours','Same day','24 hours','48 hours','3–5 days')),
  fasting_required BOOLEAN NOT NULL DEFAULT false,
  normal_range TEXT,
  result_unit TEXT,
  instructions TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE lab_orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patient_id BIGINT NOT NULL REFERENCES patients(id),
  visit_id BIGINT REFERENCES visits(id),
  admission_id BIGINT REFERENCES admissions(id),
  test_id BIGINT NOT NULL REFERENCES lab_test_master(id),
  ordered_by BIGINT NOT NULL REFERENCES users(id),
  order_date DATE NOT NULL DEFAULT CURRENT_DATE,
  priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('NORMAL','URGENT')),
  status TEXT NOT NULL DEFAULT 'ORDERED' CHECK (status IN ('ORDERED', 'SAMPLE_COLLECTED', 'REPORTED')),
  price_amount NUMERIC(12,2) NOT NULL,
  sample_no TEXT UNIQUE,
  sample_collected_by BIGINT REFERENCES users(id),
  sample_collected_at TIMESTAMPTZ,
  report_document_id BIGINT REFERENCES documents(id),
  reported_by BIGINT REFERENCES users(id),
  reported_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_lab_day_status ON lab_orders(order_date, status);
CREATE INDEX idx_lab_orders_patient_id ON lab_orders(patient_id);
CREATE INDEX idx_lab_orders_visit_id ON lab_orders(visit_id);
CREATE INDEX idx_lab_orders_admission_id ON lab_orders(admission_id);
CREATE INDEX idx_lab_orders_test_id ON lab_orders(test_id);
CREATE INDEX idx_lab_orders_report_document_id ON lab_orders(report_document_id);

-- H. Inpatient reports, insurance and billing
CREATE TABLE doctor_reports (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patient_id BIGINT NOT NULL REFERENCES patients(id),
  therapy_session_id BIGINT REFERENCES therapy_sessions(id),
  report_type TEXT NOT NULL CHECK (report_type IN ('SESSION','TREATMENT')),
  notes TEXT NOT NULL,
  doctor_id BIGINT NOT NULL REFERENCES users(id),
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_doctor_reports_patient_id ON doctor_reports(patient_id);
CREATE INDEX idx_doctor_reports_therapy_session_id ON doctor_reports(therapy_session_id);
CREATE INDEX idx_doctor_reports_doctor_id ON doctor_reports(doctor_id);

CREATE TABLE discharge_summaries (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admission_id BIGINT NOT NULL UNIQUE REFERENCES admissions(id),
  diagnosis TEXT NOT NULL,
  hospital_course TEXT,
  condition_at_discharge TEXT NOT NULL DEFAULT 'Improved',
  follow_up TEXT,
  discharge_medicines TEXT,
  advice TEXT,
  written_by BIGINT NOT NULL REFERENCES users(id),
  written_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE insurers (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE insurance_claims (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patient_id BIGINT NOT NULL REFERENCES patients(id),
  admission_id BIGINT REFERENCES admissions(id),
  insurer_id BIGINT NOT NULL REFERENCES insurers(id),
  policy_no TEXT NOT NULL,
  claim_amount NUMERIC(12,2) NOT NULL CHECK (claim_amount >= 0),
  preauth_amount NUMERIC(12,2),
  approved_amount NUMERIC(12,2),
  received_amount NUMERIC(12,2),
  status TEXT NOT NULL DEFAULT 'PREAUTH_APPROVED' CHECK (status IN ('PREAUTH_APPROVED', 'CLAIM_SUBMITTED', 'CLAIM_APPROVED', 'SETTLED', 'REJECTED')),
  preauth_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  settled_at TIMESTAMPTZ,
  reject_reason TEXT,
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_claim_status ON insurance_claims(status);
CREATE INDEX idx_insurance_claims_patient_id ON insurance_claims(patient_id);
CREATE INDEX idx_insurance_claims_admission_id ON insurance_claims(admission_id);
CREATE INDEX idx_insurance_claims_insurer_id ON insurance_claims(insurer_id);

CREATE TABLE bills (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admission_id BIGINT NOT NULL UNIQUE REFERENCES admissions(id),
  insurance_adjustment NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (insurance_adjustment >= 0),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'FINAL')),
  subtotal NUMERIC(12,2),
  discount_total NUMERIC(12,2),
  payable NUMERIC(12,2),
  finalised_at TIMESTAMPTZ,
  finalised_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE bill_lines (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bill_id BIGINT NOT NULL REFERENCES bills(id),
  line_type TEXT NOT NULL CHECK (line_type IN ('ROOM','MEDICINE','THERAPY','LAB','FOOD','VIP','MANUAL')),
  description TEXT NOT NULL,
  quantity NUMERIC(8,2) NOT NULL DEFAULT 1,
  unit_amount NUMERIC(12,2) NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  source_table TEXT,
  source_id BIGINT,
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_bill_lines_bill_id ON bill_lines(bill_id);

CREATE TABLE discounts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patient_id BIGINT NOT NULL REFERENCES patients(id),
  target_type TEXT NOT NULL CHECK (target_type IN ('OPD_FEE','THERAPY','IPD_BILL')),
  visit_id BIGINT NOT NULL,
  label TEXT,
  base_amount NUMERIC(12,2) NOT NULL CHECK (base_amount > 0),
  percent NUMERIC(5,2) CHECK (percent BETWEEN 0 AND 100),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  allowed_by_doctor_id BIGINT NOT NULL REFERENCES users(id),
  request_note TEXT,
  requested_by BIGINT NOT NULL REFERENCES users(id),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  decided_by BIGINT REFERENCES users(id),
  decided_at TIMESTAMPTZ,
  decision_note TEXT,
  CHECK (amount <= base_amount)
);
CREATE INDEX idx_discount_status ON discounts(status);
CREATE INDEX idx_discount_target ON discounts(target_type, visit_id);
CREATE INDEX idx_discounts_patient_id ON discounts(patient_id);
CREATE INDEX idx_discounts_allowed_by_doctor_id ON discounts(allowed_by_doctor_id);

-- I. Quality and safety
CREATE TABLE grievances (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patient_id BIGINT REFERENCES patients(id),
  grievance_type TEXT NOT NULL CHECK (grievance_type IN ('Clinical','Billing','Staff behaviour','Other')),
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'RESOLVED')),
  raised_by BIGINT NOT NULL REFERENCES users(id),
  raised_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_by BIGINT REFERENCES users(id),
  resolved_at TIMESTAMPTZ,
  resolution_note TEXT
);
CREATE INDEX idx_grievances_patient_id ON grievances(patient_id);

CREATE TABLE incidents (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  incident_type TEXT NOT NULL CHECK (incident_type IN ('Adverse drug reaction','Panchakarma adverse event','Fall','Near miss','Equipment','Other')),
  severity TEXT NOT NULL CHECK (severity IN ('Low','Moderate','High')),
  patient_id BIGINT REFERENCES patients(id),
  description TEXT NOT NULL,
  immediate_action TEXT,
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
  reported_by BIGINT NOT NULL REFERENCES users(id),
  reported_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_by BIGINT REFERENCES users(id),
  closed_at TIMESTAMPTZ,
  review_note TEXT
);
CREATE INDEX idx_incidents_patient_id ON incidents(patient_id);

CREATE TABLE patient_education (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patient_id BIGINT NOT NULL REFERENCES patients(id),
  topic TEXT NOT NULL CHECK (topic IN ('Medicine use','Panchakarma procedure','Follow-up care','Patient rights')),
  language TEXT NOT NULL CHECK (language IN ('English','Malayalam','Tamil','Kannada','Telugu','Hindi')),
  given_by BIGINT NOT NULL REFERENCES users(id),
  given_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_patient_education_patient_id ON patient_education(patient_id);

-- Views
CREATE VIEW v_medicine_stock AS
WITH s AS (
  SELECT m.id, COALESCE(SUM(b.quantity_available),0) AS total_units,
         COALESCE(SUM(b.quantity_available) FILTER (WHERE b.expiry_date >= CURRENT_DATE),0) AS usable_units,
         MIN(b.expiry_date) FILTER (WHERE b.quantity_available > 0 AND b.expiry_date >= CURRENT_DATE) AS nearest_expiry
  FROM medicines m LEFT JOIN medicine_batches b ON b.medicine_id = m.id GROUP BY m.id)
SELECT m.id, m.name, m.medicine_type, m.price, m.reorder_level, s.total_units, s.usable_units, s.nearest_expiry,
  CASE WHEN s.total_units = 0 THEN 'Out of stock'
       WHEN s.usable_units = 0 THEN 'Expired'
       WHEN m.reorder_placed THEN 'In order'
       WHEN s.usable_units <= m.reorder_level THEN 'Low stock'
       WHEN s.nearest_expiry <= CURRENT_DATE + 90 THEN 'Expiring soon'
       ELSE 'Available' END AS status
FROM medicines m JOIN s ON s.id = m.id WHERE m.is_active;
