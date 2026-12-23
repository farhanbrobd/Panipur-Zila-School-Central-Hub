// @ts-nocheck
/* ভর্তি পরীক্ষার মেধাক্রম গণনা — বালক ও বালিকা আলাদা তালিকা, আলাদা আসন সংখ্যা */
const BNUM = '০১২৩৪৫৬৭৮৯';
export const bn = (v) => String(v == null ? '' : v).replace(/\d/g, (d) => BNUM[+d]);
export const en = (v) => String(v == null ? '' : v).replace(/[০-৯]/g, (d) => BNUM.indexOf(d));
export const num = (v) => {
  const s = en(v).trim();
  if (s === '') return null;
  const x = parseFloat(s);
  return Number.isFinite(x) ? x : null;
};
/* বিজ্ঞপ্তি ২০২৭ অনুযায়ী তালিকা, আসন ও পূর্ণমান */
export const CATS = ['3B', '3G', '6A', '9S', '9H', '9C'];
export const GENDER = { '3B': '৩য় (বালক)', '3G': '৩য় (বালিকা)', '6A': '৬ষ্ঠ (বালক-বালিকা)', '9S': '৯ম (বিজ্ঞান)', '9H': '৯ম (মানবিক)', '9C': '৯ম (ব্যবসায় শিক্ষা)' };
export const SEATS = { '3B': 45, '3G': 45, '6A': 55, '9S': 5, '9H': 5, '9C': 5 };
export const FULL = { '3B': 50, '3G': 50, '6A': 100, '9S': 100, '9H': 100, '9C': 100 };
/* বিষয়ভিত্তিক পূর্ণমান (নীতিমালা ২০২৭) */
export const SUBJECTS = [['bn', 'বাংলা'], ['ens', 'ইংরেজি'], ['math', 'গণিত']];
export const subMax = (g) => (FULL[g] === 50 ? { bn: 15, ens: 15, math: 20 } : { bn: 30, ens: 30, math: 40 });
export const totalOf = (r) => {
  const v = SUBJECTS.map(([k]) => num(r[k]));
  return v.some((x) => x == null) ? null : v.reduce((a, b) => a + b, 0);
};

/* সংরক্ষিত কোটা: [সংকেত, নাম, হার]; আসন হাতে বদলানো যায় */
export const QUOTAS = [['pri', 'সরকারি প্রাথমিক (শুধু ৬ষ্ঠ)', 0.1], ['ff', 'মুক্তিযোদ্ধার সন্তান', 0.05], ['sp', 'বিশেষ চাহিদাসম্পন্ন', 0.02], ['edu', 'শিক্ষা মন্ত্রণালয়/দপ্তরের সন্তান', 0.02], ['sib', 'সহোদর/সহোদরা', 0.03], ['twin', 'যমজ', 0.02]];
export const quotaSeats = (cfg, code, g, seats) => {
  if (code === 'pri' && g !== '6A') return 0;
  const set = num(cfg['q' + code + g]);
  if (set != null) return set;
  const x = seats * QUOTAS.find((q) => q[0] === code)[2];
  return code === 'edu' ? Math.ceil(x - 1e-9) : Math.round(x);
};

/* আগে উন্মুক্ত আসন মেধায়, তারপর কোটা; খালি কোটা নিয়ম অনুযায়ী স্থানান্তর, শেষে সাধারণ মেধায় */
function allot(cfg, g, ok, seats) {
  const picked = new Set();
  const take = (n, f, via = '') => {
    let used = 0;
    ok.forEach((r) => { if (used < n && !picked.has(r) && f(r)) { picked.add(r); r.via = via; used++; } });
    return used;
  };
  const q = Object.fromEntries(QUOTAS.map(([c]) => [c, quotaSeats(cfg, c, g, seats)]));
  take(seats - Object.values(q).reduce((a, b) => a + b, 0), () => true);
  const left = {};
  Object.keys(q).forEach((c) => { left[c] = q[c] - take(q[c], (r) => r.q === c, c); });
  take(Math.round(left.ff * 0.6), (r) => r.q === 'sib', 'sib');
  take(left.sib, (r) => r.q === 'twin', 'twin');
  take(left.twin, (r) => r.q === 'sib', 'sib');
  take(seats - picked.size, () => true);
  return picked;
}

