const AppError = require("../../utils/appError");
const audit = require("../../utils/audit");
const { page, list } = require("../../utils/paginate");
const { withTransaction } = require("../../db/pool");
const repo = require("./discounts.repo");

const r2 = (n) => Math.round(Number(n) * 100) / 100;

async function target(type, id, client, ipdBase) {
  if (type === "OPD_FEE") {
    const v = await repo.opdVisit(id, client);
    if (!v) throw new AppError(404, "TARGET_NOT_FOUND", "OPD visit not found");
    return { patientId: v.patient_id, base: Number(v.base), label: v.label };
  }
  if (type === "THERAPY") {
    const s = await repo.therapy(id, client);
    if (!s)
      throw new AppError(404, "TARGET_NOT_FOUND", "Therapy session not found");
    if (s.status === "CANCELLED")
      throw new AppError(
        409,
        "TARGET_CANCELLED",
        "This therapy session is cancelled",
      );
    return { patientId: s.patient_id, base: Number(s.base), lable: s.label };
  }
  const a = await repo.admission(id, client);
  if (!a) throw new AppError(404, "TARGET_NOT_FOUND", "Admission not found");
  if (a.status !== "ADMITTED")
    throw new AppError(409, "NOT_ADMITTED", "Patient is already discharged");
  return { patientId: a.patient_id, base: ipdBase, label: "IPD bill" };
}

exports.request = async (input, user) => {
  const ipdBase =
    input.targetType === "IPD_BILL"
      ? (await billing.getBill(input.visitId)).subtotal
      : null;
  return withTransaction(async (c) => {
    if (!(await repo.isActiveDoctor(input.allowedByDoctorId, c)))
      throw new AppError(
        400,
        "INVALID_DOCTOR",
        "The doctor who allowed the discount was not found",
      );
    const t = await target(input.targetType, input.visitId, c, ipdBase);
    if (!(t.base > 0))
      throw new AppError(
        400,
        "NOTHING_TO_DISCOUNT",
        "The amount before discount is zero",
      );
    if (await repo.openForTarget(input.targetType, input.visitId, c))
      throw new AppError(
        409,
        "DISCOUNT_EXISTS",
        "Adiscount is already pending or approved for this item",
      );

    const amount =
      input.percent !== undefined
        ? r2((t.base * input.percent) / 100)
        : r2(input.amount);
    if (amount <= 0)
      throw new AppError(
        400,
        "INVALID_DISCOUNT",
        "Discount amountmust be more than zero",
      );
    if (amount > t.base)
      throw new AppError(
        400,
        "DISCOUNT_TOO_HIGH",
        `Discount cannot be more than ${t.base}`,
      );

    const d = await repo.insert(
      {
        ...input,
        ...t,
        amount,
        allowedBy: input.allowedByDoctorId,
        percent: input.percent,
      },
      user.id,
      c,
    );
    await audit(
      c,
      user,
      `DISCOUNT_REQUEST ${input.targetType} ${amount}`,
      "discounts",
      d.id,
    );
    return d;
  });
};

exports.list = async (q) => {
    const p = page(q);

    const { rows, total } = await repo.list({
        ...q,
        ...p
    });

    return list(rows, total, p);
};

const decideAS = (status, label) => (id, user) =>
    withTransaction(async (c) => {
        const d = await repo.lock(id, c);

        if (!d)
            throw new AppError(404, 'DISCOUNT_NOT_FOUND', 'Discount not found');

        if (d.status !== 'PENDING')
            throw new AppError(409, 'ALREADY_DECIDED',
                `Discount is already ${d.status.toLowerCase()}`);

        const row = await repo.decide(id, status, null, user.id, c);

        await audit(c, user, label, 'discounts', id);

        return row;
    });

  
exports.approve=decideAS('APPROVED','DISCOUNT_APPROVED');
exports.reject=decideAS('REJECTED','DISCOUNT_REJECTED');
 