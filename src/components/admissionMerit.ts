// @ts-nocheck
/* ভর্তি পরীক্ষার মেধাক্রম গণনা — শ্রেণিভিত্তিক কোটা ও সিলেকশন লজিক (নীতিমালা ২০২৭) */
const BNUM = '০১২৩৪৫৬৭৮৯';
export const bn = (v) => String(v == null ? '' : v).replace(/\d/g, (d) => BNUM[+d]);
export const en = (v) => String(v == null ? '' : v).replace(/[০-৯]/g, (d) => BNUM.indexOf(d));
export const num = (v) => {
  const s = en(v).trim();
  if (s === '') return null;
  const x = parseFloat(s);
  return Number.isFinite(x) ? x : null;
};

/* অনুপস্থিত যাচাই (boolean বা বাংলা/ইংরেজি স্ট্রিং উভয়ই সমর্থন করে) */
export const isAbsent = (v) => v === true || /^(হ্যাঁ|অনুপস্থিত|yes|ab|absent|1)$/i.test(String(v || '').trim());

/* বিজ্ঞপ্তি ২০২৭ অনুযায়ী তালিকা, আসন ও পূর্ণমান */
export const CATS = ['3B', '3G', '6A', '9S', '9H', '9C'];
export const GENDER = {
  '3B': '৩য় (বালক)',
  '3G': '৩য় (বালিকা)',
  '6A': '৬ষ্ঠ (বালক-বালিকা)',
  '9S': '৯ম (বিজ্ঞান)',
  '9H': '৯ম (মানবিক)',
  '9C': '৯ম (ব্যবসায় শিক্ষা)',
};
export const SEATS = { '3B': 45, '3G': 45, '6A': 55, '9S': 5, '9H': 5, '9C': 5 };
export const FULL = { '3B': 50, '3G': 50, '6A': 100, '9S': 100, '9H': 100, '9C': 100 };

/* শ্রেণি ও শাখা হেল্পার */
export const isClass9 = (g) => String(g || '').startsWith('9');
export const classKey = (g) => (g === '3B' || g === '3G' ? '3' : g === '6A' ? '6' : isClass9(g) ? '9' : '');
export const classOf = (g) => {
  if (g === '3B' || g === '3G') return '৩য় শ্রেণি';
  if (g === '6A') return '৬ষ্ঠ শ্রেণি';
  if (isClass9(g)) return '৯ম শ্রেণি';
  return '';
};
export const groupOf = (g) => {
  const map = {
    '3B': 'বালক',
    '3G': 'বালিকা',
    '6A': 'বালক-বালিকা',
    '9S': 'বিজ্ঞান',
    '9H': 'মানবিক',
    '9C': 'ব্যবসায় শিক্ষা',
  };
  return map[g] || '';
};

/* বিষয়ভিত্তিক পূর্ণমান (নীতিমালা ২০২৭) */
export const SUBJECTS = [['bn', 'বাংলা'], ['ens', 'ইংরেজি'], ['math', 'গণিত']];
export const subMax = (g) => (FULL[g] === 50 ? { bn: 15, ens: 15, math: 20 } : { bn: 30, ens: 30, math: 40 });
export const totalOf = (r) => {
  const v = SUBJECTS.map(([k]) => num(r[k]));
  if (v.some((x) => x == null)) {
    const fallback = num(r.marks);
    return fallback != null && !r.absent ? fallback : null;
  }
  return v.reduce((a, b) => a + b, 0);
};

/* সংরক্ষিত কোটা: [সংকেত, নাম, হার]; আসন হাতে বদলানো যায় */
export const QUOTAS = [
  ['pri', 'সরকারি প্রাথমিক (শুধু ৬ষ্ঠ)', 0.1],
  ['ff', 'মুক্তিযোদ্ধার সন্তান', 0.05],
  ['sp', 'বিশেষ চাহিদাসম্পন্ন', 0.02],
  ['edu', 'শিক্ষা মন্ত্রণালয়/দপ্তরের সন্তান', 0.02],
  ['sib', 'সহোদর/সহোদরা', 0.03],
  ['twin', 'যমজ', 0.02],
];