/* কোটায় নির্বাচিতদের পাশে যা লেখা হবে  */
export const viaLabel = (v) => (!v ? '' : v === 'sp' ? 'বিশেষ চাহিদাসম্পন্ন কোটা' : `${QUOTAS.find((q) => q[0] === v)?.[1].replace(' (শুধু ৬ষ্ঠ)', '')} কোটা`);

/* cfg: { pass, seatsB, seatsG, waitB, waitG }; rows: [{ roll, name, g, marks, tb, absent }]
   ফেরত: { B: [...], G: [...], warn: [...] } — প্রতিটি সারিতে rank ও status (sel | wait | none | fail | absent | pending) */
export function computeMerit(cfg, rows) {
  const pct = num(cfg.pass) ?? 0;
  const out = { warn: [] };
  const seen = {};
  rows.forEach((r) => {
    const k = en(r.roll).trim() && r.g + '|' + en(r.roll).trim();
    if (k) seen[k] = (seen[k] || 0) + 1;
  });
  Object.keys(seen).forEach((k) => { if (seen[k] > 1) out.warn.push(`${GENDER[k.split('|')[0]]}: রোল ${bn(k.split('|')[1])} একাধিকবার আছে`); });
  CATS.forEach((g) => {
    const seats = num(cfg['seats' + g]) ?? SEATS[g];
    const wait = num(cfg['wait' + g]) ?? seats;
    const pass = (FULL[g] * pct) / 100;
    const list = rows
      .filter((r) => r.g === g)
      .map((r) => ({ roll: en(r.roll).trim(), name: r.name || '', g, marks: totalOf(r), base: (num(r.math) ?? 0) * 1000 + (num(r.ens) ?? 0), tb: ((num(r.math) ?? 0) * 1000 + (num(r.ens) ?? 0)) * 100 + (num(r.cm) > 0 ? 100 - num(r.cm) : 0), cm: r.cm || '', q: r.q || '', absent: !!r.absent, id: r.id }));
    const ok = list.filter((r) => !r.absent && r.marks != null && r.marks >= pass);
    ok.forEach((r) => {
      r.rank = 1 + ok.filter((o) => o.marks > r.marks || (o.marks === r.marks && o.tb > r.tb)).length;
    });
    ok.sort((a, b) => a.rank - b.rank || (num(a.roll) ?? 0) - (num(b.roll) ?? 0));
    ok.forEach((r) => { r.tied = ok.some((o) => o !== r && o.marks === r.marks && o.base === r.base); });
    const picked = allot(cfg, g, ok, seats);
    let w = 0;
    ok.forEach((r) => {
      if (picked.has(r)) r.status = 'sel';
      else if (w < wait) { r.status = 'wait'; r.wr = ++w; } else r.status = 'none';
    });
    list.forEach((r) => {
      if (r.rank == null) {
        r.rank = null;
        r.status = r.absent ? 'absent' : r.marks == null ? 'pending' : 'fail';
      }
    });
    list.sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || (num(a.roll) ?? 0) - (num(b.roll) ?? 0));
    out[g] = list;
    ok.forEach((r, i) => {
      const n = ok[i + 1];
      if (n && n.rank === r.rank && r.status !== n.status) out.warn.push(`${GENDER[g]}: রোল ${bn(r.roll)} ও ${bn(n.roll)} সমান নম্বর পেয়েছে — নিচের ছকে "কমিটির ক্রম" ঘরে ১, ২ দিন`);
    });
  });
  return out;
}
