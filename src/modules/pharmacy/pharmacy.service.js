// Pharmacy rules:
//  dispense: prescription must be PENDING; allergy conflict needs the doctor's override reason;
//            stock is taken batch by batch (oldest expiry first); expired stock is never used;
//            everything is one transaction, so stock can never go wrong or negative
//  stock   : receiving stock needs expiry after received date and clears the "In order" flag
const AppError = require('../../utils/appError');
const audit = require('../../utils/audit');
const allergy = require('../../utils/allergy');
const csv = require('../../utils/csv');
const { page, list } = require('../../utils/paginate');
const { withTransaction } = require('../../db/pool');
const { MEDICINE_TYPES } = require('./pharmacy.schema');
const repo = require('./pharmacy.repo');

const today = () => new Date().toISOString().slice(0, 10);

// ---------- prescriptions ----------
exports.listPrescriptions = async (q) => {
  const p = page(q);
  const { rows, total } = await repo.listPrescriptions({ ...q, ...p });
  return list(rows, total, p);
};

exports.getPrescription = async (id) => {
  const header = await repo.prescriptionHeader(id);
  if (!header) throw new AppError(404, 'PRESCRIPTION_NOT_FOUND', 'Prescription not found');
  const items = await repo.items(id);
  const conflicts = allergy.conflicts(header.allergies, items.map((i) => ({ id: i.medicine_id, name: i.name, medicine_type: i.medicine_type })));
  return {
    ...header,
    allergyAlert: conflicts.length > 0, allergyConflicts: conflicts,
    items: items.map((i) => ({ ...i, stockCheck: !i.is_active ? 'Not in stock list' : i.usable_stock >= i.quantity ? 'In stock' : 'Short' })),
  };
};

exports.dispense = (id, user) =>
  withTransaction(async (c) => {
    const header = await repo.prescriptionHeader(id, c, true); // row locked
    if (!header) throw new AppError(404, 'PRESCRIPTION_NOT_FOUND', 'Prescription not found');
    if (header.status !== 'PENDING') throw new AppError(409, 'ALREADY_DISPENSED', 'This prescription is already dispensed');

    const items = await repo.items(id, c);
    if (!items.length) throw new AppError(400, 'EMPTY_PRESCRIPTION', 'Prescription has no medicines');

    const conflicts = allergy.conflicts(header.allergies, items.map((i) => ({ id: i.medicine_id, name: i.name, medicine_type: i.medicine_type })));
    if (conflicts.length && !header.allergy_override_reason) {
      const e = new AppError(400, 'ALLERGY_BLOCKED', `Allergy alert (${header.allergies}) and no reason from the doctor. Ask the doctor to review`);
      e.details = conflicts;
      throw e;
    }

    const short = [];
    for (const item of items) {
      if (!item.is_active) { short.push({ medicine: item.name, reason: 'not in stock list' }); continue; }
      const batches = await repo.lockBatches(item.medicine_id, c);
      const available = batches.reduce((s, b) => s + b.quantity_available, 0);
      if (available < item.quantity) { short.push({ medicine: item.name, needed: item.quantity, available }); continue; }
      let remaining = item.quantity;
      for (const b of batches) {
        if (remaining === 0) break;
        const take = Math.min(remaining, b.quantity_available);
        await repo.deductBatch(b.id, take, c);
        await repo.movement({ medicineId: item.medicine_id, batchId: b.id, type: 'DISPENSE', quantity: -take, prescriptionId: id }, user.id, c);
        remaining -= take;
      }
    }
    if (short.length) { // throwing rolls back every deduction done above
      const e = new AppError(409, 'INSUFFICIENT_STOCK', 'Not enough usable stock for: ' + short.map((s) => s.medicine).join(', '));
      e.details = short;
      throw e;
    }

    await repo.markDispensed(id, user.id, c);
    await audit(c, user, 'DISPENSE_PRESCRIPTION', 'prescriptions', id);
    return { prescriptionId: id, status: 'DISPENSED', items: items.length };
  });

// ---------- medicines ----------
exports.listMedicines = async (q) => {
  const p = page(q);
  const { rows, total } = await repo.listMedicines({ ...q, ...p });
  return list(rows, total, p);
};

