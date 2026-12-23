// @ts-nocheck
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Printer, Search, Trash2, Award, AlertCircle, Eye, Download } from 'lucide-react';
import {
  computeMerit,
  bn,
  en,
  num,
  isAbsent,
  isClass9,
  classKey,
  classOf,
  groupOf,
  GENDER,
  CATS,
  SEATS,
  FULL,
  SUBJECTS,
  subMax,
  totalOf,
  QUOTAS,
  allowedQuotas,
  quotaSeats,
  viaLabel,
  selectionTypeLabel,
} from './admissionMerit';

const real = (v) => !!v && !String(v).trim().startsWith('[');
const fmt = (x) => (x == null ? '—' : bn(+(+x).toFixed(2)));
const DEFAULT_CFG = () => ({
  title: 'ভর্তি পরীক্ষার ফলাফল',
  year: '২০২৭',
  cls: '',
  full: '100',
  pass: '',
  tbLabel: '',
  showMarks: true,
  note: '',
});
const bnDate = (iso) => {
  const d = iso ? new Date(iso) : new Date();
  const mon = ['জানুয়ারি','ফেব্রুয়ারি','মার্চ','এপ্রিল','মে','জুন','জুলাই','আগস্ট','সেপ্টেম্বর','অক্টোবর','নভেম্বর','ডিসেম্বর'][d.getMonth()];
  return bn(`${d.getDate()} ${mon}, ${d.getFullYear()}`);
};
const STATUS = {
  sel: 'নির্বাচিত',
  wait: 'অপেক্ষমাণ',
  none: 'নির্বাচিত নন',
  fail: 'পাস নম্বরের নিচে',
  absent: 'অনুপস্থিত',
  pending: 'নম্বর বাকি',
};
const CLASS_FILTERS = [
  ['all', 'সব শ্রেণি'],
  ['3', '৩য় শ্রেণি'],
  ['6', '৬ষ্ঠ শ্রেণি'],
  ['9', '৯ম শ্রেণি'],
];

const selBadgeClass = (selType) => {
  if (selType === 'EDU_Auto_Reserve') return 'bg-purple-100 text-purple-800 border border-purple-200';
  if (selType === 'FF_Quota') return 'bg-blue-100 text-blue-800 border border-blue-200';
  if (selType === 'Merit') return 'bg-emerald-100 text-emerald-800 border border-emerald-200';
  if (String(selType || '').startsWith('Quota_')) return 'bg-indigo-100 text-indigo-800 border border-indigo-200';
  return 'bg-slate-100 text-slate-700 border border-slate-200';
};

/* প্রকাশিত ডেটাকে শ্রেণি/শাখা তালিকায় সাজানো */
export function groupPublished(pub) {
  const g = Object.fromEntries(CATS.map((k) => [k, []]));
  (pub.rows || []).forEach((r) => g[r.g] && g[r.g].push(r));
  CATS.forEach((k) => g[k].sort((a, b) => (a.rank ?? 1e9) - (b.rank ?? 1e9) || (num(a.roll) ?? 0) - (num(b.roll) ?? 0)));
  return g;
}

/* CSV / Excel এক্সপোর্টের জন্য সারি তৈরি (Class, Group, Selection_Type সহ) */
const EXPORT_HEAD = [
  'Class',
  'Group',
  'Selection_Type',
  'রোল',
  'নাম',
  'বাংলা',
  'ইংরেজি',
  'গণিত',
  'মোট নম্বর',
  'মেধাক্রম',
  'অপেক্ষমাণ ক্রম',
  'কোটা',
  'অনুপস্থিত',
  'অবস্থা',
];

function buildExportRows(groups, filterClass = 'all') {
  const cats = CATS.filter((k) => filterClass === 'all' || classKey(k) === filterClass);
  const out = [];
  cats.forEach((k) => {
    (groups[k] || []).forEach((r) => {
      out.push([
        r.cls || classOf(k),
        r.grp || groupOf(k),
        selectionTypeLabel(r),
        r.roll ?? '',
        r.name ?? '',
        r.bn ?? '',
        r.ens ?? '',
        r.math ?? '',
        r.marks ?? '',
        r.rank ?? '',
        r.wr ?? '',
        r.q || r.via || '',
        r.absent || r.status === 'absent' ? 'হ্যাঁ' : 'না',
        STATUS[r.status] || r.status || '',
      ]);
    });
  });
  return out;
}

