// ONE place for "who can do what" (SRS Section 3). Routes import from here.
// Letters: A=Admin D=Doctor N=Nurse P=Pharmacy R=Reception U=Audit
const LETTER = { A: 'ADMIN', D: 'DOCTOR', N: 'NURSE', P: 'PHARMACY', R: 'RECEPTION', U: 'AUDIT' };
const of = (letters) => [...letters].map((l) => LETTER[l]);

const access = {
  dashboard: of('ADNPR'),
  patients: of('ADR'),
  patientHistory: of('ADRU'),
  appointments: of('AR'),
  rooms: of('AR'),
  admit: of('ADR'),
  food: of('AR'),
  nursingWrite: of('ANR'),
  nursingRead: of('ADNR'),
  consultation: of('ADR'),
  panchakarma: of('ADR'),
  lab: of('ADR'),
  pharmacy: of('APR'),
  doctorReportAdd: of('ADPR'),
  doctorReportRead: of('AP'),
  inpatient: of('ADR'),
  dischargeSummaryWrite: of('AD'),
  insurance: of('AR'),
  documents: of('AR'),
  billingView: of('ARU'),
  billingWrite: of('AR'),
  billingDownload: of('AU'),
  reportsView: of('ADRU'),
  reportsDownload: of('AU'),
  quality: of('ADNPR'),
  discounts: of('ADR'),
  discountDecide: of('D'),
  activityLog: of('ADNPRU'),
  admin: of('A'),
};

// Display matrix for GET /access/roles (same as SRS table)
const matrix = [
  ['Dashboard', 'ADNPR'], ['Patients', 'ADR'], ['Appointments', 'AR'], ['IPD Rooms', 'AR'],
  ['Food Coupons', 'AR'], ['Nursing Station', 'ANR'], ['Consultation', 'ADR'], ['Panchakarma', 'ADR'],
  ['Lab Tests', 'ADR'], ['Pharmacy', 'APR'], ['Doctor Reports', 'ADPR'], ['Inpatient Care', 'ADR'],
  ['Insurance', 'AR'], ['Documents', 'AR'], ['Billing & Discharge', 'ARU'], ['Reports', 'ADRU'],
  ['Quality & Safety', 'ADNPR'], ['Discounts', 'ADR'], ['Activity Log', 'ADNPRU'], ['Access Control', 'A'],
].map(([module, letters]) => ({ module, roles: of(letters) }));

module.exports = { ROLES: Object.values(LETTER), access, matrix };