function checkExpiry(received, expiry) {
  if (expiry <= (received || today())) throw new AppError(400, 'INVALID_EXPIRY', 'Expiry date must be after the received date');
}

exports.createMedicine = (input, user) =>
  withTransaction(async (c) => {
    if (await repo.existsByName(input.name, c)) throw new AppError(409, 'MEDICINE_EXISTS', `"${input.name}" is already in the list`);
    const medicine = await repo.insertMedicine(input, user.id, c);
    let batch = null;
    if (input.openingStock) {
      checkExpiry(input.openingStock.receivedDate, input.openingStock.expiryDate);
      batch = await repo.insertBatch(medicine.id, input.openingStock, user.id, c);
      await repo.movement({ medicineId: medicine.id, batchId: batch.id, type: 'OPENING', quantity: batch.quantity_received }, user.id, c);
    }
    await audit(c, user, `ADD_MEDICINE ${medicine.name}`, 'medicines', medicine.id);
    return { medicine, batch };
  });

exports.updateMedicine = (id, data, user) =>
  withTransaction(async (c) => {
    const m = await repo.findMedicine(id, c);
    if (!m) throw new AppError(404, 'MEDICINE_NOT_FOUND', 'Medicine not found');
    if (data.name && data.name.toLowerCase() !== m.name.toLowerCase() && (await repo.existsByName(data.name, c))) {
      throw new AppError(409, 'MEDICINE_EXISTS', `"${data.name}" is already in the list`);
    }
    const row = await repo.updateMedicine(id, data, c);
    await audit(c, user, `EDIT_MEDICINE ${m.name}`, 'medicines', id);
    return row;
  });

exports.receiveStock = (id, input, user) =>
  withTransaction(async (c) => {
    const m = await repo.findMedicine(id, c);
    if (!m) throw new AppError(404, 'MEDICINE_NOT_FOUND', 'Medicine not found');
    checkExpiry(input.receivedDate, input.expiryDate);
    const batch = await repo.insertBatch(id, input, user.id, c);
    await repo.movement({ medicineId: id, batchId: batch.id, type: 'RECEIVE', quantity: batch.quantity_received }, user.id, c);
    await repo.setReorder(id, false, c); // stock arrived: status "In order" ends
    await audit(c, user, `RECEIVE_STOCK ${m.name} x${input.quantity}`, 'medicine_batches', batch.id);
    return batch;
  });

exports.reorder = (id, user) =>
  withTransaction(async (c) => {
    const m = await repo.findMedicine(id, c);
    if (!m) throw new AppError(404, 'MEDICINE_NOT_FOUND', 'Medicine not found');
    await repo.setReorder(id, true, c);
    await audit(c, user, `REORDER ${m.name}`, 'medicines', id);
    return { medicineId: id, reorderPlaced: true };
  });

// ---------- CSV import ----------
const TEMPLATE_COLUMNS = ['name', 'type', 'price', 'units', 'reorder_level', 'batch_no', 'received_date', 'expiry_date'];
exports.template = () => TEMPLATE_COLUMNS.join(',') + '\nAshwagandha churna,Churna,120,100,30,B2026-01,2026-10-01,2028-10-01\n';

