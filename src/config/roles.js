// ONE place for "who can do what" (SRS Section 3). Routes import from here.
// Letters: A=Admin D=Doctor N=Nurse P=Pharmacy R=Reception U=Audit
const LETTER = { A: 'ADMIN', D: 'DOCTOR', N: 'NURSE', P: 'PHARMACY', R: 'RECEPTION', U: 'AUDIT' ,M:'MANAGER'};
const of = (letters) => [...letters].map((l) => LETTER[l]);

const access = {
  dashboard: of('ADNPRM'),
  patients: of('ADRM'),
  patientHistory: of('ADRUM'),
  appointments: of('ARM'),
  rooms: of('ARM'),
  admit: of('ADRM'),
  foodcoupons: of('ARM'),
  nursingWrite: of('ANRM'),
  nursingRead: of('ADNRM'),
  consultation: of('ADRM'),
  panchakarma: of('ADRM'),
  lab: of('ADRM'),
  pharmacy: of('APRM'),
  doctorReportAdd: of('ADPRM'),
  doctorReportRead: of('APM'),
  inpatient: of('ADRM'),
  dischargeSummaryWrite: of('ADM'),
  insurance: of('ARM'),
  documents: of('ARM'),
  billingView: of('ARUM'),
  billingWrite: of('ARM'),
  billingDownload: of('AUM'),
  reportsView: of('ADRUM'),
  reportsDownload: of('AUM'),
  quality: of('ADNPRM'),
  discounts: of('ADRM'),
  discountDecide: of('A'),
  activityLog: of('ADNPRU'),
  admin: of('A'),
};

// Display matrix for GET /access/roles (same as SRS table)
const matrix = [
  ['Dashboard', 'ADNPRM'], ['Patients', 'ADRM'], ['Appointments', 'ARM'], ['IPD Rooms', 'ARM'],
  ['foodcoupons Coupons', 'ARM'], ['Nursing Station', 'ANRM'], ['Consultation', 'ADRM'], ['Panchakarma', 'ADRM'],
  ['Lab Tests', 'ADRM'], ['Pharmacy', 'APRM'], ['Doctor Reports', 'ADPRM'], ['Inpatient Care', 'ADRM'],
  ['Insurance', 'ARM'], ['Documents', 'ARM'], ['Billing & Discharge', 'ARUM'], ['Reports', 'ADRUM'],
  ['Quality & Safety', 'ADNPRM'], ['Discounts', 'ADRM'], ['Activity Log', 'ADNPRUM'], ['Access Control', 'AM'],
].map(([module, letters]) => ({ module, roles: of(letters) }));

module.exports = { ROLES: Object.values(LETTER), access, matrix };
