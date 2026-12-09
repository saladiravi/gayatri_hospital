const TZ = 'Asia/Kolkata'; // change if your clinic uses another timezone
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hour12: true,
});

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;            // 2026-12-09
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;     // 2026-12-09T05:30:57.145Z

function formatDateTime(d) {
  const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.day} ${p.month} ${p.year} · ${p.hour}:${p.minute} ${p.dayPeriod.toLowerCase()}`;
}

function formatDateOnly(str) {
  const [, y, m, d] = str.match(DATE_ONLY);
  return `${d} ${MONTHS[Number(m) - 1]} ${y}`;
}

function formatDates(value) {
  if (value instanceof Date) return formatDateTime(value);
  if (typeof value === 'string') {
    if (ISO_DATETIME.test(value) && !Number.isNaN(Date.parse(value))) return formatDateTime(new Date(value));
    if (DATE_ONLY.test(value)) return formatDateOnly(value);
    return value;
  }
  if (Array.isArray(value)) return value.map(formatDates);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, formatDates(v)]));
  }
  return value;
}

module.exports = formatDates;