/* শ্রেণি-সীমাবদ্ধ কোটা (Class-Scoped Quotas):
   - ৩য় ও ৬ষ্ঠ: বিদ্যমান সব কোটা সক্রিয় (pri শুধু ৬ষ্ঠ)
   - ৯ম (9S/9H/9C): শুধু ff (সর্বোচ্চ ১ জন) ও edu (অটো-রিজার্ভ) */
export const allowedQuotas = (g) =>
  QUOTAS.filter(([c]) => (isClass9(g) ? c === 'ff' || c === 'edu' : c !== 'pri' || g === '6A'));

export const quotaSeats = (cfg, code, g, seats) => {
  if (code === 'edu') return 0; // সব শ্রেণিতে (৩য়, ৬ষ্ঠ ও ৯ম) edu আলাদা অটো-রিজার্ভ
  if (isClass9(g)) {
    if (code === 'ff') {
      const set = num(cfg?.['q' + code + g]);
      return set != null ? Math.max(0, Math.min(1, set)) : 1;
    }
    return 0; // অন্য কোটা ৯ম শ্রেণিতে নিষ্ক্রিয়
  }
  if (code === 'pri' && g !== '6A') return 0;
  const set = num(cfg?.['q' + code + g]);
  if (set != null) return set;
  const qDef = QUOTAS.find((q) => q[0] === code);
  const x = seats * (qDef ? qDef[2] : 0);
  return Math.round(x);
};

/* ৩য় ও ৬ষ্ঠ শ্রেণির বিদ্যমান বরাদ্দ নিয়ম (অপরিবর্তিত) */
function allotLegacy(cfg, g, ok, seats) {
  const picked = new Set();
  const take = (n, f, via = '') => {
    let used = 0;
    ok.forEach((r) => {
      if (used < n && !picked.has(r) && f(r)) {
        picked.add(r);
        r.via = via;
        r.selectionType = via ? `Quota_${via.toUpperCase()}` : 'Merit';
        r.isReserve = false;
        used++;
      }
    });
    return used;
  };
  const q = Object.fromEntries(QUOTAS.map(([c]) => [c, quotaSeats(cfg, c, g, seats)]));
  take(seats - Object.values(q).reduce((a, b) => a + b, 0), () => true);
  const left = {};
  Object.keys(q).forEach((c) => {
    left[c] = q[c] - take(q[c], (r) => r.q === c, c);
  });
  take(Math.round(left.ff * 0.6), (r) => r.q === 'sib', 'sib');
  take(left.sib, (r) => r.q === 'twin', 'twin');
  take(left.twin, (r) => r.q === 'sib', 'sib');
  take(seats - picked.size, () => true);
  return picked;
}

/* ৯ম শ্রেণির নতুন বরাদ্দ নিয়ম:
   1. বৈধ/উপস্থিত সব edu আবেদনকারীকে আলাদা অটো-রিজার্ভ (EDU_Auto_Reserve) দেওয়া হবে।
      এরা মূল আসন (যেমন ৫) আটকাবে না এবং মূল মেধার সাথে মিশবে না।
   2. বাকি প্রার্থীদের মোট নম্বর (টাই-ব্রেকার: গণিত > ইংরেজি > বাংলা) অনুযায়ী সাজিয়ে
      শীর্ষ আসন (ডিফল্ট ৫) পর্যন্ত Merit হিসেবে নির্বাচন।
   3. মেধায় ইতিমধ্যে নির্বাচিতদের বাদ দিয়ে বাকি FF প্রার্থীদের মধ্যে সর্বোচ্চ নম্বরধারী
      সর্বোচ্চ ১ জনকে FF_Quota হিসেবে নির্বাচন।
   4. অন্য কোনো কোটা (pri, sp, sib, twin) ৯ম শ্রেণিতে বরাদ্দ হবে না। */