exports.importCsv = (body, user) => {
  const text = typeof body === 'string' ? body : body.csv;
  const rows = csv.parse(text);
  if (rows.length < 2) throw new AppError(400, 'EMPTY_FILE', 'The file has no data rows');
  const head = rows[0].map((h) => h.toLowerCase());
  for (const col of ['name', 'type', 'price']) if (!head.includes(col)) throw new AppError(400, 'BAD_HEADER', `Column "${col}" is missing`);
  const col = (r, name) => (r[head.indexOf(name)] || '').trim();
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

  return withTransaction(async (c) => {
    const result = { imported: 0, skipped: [], errors: [] };
    const seen = new Set();
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i]; const line = i + 1;
      const name = col(r, 'name'); const type = col(r, 'type');
      const price = Number(col(r, 'price')); const units = Number(col(r, 'units') || 0);
      const reorder = Number(col(r, 'reorder_level') || 0);
      const received = col(r, 'received_date') || today(); const expiry = col(r, 'expiry_date');
      if (name.length < 2) { result.errors.push({ line, error: 'name is missing' }); continue; }
      if (!MEDICINE_TYPES.includes(type)) { result.errors.push({ line, error: `type "${type}" is not valid` }); continue; }
      if (!(price >= 0) || Number.isNaN(price)) { result.errors.push({ line, error: 'price is not a number' }); continue; }
      if (!Number.isInteger(units) || units < 0 || !Number.isInteger(reorder) || reorder < 0) { result.errors.push({ line, error: 'units / reorder_level must be whole numbers' }); continue; }
      if (units > 0 && (!isDate(expiry) || !isDate(received) || expiry <= received)) { result.errors.push({ line, error: 'valid received_date and a later expiry_date are required when units > 0' }); continue; }
      if (seen.has(name.toLowerCase()) || (await repo.existsByName(name, c))) { result.skipped.push({ line, name, reason: 'already exists' }); continue; }
      seen.add(name.toLowerCase());
      const m = await repo.insertMedicine({ name, medicineType: type, price, reorderLevel: reorder }, user.id, c);
      if (units > 0) {
        const b = await repo.insertBatch(m.id, { batchNo: col(r, 'batch_no') || null, receivedDate: received, expiryDate: expiry, quantity: units }, user.id, c);
        await repo.movement({ medicineId: m.id, batchId: b.id, type: 'OPENING', quantity: units }, user.id, c);
      }
      result.imported += 1;
    }
    await audit(c, user, `IMPORT_MEDICINES imported=${result.imported}`, 'medicines', null);
    return result;
  });
};

exports.alerts=async()=>{
  const [meds,batches]=await Promise.all([repo.alertMedicines(),repo.riskBatches(90)]);
  const by=(s)=>meds.filter((m)=>m.status ===s);
  return {
    counts:{
      outOfStock:by('Out of stock').length,lowStock:by('Low stock').length,expiringSoon:by('Expiring soon').length,
      expired:by('Expired').length,inOrder:by('In order').length,

    },
    outOfStock:by('Out of stock'),lowStock:by('Low stock'),expiringSoon:by('Expiring soon'),expired:by('Expired'),inOrder:by('In order'),
    expiredBatches:batches.filter((b)=>b.expired),expiringBatches:batches.filter((b)=>!b.expired),

  }
}

exports.adjustStock=(id,input,user)=>
  withTransaction(async (c)=>{
    const m=await repo.findMedicine(id,c);
    if(!m) throw new AppError(404,'MEDICINE_NOT_FOUND','Medicine not found');
    const b=await repo.lockBatches(input.batchId,id,c);
    if(!b) throw new AppError(404,'BATCH_NOT_FOUND','This batch does not belong to the medicine');
    if(b.quantity_available +input.quantity <0){
      throw new AppError(400,'INSUFFICIENT_STOCK',`Batch has only ${b.quantity_available} units; cannot remove ${-input.quantity}`);

    }
    const batch=await repo.addToBatch(b.id,input.quantity,c);
    await repo.movement({medicineId:id,batchId:b.id,type:'ADJUST',quantity:input.quantity,reason:input.reason},user.id,c);
    await audit(c,user,`ADJUST_STOCK ${m.name} ${input.quantity >0 ? '+':''}${input.quantity}`,'medicine_batches',b.id);
    return batch;
  })

  exports.cancelReorder=(id,user)=>
    withTransaction(async (c)=>{
      const m=await repo.findMedicine(id,c);
      if(!m) throw new AppError(404,'MEDICINE_NOT_FOUND','Medicine not found');
      await repo.setReorder(id,false,c);
      await audit(c,user,`CANCEL_REORDER ${m.name}`,'medicines',id);
      return {medicineId:id,reorderPlaced:false};
    })

 exports.reorder=(id,user)=>
  withTransaction(async (c)=>{
    const m=await repo.findMedicine(id,c);
    if(!m) throw new AppError(404,'MEDICINE_NOT_FOUND','Medicine not found');
    await repo.setReorder(id,false,c);
    await audit(c,user,`CANCEL_REORDER ${m.name}`,'medicines',id);
    return    {medicineId:id,reorderPlaced:false};
  })
 
  