const AppError = require('../../utils/appError');
const audit = require('../../utils/audit');
const { withTransaction } = require('../../db/pool');
const repo = require('./foodcoupons.repo');
const { page, list: paginate } = require('../../utils/paginate');

exports.admissions = () => repo.availableAdmissions();

exports.create = (input, user) =>
  withTransaction(async (c) => {
    if (!(await repo.lockAdmission(input.admissionId, c))) throw new AppError(404, 'ADMISSION_NOT_FOUND', 'Admitted patient not found');
    if (await repo.hasCoupon(input.admissionId, c)) throw new AppError(409, 'COUPON_EXISTS', 'Food coupon is already added for this patient');
    const { id } = await repo.insert(input, user.id, c);
    await audit(c, user, 'ADD_FOOD_COUPON', 'food_coupons', id);
    return repo.findById(id, c);
  });
  
exports.list = async (q) => {
  await repo.fillDays();
  const p = page(q);
  const { rows, total } = await repo.list({ ...q, ...p });
  return paginate(rows, total, p);
};

exports.history = async (id) => {
  const coupon = await repo.findById(id);
  if (!coupon) throw new AppError(404, 'COUPON_NOT_FOUND', 'Food coupon not found');
  await repo.fillDays();
  return repo.history(coupon.admission_id);
};

async function checkEditable(id, client) {
  if (!(await repo.isEditable(id, client))) throw new AppError(409, 'NOT_EDITABLE', "Only today's coupon of an admitted patient can be changed");
}

exports.serve = (id, { meal }, user) =>
  withTransaction(async (c) => {
    await checkEditable(id, c);
    if (!(await repo.serve(id, meal, c))) throw new AppError(409, 'ALREADY_SERVED', `${meal} is already served`);
    await audit(c, user, 'SERVE_MEAL', 'food_coupons', id);
    return repo.findById(id, c);
  });

exports.updateDiet = (id, data, user) =>
  withTransaction(async (c) => {
    await checkEditable(id, c);
    await repo.updateDiet(id, data, c);
    await audit(c, user, 'EDIT_DIET_PLAN', 'food_coupons', id);
    return repo.findById(id, c);
  });