function downloadCSV(rows, filename) {
  const esc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const csv = '\uFEFF' + [EXPORT_HEAD, ...rows].map((line) => line.map(esc).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* ============================== ছাপার কপি ============================== */
const SHEET_CSS = `
.ars{font-family:'Noto Serif Bengali','Hind Siliguri','Kalpurush',serif;color:#111;background:#fff;font-size:13px;line-height:1.5;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.ars *{box-sizing:border-box}
.ars .hd{display:flex;align-items:center;gap:12px;border-bottom:2px solid #2b3aa8;padding-bottom:8px;margin-bottom:6px}
.ars .hd img{width:64px;height:64px;object-fit:contain}
.ars .hd .c{flex:1;text-align:center}
.ars .hd h2{margin:0;font-size:24px;color:#2b3aa8;font-weight:700;line-height:1.3}
.ars .hd div.s{font-size:12px;color:#333}
.ars .tt{text-align:center;margin:12px 0 4px}
.ars .tt span{display:inline-block;border:1.4px solid #2b3aa8;background:#f4f6ff;color:#2b3aa8;font-weight:700;font-size:17px;border-radius:30px;padding:2px 30px}
.ars .meta{text-align:center;font-size:13px;margin:4px 0 10px}
.ars h3{font-size:14px;margin:14px 0 4px;color:#1b1f33}
.ars h4{font-size:12.5px;margin:8px 0 3px;color:#2b3aa8}
.ars .rbox{border:1px dashed #6b21a8;background:#faf5ff;padding:6px 8px;margin:6px 0 10px;border-radius:6px}
.ars .rbox h4{color:#6b21a8;margin-top:0}
.ars table{border-collapse:collapse;width:100%;margin:2px 0 6px}
.ars th,.ars td{border:1px solid #444;padding:3px 6px;text-align:center;font-size:12.5px;color:#111}
.ars th{background:#eef0fa;font-weight:700}
.ars td.l{text-align:left}
.ars thead{display:table-header-group}
.ars tr{page-break-inside:avoid;break-inside:avoid}
.ars .none{font-size:12px;color:#555;margin:2px 0 8px}
.ars .note{border:1px solid #999;padding:6px 8px;margin-top:10px;font-size:12.5px;white-space:pre-line}
.ars .sg{display:flex;justify-content:flex-end;gap:48px;margin-top:44px;text-align:center;page-break-inside:avoid;break-inside:avoid}
.ars .sg div{min-width:130px}
.ars .sg img{display:block;margin:0 auto -4px;height:40px;max-width:150px;object-fit:contain}
.ars .sg i{display:block;border-top:1px solid #111;margin-bottom:2px}
.ars .sg b{display:block;font-size:12.5px}
.ars .sg small{font-size:11.5px;color:#333}
.ars .dt{font-size:11.5px;color:#444;margin-top:10px}
`;

function ListTable({ rows, cfg, kind, showSelectionType }) {
  const showM = cfg.showMarks !== false;
  if (!rows.length) return <p className="none">—</p>;
  return (
    <table>
      <thead>
        <tr>
          <th style={{ width: 54 }}>{kind === 'wait' ? 'অপেক্ষা ক্রম' : 'মেধাক্রম'}</th>
          <th style={{ width: 64 }}>রোল</th>
          <th>নাম</th>
          {showSelectionType && <th style={{ width: 145 }}>কোটা / নির্বাচনের ধরন</th>}
          {showM && <th style={{ width: 80 }}>প্রাপ্ত নম্বর</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.roll + '-' + i}>
            <td>{bn(kind === 'wait' ? r.wr : r.rank)}</td>
            <td>{bn(r.roll)}</td>
            <td className="l">
              {r.name || '—'}
              {!showSelectionType && r.via ? <small> ({viaLabel(r.via)})</small> : null}
            </td>
            {showSelectionType && <td>{isClass9(r.g) ? selectionTypeLabel(r) : r.via ? viaLabel(r.via) : 'মেধা তালিকা'}</td>}
            {showM && <td>{fmt(r.marks)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function AdmissionSheet({ cfg, groups, settings, sign, publishedAt, filterClass = 'all' }) {
  const s = settings || {};
  const sg = sign || {};
  const seats = Object.fromEntries(CATS.map((k) => [k, num(cfg['seats' + k]) ?? SEATS[k]]));
  const head = sg.head || (real(s.headmasterNameBn) ? s.headmasterNameBn : '');
  const asst = sg.asst || (real(s.asstNameBn) ? s.asstNameBn : '');
  const catsToShow = CATS.filter((k) => filterClass === 'all' || classKey(k) === filterClass);
  return (
    <div className="ars">
      <style>{SHEET_CSS}</style>
      <div className="hd">
        {s.logoUrl ? <img src={s.logoUrl} alt="" /> : <span style={{ width: 64 }} />}
        <div className="c">
          <h2>{s.schoolNameBn}</h2>
          {real(s.taglineBn) && <div className="s">{s.taglineBn}</div>}
          {real(s.addressBn) && <div className="s">{s.addressBn}</div>}
        </div>
        <span style={{ width: 64 }} />
      </div>
      <div className="tt"><span>{cfg.title || 'ভর্তি পরীক্ষার ফলাফল'}</span></div>
      <div className="meta">
        {real(cfg.year) && <>শিক্ষাবর্ষ: <b>{cfg.year}</b></>}
        {real(cfg.cls) && <> &nbsp;|&nbsp; ভর্তিচ্ছু শ্রেণি: <b>{cfg.cls}</b></>}
      </div>
      {catsToShow.map((g) => {
        const gRows = groups[g] || [];
        if (!gRows.length) return null;
        if (isClass9(g)) {
          const meritSel = gRows.filter((r) => r.status === 'sel' && selectionTypeLabel(r) === 'Merit');
          const ffSel = gRows.filter((r) => r.status === 'sel' && selectionTypeLabel(r) === 'FF_Quota');
          const eduSel = gRows.filter((r) => r.status === 'sel' && selectionTypeLabel(r) === 'EDU_Auto_Reserve');
          const wait = gRows.filter((r) => r.status === 'wait');
          return (
            <div key={g}>
              <h3>{GENDER[g]} — মূল মেধা তালিকা (আসন: {bn(seats[g])}টি, নির্বাচিত: {bn(meritSel.length)} জন)</h3>
              <ListTable rows={meritSel} cfg={cfg} kind="sel" showSelectionType />
              <h4>{GENDER[g]} — মুক্তিযোদ্ধা কোটা (FF_Quota, সর্বোচ্চ ১ জন, নির্বাচিত: {bn(ffSel.length)} জন)</h4>
              {ffSel.length > 0 ? (
                <ListTable rows={ffSel} cfg={cfg} kind="sel" showSelectionType />
              ) : (
                <p className="none">যোগ্য প্রার্থী নেই (০)</p>
              )}
              {eduSel.length > 0 && (
                <div className="rbox">
                  <h4>{GENDER[g]} — শিক্ষা মন্ত্রণালয় কোটা অটো-রিজার্ভ (EDU_Auto_Reserve, {bn(eduSel.length)} জন — মূল আসনের বাইরে)</h4>
                  <ListTable rows={eduSel} cfg={cfg} kind="sel" showSelectionType />
                </div>
              )}
              {wait.length > 0 && (
                <>
                  <h3>{GENDER[g]} — অপেক্ষমাণ তালিকা</h3>
                  <ListTable rows={wait} cfg={cfg} kind="wait" />
                </>
              )}
            </div>
          );
        }
        const sel = gRows.filter((r) => r.status === 'sel' && selectionTypeLabel(r) !== 'EDU_Auto_Reserve');
        const eduSel = gRows.filter((r) => r.status === 'sel' && selectionTypeLabel(r) === 'EDU_Auto_Reserve');
        const wait = gRows.filter((r) => r.status === 'wait');
        return (
          <div key={g}>
            <h3>{GENDER[g]} — নির্বাচিত শিক্ষার্থী (আসন: {bn(seats[g])}টি, নির্বাচিত: {bn(sel.length)} জন)</h3>
            <ListTable rows={sel} cfg={cfg} kind="sel" showSelectionType />
            {eduSel.length > 0 && (
              <div className="rbox">
                <h4>{GENDER[g]} — শিক্ষা মন্ত্রণালয় কোটা অটো-রিজার্ভ (EDU_Auto_Reserve, {bn(eduSel.length)} জন — মূল আসনের বাইরে)</h4>
                <ListTable rows={eduSel} cfg={cfg} kind="sel" showSelectionType />
              </div>
            )}
            {wait.length > 0 && (
              <>
                <h3>{GENDER[g]} — অপেক্ষমাণ তালিকা</h3>
                <ListTable rows={wait} cfg={cfg} kind="wait" />
              </>
            )}
          </div>
        );
      })}
      {real(cfg.note) && <div className="note">{cfg.note}</div>}
      <div className="dt">প্রকাশের তারিখ: {bnDate(publishedAt)}</div>
      <div className="sg">
        {[['সহকারী প্রধান শিক্ষক', asst, sg.asstSig], ['প্রধান শিক্ষক', head, sg.headSig]].map(([t, n, im]) => (
          <div key={t}>
            {im && /^data:image\//.test(im) ? <img src={im} alt="" /> : <div style={{ height: 36 }} />}
            <i />
            <b>{t}</b>
            {n && <small>{n}</small>}
          </div>
        ))}
      </div>
    </div>
  );
}

/* প্রিন্ট ডায়ালগের জন্য */
function PrintPortal({ children, onDone }) {
  useEffect(() => {
    document.body.classList.add('printing-notice');
    const done = () => onDone();
    window.addEventListener('afterprint', done);
    const t = setTimeout(() => window.print(), 350);
    return () => {
      clearTimeout(t);
      window.removeEventListener('afterprint', done);
      document.body.classList.remove('printing-notice');
    };
  }, []);
  return createPortal(<div id="notice-print-root">{children}</div>, document.body);
}

/* ============================== পাবলিক পাতা ============================== */
export function AdmissionResultPage({ lang, data, settings, sign }) {
  const [roll, setRoll] = useState('');
  const [hits, setHits] = useState(null);
  const [printing, setPrinting] = useState(false);
  const [classFilter, setClassFilter] = useState('all');

  if (!data || !data.rows) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center text-slate-600">
        <Award className="w-10 h-10 mx-auto text-slate-400 mb-3" />
        <p className="font-semibold">ভর্তি পরীক্ষার ফলাফল এখনো প্রকাশিত হয়নি।</p>
      </div>
    );
  }
  const cfg = data.cfg || {};
  const groups = groupPublished(data);
  const search = (e) => {
    e.preventDefault();
    const q = en(roll).trim();
    setHits(q ? data.rows.filter((r) => String(en(r.roll)).trim() === q) : null);
  };
  const tone = {
    sel: 'bg-emerald-50 border-emerald-300 text-emerald-900',
    wait: 'bg-amber-50 border-amber-300 text-amber-900',
    none: 'bg-slate-50 border-slate-300 text-slate-800',
    fail: 'bg-slate-50 border-slate-300 text-slate-800',
    absent: 'bg-slate-50 border-slate-300 text-slate-800',
  };
  return (
    <div>
      <div className="bg-gradient-to-r from-[#0F2942] to-[#173E63] text-white py-10 px-4">
        <div className="max-w-5xl mx-auto flex items-center gap-4">
          <div className="p-3.5 rounded-2xl bg-white/10 text-emerald-400"><Award className="w-7 h-7" /></div>
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold">{cfg.title || 'ভর্তি পরীক্ষার ফলাফল'}</h2>
            <p className="text-sm text-emerald-300 mt-1">
              {real(cfg.year) && <>শিক্ষাবর্ষ {cfg.year}</>}{real(cfg.cls) && <> • ভর্তিচ্ছু শ্রেণি {cfg.cls}</>}
            </p>
          </div>
        </div>
      </div>
      <div className="max-w-5xl mx-auto px-4 py-10 space-y-6">
        <form onSubmit={search} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-bold text-slate-700 mb-1.5">আপনার রোল নম্বর লিখুন</label>
            <input value={roll} onChange={(e) => setRoll(e.target.value)} inputMode="numeric" placeholder="যেমন: ১০৫" className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600" />
          </div>
          <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6 py-2.5 rounded-xl flex items-center gap-2"><Search className="w-4 h-4" />ফলাফল দেখুন</button>
          <button type="button" onClick={() => setPrinting(true)} className="bg-[#0F2942] text-white font-semibold px-5 py-2.5 rounded-xl flex items-center gap-2"><Printer className="w-4 h-4" />তালিকা প্রিন্ট</button>
        </form>

        <div className="flex flex-wrap gap-2">
          {CLASS_FILTERS.map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setClassFilter(k)}
              className={`px-4 py-2 rounded-xl text-xs font-bold ${classFilter === k ? 'bg-[#0F2942] text-white' : 'bg-slate-100 text-slate-700'}`}
            >
              {l}
            </button>
          ))}
        </div>

        {hits && hits.length === 0 && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 text-rose-800 text-center">
            <AlertCircle className="w-7 h-7 mx-auto mb-1" />
            <p className="font-bold">এই রোল নম্বরে কোনো ফলাফল পাওয়া যায়নি।</p>
            <p className="text-xs mt-1">রোল নম্বরটি আবার মিলিয়ে দেখুন।</p>
          </div>
        )}
        {hits && hits.map((r, i) => {
          const stLabel = selectionTypeLabel(r);
          return (
            <div key={i} className={`rounded-2xl border-2 p-6 ${stLabel === 'EDU_Auto_Reserve' ? 'bg-purple-50 border-purple-300 text-purple-950' : tone[r.status] || tone.none}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs opacity-70">পরীক্ষার্থী</p>
                  <p className="text-xl font-extrabold">{r.name || '—'}</p>
                  {r.status === 'sel' && (
                    <span className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${selBadgeClass(stLabel)}`}>
                      {isClass9(r.g) ? stLabel : r.via ? `${viaLabel(r.via)}য় নির্বাচিত` : 'মেধা তালিকা'}
                    </span>
                  )}
                  <p className="text-sm mt-1">রোল: {bn(r.roll)} • {GENDER[r.g]}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs opacity-70">ফলাফল</p>
                  <p className="text-2xl font-extrabold">{STATUS[r.status]}</p>
                  {r.rank != null && r.status === 'wait' && <p className="text-sm">অপেক্ষমাণ ক্রম: {bn(r.wr)}</p>}
                  {r.rank != null && r.status === 'sel' && <p className="text-sm">{GENDER[r.g]}য় মেধাক্রম: {bn(r.rank)}</p>}
                  {cfg.showMarks !== false && r.marks != null && <p className="text-sm">প্রাপ্ত নম্বর: {fmt(r.marks)}{` / ${bn(FULL[r.g])}`}</p>}
                </div>
              </div>
              {r.status === 'sel' && real(cfg.note) && <p className="text-sm mt-3 whitespace-pre-line border-t border-emerald-200 pt-3">{cfg.note}</p>}
            </div>
          );
        })}

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-8 overflow-x-auto">
          <AdmissionSheet cfg={cfg} groups={groups} settings={settings} sign={sign} publishedAt={data.publishedAt} filterClass={classFilter} />
        </div>
      </div>
      {printing && (
        <PrintPortal onDone={() => setPrinting(false)}>
          <AdmissionSheet cfg={cfg} groups={groups} settings={settings} sign={sign} publishedAt={data.publishedAt} filterClass={classFilter} />
        </PrintPortal>
      )}
    </div>
  );
}