function allotClass9(cfg, g, ok, seats) {
  const picked = new Set();
  const eduReserve = [];
  const meritPool = [];

  ok.forEach((r) => {
    const q = String(r.q || '').toLowerCase().trim();
    if (q === 'edu') {
      eduReserve.push(r);
    } else {
      meritPool.push(r);
    }
  });

  // ধাপ ১: শিক্ষা মন্ত্রণালয় কোটা (EDU_Auto_Reserve) — সবার জন্য অটো-সিলেকশন
  eduReserve.forEach((r) => {
    picked.add(r);
    r.via = 'edu';
    r.selectionType = 'EDU_Auto_Reserve';
    r.isReserve = true;
  });

  // ধাপ ২: মেধাভিত্তিক শীর্ষ আসন (Merit-First, ডিফল্ট ৫)
  let meritUsed = 0;
  meritPool.forEach((r) => {
    if (meritUsed < seats && !picked.has(r)) {
      picked.add(r);
      r.via = '';
      r.selectionType = 'Merit';
      r.isReserve = false;
      meritUsed++;
    }
  });

  // ধাপ ৩: মুক্তিযোদ্ধা কোটা (FF_Quota) — মেধায় নির্বাচিতদের বাদ দিয়ে সর্বোচ্চ ১ জন
  const ffLimit = quotaSeats(cfg, 'ff', g, seats); // সর্বোচ্চ ১
  let ffUsed = 0;
  meritPool.forEach((r) => {
    if (ffUsed < ffLimit && !picked.has(r) && String(r.q || '').toLowerCase().trim() === 'ff') {
      picked.add(r);
      r.via = 'ff';
      r.selectionType = 'FF_Quota';
      r.isReserve = false;
      ffUsed++;
    }
  });

  return { picked, meritPool, eduReserve };
}

/* কোটায় নির্বাচিতদের পাশে যা লেখা হবে */
export const viaLabel = (v) => {
  if (!v) return '';
  if (v === 'sp') return 'বিশেষ চাহিদাসম্পন্ন কোটা';
  const found = QUOTAS.find((q) => q[0] === v);
  return found ? `${found[1].replace(' (শুধু ৬ষ্ঠ)', '')} কোটা` : '';
};

export const selectionTypeLabel = (r) => {
  if (!r || r.status !== 'sel') {
    if (r?.status === 'wait') return 'Waiting';
    if (r?.status === 'absent') return 'Absent';
    if (r?.status === 'fail') return 'Fail';
    if (r?.status === 'pending') return 'Pending';
    return 'Not_Selected';
  }
  if (r.selectionType) return r.selectionType;
  if (r.via === 'edu') return 'EDU_Auto_Reserve';
  if (isClass9(r.g)) {
    if (r.via === 'ff') return 'FF_Quota';
    return 'Merit';
  }
  return r.via ? `Quota_${String(r.via).toUpperCase()}` : 'Merit';
};

/* cfg: { pass, seats3B, ... }; rows: [{ roll, name, g, bn, ens, math, q, absent, ... }]
   ফেরত: { '3B': [...], ..., '9C': [...], warn: [...] } */
