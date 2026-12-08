const RELATED={
    sesame:['taila','tila','sesame'],
    honey:['honey','madhu'],
    ghee:['ghrita','ghee'],
    milk:['milk','ksheera','ksheer'],
    mustard:['mustard','sarshapa'],
    cocount:['coconut','narikela'],
    turmeric:['haridra','turmeric','haldi'],
    nuts:['nut','badam'],
};

exports.conflicts = (allergyText, medicines) => {
  const text = String(allergyText || '').toLowerCase();
  if (!text || /none known|^none$|^nil$|no known/.test(text.trim())) return [];
  const tokens = text.split(/[^a-z]+/).filter((t) => t.length >= 4 && !['none', 'known', 'allergy', 'allergic'].includes(t));
  const out = [];
  for (const m of medicines) {
    const hay = `${m.name} ${m.medicine_type}`.toLowerCase();
    let allergen = tokens.find((t) => hay.includes(t));
    if (!allergen) {
      for (const [key, words] of Object.entries(RELATED)) {
        if (text.includes(key) && words.some((w) => hay.includes(w))) { allergen = key; break; }
      }
    }
    if (allergen) out.push({ medicineId: m.id, medicine: m.name, allergen });
  }
  return out;
};