/* ============================== অ্যাডমিন অংশ ============================== */
const XL_SRC = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
const loadXL = () => new Promise((ok, no) => {
  if (window.XLSX) return ok(window.XLSX);
  const t = document.createElement('script');
  t.src = XL_SRC;
  t.onload = () => ok(window.XLSX);
  t.onerror = () => { t.remove(); no(new Error('ইন্টারনেট সংযোগ দেখুন')); };
  document.head.appendChild(t);
});
const XL_HEAD = ['রোল', 'নাম', 'বাংলা', 'ইংরেজি', 'গণিত', 'কোটা', 'অনুপস্থিত'];

/* খাতার মতো নম্বর তোলার ছক */
function EntryGrid({ cat, onSave }) {
  const blank = () => Array.from({ length: 10 }, () => ({}));
  const [all, setAll] = useState({});
  const [msg, setMsg] = useState('');
  const list = all[cat] || blank();
  const max = subMax(cat);
  const quotasForCat = allowedQuotas(cat);
  const set = (i, k, v) => setAll({ ...all, [cat]: list.map((r, j) => (j === i ? { ...r, [k]: v } : r)) });
  const filled = (r) => ['roll', 'name', 'bn', 'ens', 'math'].some((k) => String(r[k] || '').trim()) || r.q || r.absent;
  const valid = (r) =>
    r.q !== '?' &&
    /^\d+$/.test(en(r.roll || '').trim()) &&
    (r.absent || SUBJECTS.every(([k]) => num(r[k]) != null && num(r[k]) >= 0 && num(r[k]) <= max[k]));
  const next = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const boxes = Array.from(e.target.closest('table').querySelectorAll('input[data-e]:not(:disabled)'));
    const n = boxes[boxes.indexOf(e.target) + 1];
    if (n) n.focus();
  };
  const save = () => {
    const good = list.filter((r) => filled(r) && valid(r));
    const bad = list.filter((r) => filled(r) && !valid(r));
    if (good.length) {
      onSave(
        good.map((r) => ({
          roll: en(r.roll).trim(),
          name: (r.name || '').trim(),
          g: cat,
          bn: r.absent ? '' : r.bn,
          ens: r.absent ? '' : r.ens,
          math: r.absent ? '' : r.math,
          q: r.q || '',
          absent: isAbsent(r.absent),
        }))
      );
    }
    setAll({ ...all, [cat]: bad.length ? bad : blank() });
    setMsg(`${bn(good.length)}টি যোগ হয়েছে` + (bad.length ? `; ${bn(bad.length)}টি লাল সারিতে রোল বা নম্বর ঠিক করুন` : ''));
  };
  const template = async () => {
    try {
      const X = await loadXL();
      const wb = X.utils.book_new();
      const ws = X.utils.aoa_to_sheet([XL_HEAD]);
      ws['!cols'] = [10, 28, 10, 10, 10, 30, 12].map((wch) => ({ wch }));
      X.utils.book_append_sheet(wb, ws, 'নম্বর');
      X.utils.book_append_sheet(
        wb,
        X.utils.aoa_to_sheet([['কোটার ঘরে যেকোনো একটি লিখুন (সাধারণ হলে ফাঁকা)'], ...quotasForCat.map(([c, l]) => [c, l])]),
        'কোটার তালিকা'
      );
      X.writeFile(wb, `admission-${cat}.xlsx`);
    } catch (e) { setMsg('নমুনা নামানো যায়নি: ' + e.message); }
  };
  const upload = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setMsg(`${file.name} পড়া হচ্ছে…`);
    try {
      const X = await loadXL();
      const wb = X.read(await file.arrayBuffer(), { type: 'array' });
      const data = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
      const head = (data[0] || []).map((h) => String(h).trim());
      const at = XL_HEAD.map((h) => head.findIndex((x) => x.startsWith(h)));
      if ([0, 2, 3, 4].some((i) => at[i] < 0)) return setMsg('প্রথম সারিতে রোল, বাংলা, ইংরেজি, গণিত শিরোনাম থাকতে হবে (নমুনা ফাইল ব্যবহার করুন)');
      const rows = data.slice(1).map((line) => {
        const v = at.map((i) => (i < 0 ? '' : String(line[i]).trim()));
        const word = v[5];
        const hit = quotasForCat.find(([c, l]) => c === word.toLowerCase() || l === word);
        const q = !word || word === 'সাধারণ' ? '' : hit ? hit[0] : '?';
        return { roll: v[0], name: v[1], bn: v[2], ens: v[3], math: v[4], q, absent: isAbsent(v[6]) };
      }).filter(filled);
      if (!rows.length) return setMsg('ফাইলে কোনো তথ্য পাওয়া যায়নি');
      setAll({ ...all, [cat]: rows });
      setMsg(`${bn(rows.length)}টি সারি ছকে এসেছে। মিলিয়ে দেখে "সব যোগ করুন" চাপুন`);
    } catch (err) { setMsg('ফাইল পড়া যায়নি: ' + err.message); }
  };
  const box = 'border border-slate-300 rounded-md px-2 py-1.5 text-sm';
  const cell = (r, i, k, cls, off) => (
    <td className="p-1"><input data-e className={`${box} ${cls}`} inputMode={k === 'name' ? 'text' : 'decimal'} disabled={off} value={r[k] || ''} onChange={(e) => set(i, k, e.target.value)} onKeyDown={next} /></td>
  );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={template} className="bg-slate-100 text-slate-700 text-sm font-bold px-4 py-2.5 rounded-xl">নমুনা Excel নামান</button>
        <label className="bg-[#0F2942] text-white text-sm font-bold px-4 py-2.5 rounded-xl cursor-pointer">Excel ফাইল তুলুন<input type="file" className="hidden" onChange={upload} /></label>
        {msg && <p role="status" className="w-full text-sm font-bold text-[#0F2942] bg-amber-100 rounded-lg px-3 py-2">{msg}</p>}
      </div>
      <div className="overflow-x-auto">
        <table className="text-xs text-left">
          <thead className="bg-slate-100">
            <tr><th className="p-2">রোল</th><th className="p-2">নাম (ঐচ্ছিক)</th>{SUBJECTS.map(([k, l]) => <th key={k} className="p-2">{l} ({bn(max[k])})</th>)}<th className="p-2">কোটা</th><th className="p-2">অনুপস্থিত</th></tr>
          </thead>
          <tbody>
            {list.map((r, i) => (
              <tr key={i} className={filled(r) && !valid(r) && (msg || r.q === '?') ? 'bg-rose-50' : ''}>
                {cell(r, i, 'roll', 'w-20')}
                {cell(r, i, 'name', 'w-40')}
                {SUBJECTS.map(([k]) => <React.Fragment key={k}>{cell(r, i, k, 'w-16', r.absent)}</React.Fragment>)}
                <td className="p-1">
                  <select className={box} value={r.q || ''} onChange={(e) => set(i, 'q', e.target.value)}>
                    <option value="">সাধারণ</option>
                    {r.q === '?' && <option value="?">অচেনা/অপ্রযোজ্য কোটা, বাছুন</option>}
                    {quotasForCat.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
                  </select>
                </td>
                <td className="p-1 text-center"><input type="checkbox" checked={!!r.absent} onChange={(e) => set(i, 'absent', e.target.checked)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={save} className="bg-emerald-600 text-white text-sm font-bold px-6 py-2.5 rounded-xl">সব যোগ করুন</button>
        <button type="button" onClick={() => setAll({ ...all, [cat]: [...list, ...blank()] })} className="bg-slate-100 text-slate-700 text-sm font-bold px-4 py-2.5 rounded-xl">আরও ১০টি সারি</button>
      </div>
    </div>
  );
}

export function AdminAdmissionResult({ lang, siteData, setSiteData, showToast, sign }) {
  const draft = siteData.admissionDraft || { cfg: DEFAULT_CFG(), rows: [] };
  const cfg = { ...DEFAULT_CFG(), ...(draft.cfg || {}) };
  const rows = draft.rows || [];
  const pub = siteData.admissionResult || null;
  const settings = siteData.settings;
  const setDraft = (fn) =>
    setSiteData((p) => {
      const cur = p.admissionDraft || { cfg: DEFAULT_CFG(), rows: [] };
      return { ...p, admissionDraft: fn({ cfg: { ...DEFAULT_CFG(), ...(cur.cfg || {}) }, rows: cur.rows || [] }) };
    });
  const setCfg = (k, v) => setDraft((d) => ({ ...d, cfg: { ...d.cfg, [k]: v } }));

  const [qg, setQg] = useState('3B');
  const [classFilter, setClassFilter] = useState('all');
  const [printing, setPrinting] = useState(false);
  const [view, setView] = useState('3B');

  const merit = useMemo(() => computeMerit(cfg, rows), [JSON.stringify(cfg), JSON.stringify(rows)]);

  const visibleCats = useMemo(
    () => CATS.filter((k) => classFilter === 'all' || classKey(k) === classFilter),
    [classFilter]
  );

  useEffect(() => {
    if (!visibleCats.includes(view) && visibleCats.length) {
      setView(visibleCats[0]);
    }
  }, [classFilter]);

  const upsert = (list, rec) => {
    const k = en(rec.roll).trim();
    const i = list.findIndex((r) => r.g === rec.g && en(r.roll).trim() === k);
    if (i >= 0) return list.map((r, j) => (j === i ? { ...r, ...rec, name: rec.name || r.name } : r));
    return [...list, { id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...rec }];
  };

  const upd = (id, k, v) => setDraft((d) => ({ ...d, rows: d.rows.map((r) => (r.id === id ? { ...r, [k]: v } : r)) }));
  const del = (id) => setDraft((d) => ({ ...d, rows: d.rows.filter((r) => r.id !== id) }));
  const clearAll = () => {
    if (window.confirm('খসড়ার সব সারি মুছবেন? (প্রকাশিত ফলাফল বদলাবে না)')) setDraft((d) => ({ ...d, rows: [] }));
  };

  const buildPublished = () => {
    const r = computeMerit(cfg, rows);
    return {
      cfg: { ...cfg },
      rows: CATS.flatMap((k) => r[k])
        .filter((x) => x.status !== 'pending')
        .map((x) => ({
          roll: x.roll,
          name: x.name,
          g: x.g,
          cls: x.cls || classOf(x.g),
          grp: x.grp || groupOf(x.g),
          bn: x.bn ?? '',
          ens: x.ens ?? '',
          math: x.math ?? '',
          marks: x.marks,
          tb: x.tb || 0,
          wr: x.wr || null,
          rank: x.rank,
          status: x.status,
          via: x.via || '',
          q: x.q || '',
          selectionType: x.selectionType || selectionTypeLabel(x),
          isReserve: !!x.isReserve,
          absent: !!x.absent,
        })),
      publishedAt: new Date().toISOString(),
    };
  };

  const publish = () => {
    if (!rows.length) return showToast('আগে নম্বর এন্ট্রি করুন', 'error');
    const pend = CATS.flatMap((k) => merit[k]).filter((x) => x.status === 'pending').length;
    const msg = `ফলাফল ওয়েবসাইটে প্রকাশ হবে এবং সবাই দেখতে পাবে।${merit.warn.length ? '\n\n⚠ সতর্কতা:\n' + merit.warn.join('\n') : ''}${pend ? `\n\n${bn(pend)} জনের নম্বর বাকি — তারা প্রকাশে যাবে না।` : ''}\n\nপ্রকাশ করবেন?`;
    if (!window.confirm(msg)) return;
    setSiteData((p) => ({ ...p, admissionResult: buildPublished() }));
    showToast('ভর্তি ফলাফল প্রকাশিত হয়েছে। কয়েক সেকেন্ডে ক্লাউডে সংরক্ষিত হবে।');
  };
  const unpublish = () => {
    if (!window.confirm('ওয়েবসাইট থেকে ভর্তি ফলাফল সরিয়ে নেবেন? (খসড়া থাকবে)')) return;
    setSiteData((p) => ({ ...p, admissionResult: null }));
    showToast('প্রকাশ বন্ধ করা হয়েছে');
  };
  const loadPublished = () => {
    if (!pub) return;
    if (rows.length && !window.confirm('এখনকার খসড়া মুছে প্রকাশিত ফলাফল থেকে খসড়া বানাবেন?')) return;
    setSiteData((p) => ({
      ...p,
      admissionDraft: {
        cfg: { ...DEFAULT_CFG(), ...pub.cfg },
        rows: (pub.rows || []).map(
          (r, i) =>
            rows.find((x) => x.g === r.g && en(x.roll).trim() === String(r.roll)) || {
              id: 'p' + i + Date.now().toString(36),
              roll: r.roll,
              name: r.name,
              g: r.g,
              bn: r.bn ?? '',
              ens: r.ens ?? '',
              math: r.math ?? '',
              marks: r.marks == null ? '' : String(r.marks),
              tb: r.tb ? String(r.tb) : '',
              q: r.q || r.via || '',
              absent: r.status === 'absent' || isAbsent(r.absent),
            }
        ),
      },
    }));
    showToast('প্রকাশিত ফলাফল খসড়ায় আনা হয়েছে');
  };

  const exportCSV = () => {
    const expRows = buildExportRows(merit, classFilter);
    if (!expRows.length) return showToast('এক্সপোর্ট করার মতো কোনো তথ্য নেই', 'error');
    downloadCSV(expRows, `admission-result-${classFilter}.csv`);
    showToast('CSV ফাইল ডাউনলোড হয়েছে');
  };

  const exportExcel = async () => {
    const expRows = buildExportRows(merit, classFilter);
    if (!expRows.length) return showToast('এক্সপোর্ট করার মতো কোনো তথ্য নেই', 'error');
    try {
      const X = await loadXL();
      const wb = X.utils.book_new();
      const ws = X.utils.aoa_to_sheet([EXPORT_HEAD, ...expRows]);
      ws['!cols'] = [12, 16, 18, 10, 24, 8, 8, 8, 10, 10, 12, 10, 10, 14].map((wch) => ({ wch }));
      X.utils.book_append_sheet(wb, ws, 'Result');
      X.writeFile(wb, `admission-result-${classFilter}.xlsx`);
      showToast('Excel ফাইল ডাউনলোড হয়েছে');
    } catch (e) {
      showToast('Excel নামানো যায়নি: ' + e.message, 'error');
    }
  };

  const previewGroups = merit;
  const inp = 'border border-slate-300 rounded-xl px-3 py-2 text-sm w-full';
  const lab = 'block text-xs font-bold text-slate-700 mb-1';
  const cnt = (g, st) => merit[g].filter((x) => x.status === st).length;
  const cntType = (g, stType) => merit[g].filter((x) => x.status === 'sel' && selectionTypeLabel(x) === stType).length;
  const list = merit[view] || [];
  const sorted = rows.filter((r) => r.g === view);
  const viewIs9 = isClass9(view);
  const viewEduList = list.filter((x) => x.status === 'sel' && selectionTypeLabel(x) === 'EDU_Auto_Reserve');

  return (
    <div className="space-y-6">
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900">
        খসড়া শুধু এই ব্রাউজারে থাকে; <b>"ওয়েবসাইটে প্রকাশ করুন"</b> চাপলে ফলাফল ক্লাউডে যায় এবং সবাই দেখতে পায়। অন্য কম্পিউটারে কাজ চালাতে চাইলে সেখানে "প্রকাশিত ফলাফল থেকে খসড়া আনুন" চাপুন।
        {pub && <span className="block mt-1 font-semibold text-emerald-800">✓ এখন প্রকাশিত আছে ({bnDate(pub.publishedAt)})</span>}
      </div>

      <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
        <h3 className="font-bold text-lg text-[#0F2942]">১) পরীক্ষার তথ্য ও আসন সংখ্যা</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2"><label className={lab}>ফলাফলের শিরোনাম</label><input className={inp} value={cfg.title} onChange={(e) => setCfg('title', e.target.value)} /></div>
          <div><label className={lab}>শিক্ষাবর্ষ</label><input className={inp} value={cfg.year} onChange={(e) => setCfg('year', e.target.value)} /></div>
          <div><label className={lab}>ভর্তিচ্ছু শ্রেণি</label><input className={inp} placeholder="যেমন: ষষ্ঠ" value={cfg.cls} onChange={(e) => setCfg('cls', e.target.value)} /></div>
          <div><label className={lab}>ন্যূনতম পাস, শতকরা (ফাঁকা = নেই)</label><input className={inp} inputMode="decimal" value={cfg.pass} onChange={(e) => setCfg('pass', e.target.value)} /></div>
          {CATS.map((k) => (
            <div key={k}><label className={lab}>{GENDER[k]}: আসন / অপেক্ষমাণ</label><div className="flex gap-2"><input className={inp} inputMode="numeric" placeholder={bn(SEATS[k])} value={cfg['seats' + k] || ''} onChange={(e) => setCfg('seats' + k, e.target.value)} /><input className={inp} inputMode="numeric" placeholder={bn(num(cfg['seats' + k]) ?? SEATS[k])} value={cfg['wait' + k] || ''} onChange={(e) => setCfg('wait' + k, e.target.value)} /></div></div>
          ))}
          <details className="sm:col-span-3">
            <summary className="text-sm font-bold cursor-pointer">কোটা আসন (সব শ্রেণিতে EDU অটো-রিজার্ভ | ৩য়/৬ষ্ঠ: অন্য কোটা নীতিমালার হারে | ৯ম: শুধু FF সর্বোচ্চ ১)</summary>
            {CATS.map((g) => (
              <div key={g} className="mt-2">
                <p className="text-xs font-bold">{GENDER[g]}</p>
                {isClass9(g) ? (
                  <p className="text-[11px] text-slate-600 mt-1">
                    ৯ম শ্রেণিতে <b>Merit</b> (শীর্ষ {bn(num(cfg['seats' + g]) ?? SEATS[g])} জন), <b>FF_Quota</b> (সর্বোচ্চ ১ জন, মেধায় নির্বাচিতদের বাদে), এবং <b>EDU_Auto_Reserve</b> (সব বৈধ/উপস্থিত প্রার্থী অটো-রিজার্ভ) কার্যকর। অন্য কোটা নিষ্ক্রিয়।
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {allowedQuotas(g).filter(([c]) => c !== 'edu').map(([c, l]) => (
                      <label key={c} className="text-[11px]">
                        {l}
                        <input
                          className={inp}
                          inputMode="numeric"
                          placeholder={bn(quotaSeats({}, c, g, num(cfg['seats' + g]) ?? SEATS[g]))}
                          value={cfg['q' + c + g] || ''}
                          onChange={(e) => setCfg('q' + c + g, e.target.value)}
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </details>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 mt-5"><input type="checkbox" checked={cfg.showMarks !== false} onChange={(e) => setCfg('showMarks', e.target.checked)} /> ওয়েবসাইট ও প্রিন্টে নম্বর দেখাবে</label>
        </div>
        <div><label className={lab}>নির্বাচিতদের জন্য নির্দেশনা (ফলাফলের নিচে ছাপা হবে, ঐচ্ছিক)</label><textarea rows="3" className={inp} placeholder="যেমন: নির্বাচিত শিক্ষার্থীদের আগামী ... তারিখের মধ্যে প্রয়োজনীয় কাগজপত্রসহ ভর্তি হতে হবে।" value={cfg.note} onChange={(e) => setCfg('note', e.target.value)} /></div>
      </div>

      <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
        <h3 className="font-bold text-lg text-[#0F2942]">২) নম্বর এন্ট্রি (টপশিট দেখে)</h3>
        <div className="flex flex-wrap gap-2">
          {CATS.map((g) => (
            <button key={g} type="button" onClick={() => setQg(g)} className={`px-5 py-2 rounded-xl text-sm font-bold ${qg === g ? 'bg-[#0F2942] text-white' : 'bg-slate-100 text-slate-700'}`}>{GENDER[g]}</button>
          ))}
        </div>
        <EntryGrid cat={qg} onSave={(recs) => setDraft((d) => ({ ...d, rows: recs.reduce(upsert, d.rows) }))} />
      </div>

      <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-bold text-lg text-[#0F2942]">৩) মেধাক্রম (স্বয়ংক্রিয়) ও সম্পাদনা</h3>
          <div className="flex flex-wrap gap-1.5">
            {CLASS_FILTERS.map(([k, l]) => (
              <button key={k} type="button" onClick={() => setClassFilter(k)} className={`px-3 py-1 rounded-lg text-xs font-bold ${classFilter === k ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'}`}>{l}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {visibleCats.map((g) => (
            <button key={g} type="button" onClick={() => setView(g)} className={`px-4 py-1.5 rounded-xl text-xs font-bold ${view === g ? 'bg-[#0F2942] text-white' : 'bg-slate-100 text-slate-700'}`}>{GENDER[g]} ({bn(merit[g].length)})</button>
          ))}
        </div>

        {viewIs9 ? (
          <div className="flex flex-wrap gap-2 text-xs font-bold">
            <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
              Merit: {bn(cntType(view, 'Merit'))}/{bn(num(cfg['seats' + view]) ?? SEATS[view])}
            </span>
            <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-800">
              FF_Quota (max 1): {bn(cntType(view, 'FF_Quota'))}/১
            </span>
            <span className="px-3 py-1 rounded-full bg-purple-100 text-purple-800">
              EDU_Auto_Reserve: {bn(cntType(view, 'EDU_Auto_Reserve'))}
            </span>
            <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800">
              অপেক্ষমাণ: {bn(cnt(view, 'wait'))}
            </span>
          </div>
        ) : (
          <p className="text-xs text-slate-600">
            {visibleCats.map((g) => `${GENDER[g]}: নির্বাচিত ${bn(cnt(g, 'sel') - cntType(g, 'EDU_Auto_Reserve'))}/${bn(num(cfg['seats' + g]) ?? SEATS[g])}, EDU_Auto_Reserve: ${bn(cntType(g, 'EDU_Auto_Reserve'))}, অপেক্ষমাণ ${bn(cnt(g, 'wait'))}`).join('  |  ')}
          </p>
        )}

        {merit.warn.length > 0 && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800 space-y-1">
            {merit.warn.map((w, i) => <p key={i} className="flex gap-1.5"><AlertCircle className="w-4 h-4 shrink-0" />{w}</p>)}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-2">মেধাক্রম</th>
                <th className="p-2">রোল</th>
                <th className="p-2">নাম</th>
                <th className="p-2">বাংলা · ইংরেজি · গণিত · মোট / কোটা</th>
                <th className="p-2">অনুপস্থিত</th>
                <th className="p-2">অবস্থা / ধরন</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.length === 0 ? (
                <tr><td colSpan="7" className="p-6 text-center text-slate-500">এই শাখায় এখনো কেউ নেই</td></tr>
              ) : (
                list.map((m) => {
                  const r = sorted.find((x) => x.id === m.id) || {};
                  const stType = selectionTypeLabel(m);
                  const rowQuotas = allowedQuotas(r.g || view);
                  const rowQInvalid = r.q && !rowQuotas.some(([c]) => c === r.q);
                  return (
                    <tr key={m.id} className={stType === 'EDU_Auto_Reserve' ? 'bg-purple-50/70' : m.status === 'sel' ? 'bg-emerald-50/60' : m.status === 'wait' ? 'bg-amber-50/60' : ''}>
                      <td className="p-2 font-bold">{m.rank != null ? bn(m.rank) : '—'}</td>
                      <td className="p-2"><input className="w-20 border border-slate-300 rounded-lg px-2 py-1" value={r.roll ?? ''} onChange={(e) => upd(m.id, 'roll', e.target.value)} /></td>
                      <td className="p-2"><input className="w-40 border border-slate-300 rounded-lg px-2 py-1" value={r.name ?? ''} onChange={(e) => upd(m.id, 'name', e.target.value)} /></td>
                      <td className="p-2 whitespace-nowrap">
                        {SUBJECTS.map(([k, l]) => (
                          <input
                            key={k}
                            title={l}
                            placeholder={l}
                            className="w-14 border border-slate-300 rounded-lg px-1 py-1 mr-1"
                            inputMode="decimal"
                            disabled={!!r.absent}
                            value={r[k] ?? ''}
                            onChange={(e) => { const v = num(e.target.value); if (v == null || v <= subMax(r.g)[k]) upd(m.id, k, e.target.value); }}
                          />
                        ))}
                        <b>{m.marks != null ? bn(m.marks) : ''}</b>
                        <select className="block mt-1 border border-slate-300 rounded-lg px-1 py-1" value={r.q || ''} onChange={(e) => upd(m.id, 'q', e.target.value)}>
                          <option value="">সাধারণ</option>
                          {rowQInvalid && <option value={r.q}>{r.q} (৯ম শ্রেণিতে অপ্রযোজ্য)</option>}
                          {rowQuotas.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
                        </select>
                      </td>
                      <td className="p-2"><input type="checkbox" checked={isAbsent(r.absent)} onChange={(e) => upd(m.id, 'absent', e.target.checked)} /></td>
                      <td className="p-2 font-semibold">
                        <span>{STATUS[m.status]}</span>
                        {m.status === 'sel' && (
                          <span className={`block w-fit mt-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${selBadgeClass(stType)}`}>
                            {stType === 'EDU_Auto_Reserve' ? 'EDU_Auto_Reserve' : isClass9(view) ? stType : m.via ? viaLabel(m.via) : 'Merit'}
                          </span>
                        )}
                        {(m.tied || r.cm) ? (
                          <label className="block text-[11px] text-rose-700 mt-1">
                            কমিটির ক্রম
                            <input className="block w-16 border border-rose-300 rounded-lg px-2 py-1" inputMode="numeric" value={r.cm || ''} onChange={(e) => upd(m.id, 'cm', en(e.target.value))} />
                          </label>
                        ) : null}
                      </td>
                      <td className="p-2 whitespace-nowrap">
                        <select className="border border-slate-300 rounded-lg px-1 py-1 mr-2" value={r.g} onChange={(e) => upd(m.id, 'g', e.target.value)}>
                          {CATS.map((c) => <option key={c} value={c}>{GENDER[c]}</option>)}
                        </select>
                        <button type="button" onClick={() => del(m.id)} className="text-rose-600"><Trash2 className="w-4 h-4 inline" /></button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {viewEduList.length > 0 && (
          <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 space-y-2">
            <h4 className="font-bold text-sm text-purple-900">
              EDU_Auto_Reserve — {GENDER[view]} ({bn(viewEduList.length)} জন, মূল মেধার বাইরে আলাদা রিজার্ভ)
            </h4>
            <div className="flex flex-wrap gap-2 text-xs">
              {viewEduList.map((x) => (
                <span key={x.id} className="bg-white border border-purple-200 text-purple-900 px-3 py-1 rounded-lg font-semibold">
                  রোল {bn(x.roll)} — {x.name || '—'} ({fmt(x.marks)})
                </span>
              ))}
            </div>
          </div>
        )}

        {rows.length > 0 && <button type="button" onClick={clearAll} className="text-xs font-bold text-rose-600">খসড়ার সব সারি মুছুন</button>}
      </div>

      <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
        <h3 className="font-bold text-lg text-[#0F2942]">৪) প্রকাশ, প্রিন্ট ও এক্সপোর্ট</h3>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={publish} className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-6 py-3 rounded-xl">🌐 ওয়েবসাইটে প্রকাশ করুন</button>
          <button type="button" onClick={() => setPrinting(true)} className="bg-[#0F2942] text-white text-sm font-bold px-6 py-3 rounded-xl flex items-center gap-2"><Printer className="w-4 h-4" />প্রিন্ট করুন (স্কুলে টাঙানোর জন্য)</button>
          <button type="button" onClick={exportExcel} className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold px-5 py-3 rounded-xl flex items-center gap-2"><Download className="w-4 h-4" />Excel এক্সপোর্ট</button>
          <button type="button" onClick={exportCSV} className="bg-slate-700 hover:bg-slate-800 text-white text-sm font-bold px-5 py-3 rounded-xl flex items-center gap-2"><Download className="w-4 h-4" />CSV এক্সপোর্ট</button>
          {pub && <button type="button" onClick={unpublish} className="bg-rose-50 text-rose-700 text-sm font-bold px-5 py-3 rounded-xl">প্রকাশ বন্ধ করুন</button>}
          {pub && <button type="button" onClick={loadPublished} className="bg-slate-100 text-slate-700 text-sm font-bold px-5 py-3 rounded-xl">প্রকাশিত ফলাফল থেকে খসড়া আনুন</button>}
        </div>
        <p className="text-[11px] text-slate-500">এক্সপোর্টে Class, Group, Selection_Type কলাম যুক্ত থাকে এবং বর্তমানে নির্বাচিত ক্লাস ফিল্টার অনুযায়ী এক্সপোর্ট হয়।</p>
        <details>
          <summary className="text-sm font-semibold text-[#0F2942] cursor-pointer flex items-center gap-1 w-fit"><Eye className="w-4 h-4" /> প্রিভিউ দেখুন</summary>
          <div className="mt-3 border border-slate-200 rounded-xl p-4 overflow-x-auto bg-white">
            <AdmissionSheet cfg={cfg} groups={previewGroups} settings={settings} sign={sign} filterClass={classFilter} />
          </div>
        </details>
      </div>
      {printing && (
        <PrintPortal onDone={() => setPrinting(false)}>
          <AdmissionSheet cfg={cfg} groups={previewGroups} settings={settings} sign={sign} filterClass={classFilter} />
        </PrintPortal>
      )}
    </div>
  );
}