export function computeMerit(cfg = {}, rows = []) {
  const pct = num(cfg.pass) ?? 0;
  const out = { warn: [] };
  const seen = {};

  rows.forEach((r) => {
    const rollStr = en(r.roll).trim();
    const k = rollStr && r.g + '|' + rollStr;
    if (k) seen[k] = (seen[k] || 0) + 1;
  });
  Object.keys(seen).forEach((k) => {
    if (seen[k] > 1) out.warn.push(`${GENDER[k.split('|')[0]]}: রোল ${bn(k.split('|')[1])} একাধিকবার আছে`);
  });

  CATS.forEach((g) => {
    const seats = num(cfg['seats' + g]) ?? SEATS[g];
    const wait = num(cfg['wait' + g]) ?? seats;
    const pass = (FULL[g] * pct) / 100;
    const c9 = isClass9(g);

    const list = rows
      .filter((r) => r.g === g)
      .map((r) => {
        const abs = isAbsent(r.absent);
        const marks = abs ? null : totalOf(r);
        const mathV = num(r.math) ?? 0;
        const ensV = num(r.ens) ?? 0;
        const bnV = num(r.bn) ?? 0;
        const base = mathV * 100000 + ensV * 100 + bnV;
        const tb = base * 100 + (num(r.cm) > 0 ? 100 - num(r.cm) : 0);
        const qRaw = String(r.q || '').toLowerCase().trim();
        return {
          roll: en(r.roll).trim(),
          name: r.name || '',
          g,
          cls: classOf(g),
          grp: groupOf(g),
          bn: abs ? '' : r.bn ?? '',
          ens: abs ? '' : r.ens ?? '',
          math: abs ? '' : r.math ?? '',
          marks,
          base,
          tb,
          cm: r.cm || '',
          q: qRaw,
          via: '',
          selectionType: '',
          isReserve: false,
          absent: abs,
          id: r.id,
        };
      });

    // অনুপস্থিত বা নম্বর নেই বা পাসের নিচে — কোনো মেধা/কোটা তালিকায় রাখা হবে না
    const ok = list.filter((r) => !r.absent && r.marks != null && r.marks >= pass);

    // ৯ম শ্রেণিতে অপ্রযোজ্য কোটার সতর্কতা
    if (c9) {
      const invalidQ = ok.filter((r) => r.q && r.q !== 'ff' && r.q !== 'edu');
      if (invalidQ.length > 0) {
        out.warn.push(
          `${GENDER[g]}: ৯ম শ্রেণিতে ${bn(invalidQ.length)} জন প্রার্থীর অপ্রযোজ্য কোটা (${[...new Set(invalidQ.map((x) => x.q))].join(', ')}) সাধারণ মেধা হিসেবে গণনা করা হয়েছে`
        );
      }
    }

    ok.forEach((r) => {
      r.rank = 1 + ok.filter((o) => o.marks > r.marks || (o.marks === r.marks && o.tb > r.tb)).length;
    });
    ok.sort((a, b) => a.rank - b.rank || (num(a.roll) ?? 0) - (num(b.roll) ?? 0));
    ok.forEach((r) => {
      r.tied = ok.some((o) => o !== r && o.marks === r.marks && o.base === r.base);
    });

    // সব শ্রেণিতেই (৩য়, ৬ষ্ঠ ও ৯ম) বৈধ/উপস্থিত edu আবেদনকারীরা আলাদা অটো-রিজার্ভ (EDU_Auto_Reserve)
    let picked;
    let waitSource = ok;
    if (c9) {
      const res = allotClass9(cfg, g, ok, seats);
      picked = res.picked;
      waitSource = res.meritPool;
    } else {
      const eduReserve = [];
      const meritPool = [];
      ok.forEach((r) => {
        if (String(r.q || '').toLowerCase().trim() === 'edu') {
          eduReserve.push(r);
        } else {
          meritPool.push(r);
        }
      });
      picked = allotLegacy(cfg, g, meritPool, seats);
      eduReserve.forEach((r) => {
        picked.add(r);
        r.via = 'edu';
        r.selectionType = 'EDU_Auto_Reserve';
        r.isReserve = true;
      });
      waitSource = meritPool;
    }

    let w = 0;
    waitSource.forEach((r) => {
      if (picked.has(r)) {
        r.status = 'sel';
      } else if (w < wait) {
        r.status = 'wait';
        r.wr = ++w;
        r.selectionType = 'Waiting';
      } else {
        r.status = 'none';
        r.selectionType = 'Not_Selected';
      }
    });
    // eduReserve candidates are already in picked across all classes
    ok.forEach((r) => {
      if (picked.has(r)) r.status = 'sel';
    });

    list.forEach((r) => {
      if (r.rank == null) {
        r.rank = null;
        r.status = r.absent ? 'absent' : r.marks == null ? 'pending' : 'fail';
        r.selectionType = selectionTypeLabel(r);
      }
    });

    list.sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || (num(a.roll) ?? 0) - (num(b.roll) ?? 0));
    out[g] = list;

    // টাই-সতর্কতা (সমান নম্বরে একজন নির্বাচিত ও আরেকজন না হলে)
    const tieCheck = c9 ? waitSource : ok;
    tieCheck.forEach((r, i) => {
      const n = tieCheck[i + 1];
      if (n && n.rank === r.rank && r.status !== n.status) {
        out.warn.push(`${GENDER[g]}: রোল ${bn(r.roll)} ও ${bn(n.roll)} সমান নম্বর পেয়েছে — নিচের ছকে "কমিটির ক্রম" ঘরে ১, ২ দিন`);
      }
    });
  });

  return out;
}
