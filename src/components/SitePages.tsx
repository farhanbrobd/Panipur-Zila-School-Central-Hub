// @ts-nocheck
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { fetchNoticePdf } from '../firebase/noticeFiles';
import { fetchPortalFile } from '../firebase/results';
import { fetchNoticeFileList, fetchNoticeFile } from '../firebase/results';
import {
  Building2, History, Target, Sparkles, UserCheck, Users, Award, BookOpen, GraduationCap,
  Quote, Calendar, Clock, CheckCircle, ArrowRight, Info, Trophy, Layers, MapPin, Phone,
  Mail, Landmark, Heart, Star, Monitor, Library, Download, Eye, FileText, Printer,
} from 'lucide-react';

/* ============================== সাধারণ সহায়ক ============================== */
export const real = (v) => !!v && !String(v).trim().startsWith('[');
const toEn = (s) => String(s || '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));
const toBn = (s) => String(s).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
export const pickLang = (bnV, enV, bn) => {
  const a = bn ? bnV : enV;
  const b = bn ? enV : bnV;
  return real(a) ? a : real(b) ? b : '';
};
export const paras = (v) => String(v || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);

/* ============================ শিক্ষক / কর্মচারী ক্রম ============================ */
const STAFF_RE = /আয়া|অফিস সহায়ক|পিয়ন|দারোয়ান|নৈশ|প্রহরী|ঝাড়ু|মালী|কর্মচারী|অফিস সহকারী|কম্পিউটার অপারেটর|ক্লিনার|পরিচ্ছন্ন|গার্ড|ল্যাব সহকারী|লাইব্রেরি সহকারী|হিসাবরক্ষক|ক্যাশিয়ার|ড্রাইভার|office|peon|guard|cleaner|aya|staff|operator/i;
const dsg = (t) => `${t.designationBn || ''} ${t.designationEn || ''}`;
export const groupOf = (t) => (t.group === 'staff' || t.group === 'teacher' ? t.group : STAFF_RE.test(dsg(t)) ? 'staff' : 'teacher');
const ASST_RE = /সহকারী\s*প্রধান|সহ\.?\s*প্রধান|সহকারী\s*হেড|assistant\s*head|asst\.?\s*head|deputy\s*head|vice\s*(principal|head)/i;
const HEAD_RE = /প্রধান\s*শিক্ষ|হেড\s*মাস্টার|হেড\s*মিস্ট্রেস|অধ্যক্ষ|head\s*-?\s*(master|mistress|teacher)|principal/i;
/* ক্রমের স্তর: ১ = প্রধান শিক্ষক, ২ = সহকারী প্রধান শিক্ষক, ৩ = বাকিরা। সহকারীকে আগে চেনা হয়, কারণ তার পদবিতেও "প্রধান শিক্ষক" থাকে */
export const tierOf = (t) => {
  if (groupOf(t) === 'staff') return 3;
  const d = dsg(t);
  if (ASST_RE.test(d)) return 2;
  if (HEAD_RE.test(d)) return 1;
  return 3;
};
const ord = (v) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : 1e6);
/* প্রধান শিক্ষক → সহকারী প্রধান শিক্ষক → বাকিরা (ম্যানুয়াল ক্রম অনুযায়ী) */
export function orderedTeachers(list, grp) {
  const arr = (list || []).map((t, i) => ({ t, i })).filter((x) => !grp || groupOf(x.t) === grp);
  arr.sort((a, b) => tierOf(a.t) - tierOf(b.t) || ord(a.t.order) - ord(b.t.order) || a.i - b.i);
  return arr.map((x) => x.t);
}
/* একই ধরন ও স্তরের মধ্যে এক ধাপ উপরে/নিচে সরানো */
export function moveTeacher(list, id, dir) {
  const me = list.find((x) => x.id === id);
  if (!me) return list;
  const bucket = orderedTeachers(list, groupOf(me)).filter((x) => tierOf(x) === tierOf(me));
  const i = bucket.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= bucket.length) return list;
  [bucket[i], bucket[j]] = [bucket[j], bucket[i]];
  const pos = {};
  bucket.forEach((x, k) => (pos[x.id] = k + 1));
  return list.map((x) => (pos[x.id] ? { ...x, order: pos[x.id] } : x));
}

/* ================================ নোটিশ পিডিএফ ================================ */
function dataUrlToBlob(dataUrl) {
  const [h, b] = String(dataUrl).split(',');
  const mime = (h.match(/:(.*?);/) || [])[1] || 'application/pdf';
  const bin = atob(b);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}
/* একটি নোটিশে একাধিক সংযুক্তি থাকতে পারে: notice.attachments = [{ ref | url | data, name, src }]।
   পুরনো নোটিশের একক ফাইল (attachmentRef / attachmentData / attachmentUrl) এখানে তালিকায় রূপান্তর হয়। */
export const attList = (n) => {
  const L = (n.attachments || []).filter((a) => a && (a.ref || a.data || a.url));
  if (L.length) return L;
  const o = [];
  if (n.attachmentData || n.attachmentRef) o.push({ ref: n.attachmentRef, data: n.attachmentData, name: n.attachmentName });
  if (n.attachmentUrl) o.push({ url: n.attachmentUrl, name: n.attachmentName });
  return o;
};
/* ফাইলের ডেটা: পুরনো নোটিশে নোটিশের ভেতরেই থাকে; নতুনগুলোতে আলাদা ডকুমেন্ট থেকে চাপলে লোড হয় */
async function attDataUrl(a) {
  if (a.data) return a.data;
  if (a.src === 'portal' && a.ref) return fetchPortalFile(a.ref);
  if (a.ref) return fetchNoticePdf(a.ref);
  throw new Error('no file');
}
function fileName(a, i) {
  const base = String(a.name || 'notice-' + (i + 1)).replace(/[\\/:*?"<>|]+/g, '_');
  return /\.pdf$/i.test(base) ? base : base + '.pdf';
}
function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export async function downloadNotice(a, i = 0) {
  saveBlob(dataUrlToBlob(await attDataUrl(a)), fileName(a, i));
}
export async function viewNotice(a, i = 0) {
  // পপ-আপ ব্লক এড়াতে ট্যাব আগে খোলা হয়, ফাইল এলে সেখানে বসে
  const w = window.open('', '_blank');
  try {
    const blob = dataUrlToBlob(await attDataUrl(a));
    if (!w) return saveBlob(blob, fileName(a, i));
    const url = URL.createObjectURL(blob);
    w.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) {
    if (w) w.close();
    throw e;
  }
}
function PortalFiles({ id }) {
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState('');
  useEffect(() => {
    let alive = true;
    setFiles([]);
    fetchNoticeFileList(id).then((f) => { if (alive) setFiles(f); }).catch(() => {});
    return () => { alive = false; };
  }, [id]);
  const get = async (f) => {
    setBusy(f.key);
    try {
      saveBlob(dataUrlToBlob(await fetchNoticeFile(f.key, f.parts)), f.name);
    } catch {
      alert('ফাইলটি নামানো যায়নি। আবার চেষ্টা করুন।');
    }
    setBusy('');
  };
  return (
    <div className="flex flex-col items-start gap-2">
      {files.map((f) => (
        <button key={f.key} disabled={!!busy} onClick={() => get(f)} className="inline-flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-lg bg-emerald-600 text-white disabled:opacity-60">
          <Download className="w-4 h-4" /> {busy === f.key ? 'লোড হচ্ছে…' : f.name}
        </button>
      ))}
    </div>
  );
}
export function NoticeAttachment({ notice, lang, sign }) {
  const bn = lang === 'bn';
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const btn = 'inline-flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-lg transition disabled:opacity-60';
  const list = attList(notice);
  const run = (key, fn, a, i) => async () => {
    setErr('');
    setBusy(key);
    try {
      await fn(a, i);
    } catch {
      setErr(bn ? 'ফাইলটি খোলা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।' : 'Could not open the file. Please try again.');
    }
    setBusy('');
  };
  const s = sign || {};
  return (
    <div className="space-y-3">
      {notice.fromPortal && (
        <div className="space-y-3">
          <div className="text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
            {notice.memo && <span>{bn ? 'স্মারক নং:' : 'Memo No:'} <strong className="text-slate-800">{notice.memo}</strong></span>}
            {notice.clsLabel && <span>{bn ? 'প্রযোজ্য:' : 'Applies to:'} <strong className="text-slate-800">{notice.clsLabel}</strong></span>}
          </div>
          <div className="flex justify-end gap-10 pt-6 text-center text-xs text-slate-700">
            {[
              { t: 'সহকারী প্রধান শিক্ষক', n: s.asst, im: s.asstSig },
              { t: 'প্রধান শিক্ষক', n: s.head, im: s.headSig },
            ].map((x) => (
              <div key={x.t} className="min-w-[110px]">
                {x.im ? <img src={x.im} alt="" className="h-12 mx-auto object-contain" /> : <div className="h-12" />}
                <div className="border-t border-slate-700 pt-1 font-bold">{x.t}</div>
                {x.n && <div>{x.n}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
      {notice.fromPortal && <PortalFiles id={String(notice.id).replace(/^pn-/, '')} />}
      <div className="pt-4 border-t border-slate-100 space-y-3">
        {list.length > 0 ? (
          <>
            <p className="text-xs font-bold text-slate-700">{bn ? `সংযুক্ত ফাইল (${toBn(list.length)}টি)` : `Attachments (${list.length})`}</p>
            <ul className="space-y-2">
              {list.map((a, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                  <span className="text-sm text-slate-700 flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="truncate">{a.name || (bn ? `সংযুক্তি ${toBn(i + 1)}` : `Attachment ${i + 1}`)}</span>
                  </span>
                  <span className="flex gap-2 shrink-0">
                    {a.url && !a.ref && !a.data ? (
                      <a href={a.url} target="_blank" rel="noopener noreferrer" className={`${btn} bg-emerald-600 hover:bg-emerald-700 text-white`}>
                        <Download className="w-4 h-4" /> {bn ? 'খুলুন' : 'Open'}
                      </a>
                    ) : (
                      <>
                        <button disabled={!!busy} onClick={run('v' + i, viewNotice, a, i)} className={`${btn} bg-white hover:bg-slate-100 text-slate-800 border border-slate-200`}>
                          <Eye className="w-4 h-4" /> {busy === 'v' + i ? (bn ? 'লোড…' : 'Loading…') : bn ? 'দেখুন' : 'View'}
                        </button>
                        <button disabled={!!busy} onClick={run('d' + i, downloadNotice, a, i)} className={`${btn} bg-emerald-600 hover:bg-emerald-700 text-white`}>
                          <Download className="w-4 h-4" /> {busy === 'd' + i ? (bn ? 'লোড…' : 'Loading…') : bn ? 'ডাউনলোড' : 'Download'}
                        </button>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <span className="text-xs text-slate-500 flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-emerald-600" />
            {notice.fromPortal ? notice.attachmentName || 'Official_Notice.pdf' : bn ? 'কোনো ফাইল সংযুক্ত নেই' : 'No file attached'}
          </span>
        )}
        <div className="flex justify-end">
          <button onClick={() => window.print()} className={`${btn} bg-slate-100 hover:bg-slate-200 text-slate-800`}>
            <Printer className="w-4 h-4" /> {bn ? 'প্রিন্ট' : 'Print'}
          </button>
        </div>
      </div>
      {err && <p className="text-xs text-rose-600">{err}</p>}
    </div>
  );
}

/* ============================ নোটিশের ছাপার কপি ============================
   প্রিন্টে পুরো ওয়েবসাইট না ছেপে শুধু এই চিঠিটি ছাপা হয় (প্রতিষ্ঠানের শিরোনাম, স্মারক নং, তারিখ, বিষয়, লেখা, স্বাক্ষর)।
   পর্দায় এটি দেখা যায় না; পপআপ খোলা থাকলে ব্রাউজারের Print / Ctrl+P-তেও এটিই ছাপা হয়। */
const bnDate = (iso) => {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(iso || '');
  const mon = ['জানুয়ারি','ফেব্রুয়ারি','মার্চ','এপ্রিল','মে','জুন','জুলাই','আগস্ট','সেপ্টেম্বর','অক্টোবর','নভেম্বর','ডিসেম্বর'][Number(m[2]) - 1];
  return toBn(`${Number(m[3])} ${mon}, ${m[1]}`);
};
/* পোর্টালের পাঠানো নকশায় নোটিশের মান বসানো। লেখাগুলো escape করা হয়; ছবি শুধু data:image হলে বসে */
const escH = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/* পোর্টালের পাঠানো নোটিশের লেখা (ছকসহ) থেকে শুধু নিরাপদ ট্যাগ রাখা — স্ক্রিপ্ট, লিংক, ছবি ইত্যাদি বাদ */
const SAFE_TAGS = new Set(['TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'BR', 'B', 'STRONG', 'DIV', 'P', 'SPAN']);
function cleanHtml(html) {
  if (!html) return '';
  const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';
  const walk = (node) => {
    Array.from(node.childNodes).forEach((ch) => {
      if (ch.nodeType === 3) return;
      if (ch.nodeType !== 1 || !SAFE_TAGS.has(ch.tagName)) { ch.remove(); return; }
      Array.from(ch.attributes).forEach((a) => {
        const ok = (a.name === 'class' && /^[\w -]*$/.test(a.value)) || (a.name === 'style' && a.value.replace(/\s/g, '') === 'white-space:pre-line');
        if (!ok) ch.removeAttribute(a.name);
      });
      walk(ch);
    });
  };
  walk(root);
  return root.innerHTML;
}
/* ওয়েবসাইটের নোটিশ-পাতায় লেখা দেখানো: পোর্টালের নোটিশে ছক (টেবিল) থাকলে ছকসহ, না হলে সাধারণ লেখা */
export function NoticeBody({ notice, lang, className }) {
  const txt = lang === 'bn' ? notice.descriptionBn : notice.descriptionEn;
  if (notice.fromPortal && notice.bodyHtml) {
    return (
      <>
        <style>{'.nbody table{border-collapse:collapse;width:100%;margin:8px 0}.nbody th,.nbody td{border:1px solid #94a3b8;padding:4px 8px;text-align:left}.nbody th{background:#eef2ff;font-weight:700}'}</style>
        <div className={'nbody ' + (className || '')} dangerouslySetInnerHTML={{ __html: cleanHtml(notice.bodyHtml) }} />
      </>
    );
  }
  return <p className={className}>{txt}</p>;
}
const okImg = (v) => (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(String(v || '')) ? v : '');
function fillPortalTpl(print, notice, sign) {
  const sg = sign || {};
  const map = {
    memo: escH(notice.memo),
    date: escH(notice.dateL || notice.date),
    title: escH(notice.titleBn),
    cls: escH(notice.clsLabel),
    body: escH(notice.descriptionBn),
    bodyHtml: notice.bodyHtml ? cleanHtml(notice.bodyHtml) : '<div style="white-space:pre-line">' + escH(notice.descriptionBn) + '</div>',
    logo: okImg(print.logo),
    headSig: okImg(sg.headSig),
    asstSig: okImg(sg.asstSig),
  };
  let html = String(print.tpl);
  if (!notice.memo) html = html.replace(/<span data-memo>[\s\S]*?<\/span>/, '<span></span>');
  if (!notice.clsLabel) html = html.replace(/<small data-cls>[\s\S]*?<\/small>/, '');
  return html.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in map ? map[k] : ''));
}
/* প্রিন্টের আগে নোটিশ A4-এর এক পাতায় আঁটে কিনা মেপে, বড় হলে ছোট করে দেওয়া (পাতার মাপ: ১৭৮×২৬৭ মিমি) */
function useFitOnePage() {
  useEffect(() => {
    const mm = 96 / 25.4;
    const before = () => {
      const root = document.getElementById('notice-print-root');
      const inner = root && root.querySelector('.np-fit');
      if (!root || !inner) return;
      const prev = root.getAttribute('style');
      const sheet = inner.querySelector('.sheet.nt');
      if (sheet) {
        /* পোর্টালের চিঠি: পাতার পুরো চওড়া (১৮৬×২৭৩ মিমি, মার্জিন ১২ মিমি) জুড়ে বসে; বেশি লম্বা হলেই ছোট হয় */
        const pw = 186 * mm, ph = 273 * mm * 0.985;
        root.style.cssText = 'display:block;position:absolute;left:-99999px;top:0;visibility:hidden;width:' + pw + 'px';
        sheet.style.maxWidth = 'none'; sheet.style.margin = '0';
        let z = 1;
        for (let k = 0; k < 6; k++) {
          sheet.style.zoom = ''; sheet.style.minHeight = ''; sheet.style.width = (pw / z) + 'px';
          const nz = Math.min(1, (ph / sheet.scrollHeight) * 0.99);
          if (Math.abs(nz - z) < 0.002) { z = nz; break; }
          z = nz;
        }
        sheet.style.width = (pw / z) + 'px'; sheet.style.zoom = String(z); sheet.style.minHeight = (ph / z) + 'px';
        if (prev) root.setAttribute('style', prev); else root.removeAttribute('style');
        return;
      }
      const pw = 178 * mm, ph = 267 * mm * 0.97;
      inner.style.zoom = '';
      root.style.cssText = 'display:block;position:absolute;left:-99999px;top:0;visibility:hidden;width:' + pw + 'px';
      const h = inner.scrollHeight;
      if (prev) root.setAttribute('style', prev); else root.removeAttribute('style');
      if (h > ph) inner.style.zoom = String(ph / h);
    };
    const after = () => {
      const inner = document.querySelector('#notice-print-root .np-fit');
      if (inner) inner.style.zoom = '';
      const sheet = document.querySelector('#notice-print-root .sheet.nt');
      if (sheet) { sheet.style.zoom = ''; sheet.style.width = ''; sheet.style.minHeight = ''; sheet.style.maxWidth = ''; sheet.style.margin = ''; }
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);
}
export function NoticePrintSheet({ notice, lang, settings, sign, print }) {
  const bn = lang === 'bn';
  useFitOnePage();
  useEffect(() => {
    document.body.classList.add('printing-notice');
    return () => document.body.classList.remove('printing-notice');
  }, []);
  const s = settings || {};
  const sg = sign || {};
  const title = bn ? notice.titleBn : notice.titleEn;
  const body = bn ? notice.descriptionBn : notice.descriptionEn;
  const headName = (notice.fromPortal && sg.head) || (real(s.headmasterNameBn) ? s.headmasterNameBn : '');
  const asstName = (notice.fromPortal && sg.asst) || (real(s.asstNameBn) ? s.asstNameBn : '');
  const school = bn ? s.schoolNameBn : s.schoolNameEn;
  const addr = bn ? s.addressBn : s.addressEn;
  const memo = notice.memo || '';
  // পোর্টালে ইস্যু করা নোটিশ: পোর্টালের নিজের ছাপার নকশাই হুবহু ছাপা হয়
  if (notice.fromPortal && print && print.tpl) {
    return createPortal(
      <div id="notice-print-root">
        <style>{String(print.css || '')}</style>
        <div className="np-fit" dangerouslySetInnerHTML={{ __html: fillPortalTpl(print, notice, sign) }} />
      </div>,
      document.body
    );
  }
  return createPortal(
    <div id="notice-print-root">
      <div className="np-fit">
      <div className="np-head">
        {s.logoUrl ? <img src={s.logoUrl} alt="" className="np-logo" /> : null}
        <div className="np-head-text">
          <div className="np-school">{school}</div>
          {real(addr) && <div className="np-addr">{addr}</div>}
          <div className="np-word">{bn ? 'নোটিশ' : 'NOTICE'}</div>
        </div>
      </div>
      <div className="np-meta">
        <span>{memo ? <>{bn ? 'স্মারক নং: ' : 'Memo No: '}{memo}</> : ''}</span>
        <span>{bn ? 'তারিখ: ' : 'Date: '}{bn ? bnDate(notice.date) : notice.date}</span>
      </div>
      <div className="np-subject">
        {bn ? 'বিষয়: ' : 'Subject: '}{title}
        {notice.clsLabel ? <span className="np-cls"> ({notice.clsLabel})</span> : null}
      </div>
      <div className="np-body">{body}</div>
      <div className="np-sign">
        {[
          { t: bn ? 'সহকারী প্রধান শিক্ষক' : 'Assistant Headmaster', n: asstName, im: notice.fromPortal ? sg.asstSig : '' },
          { t: bn ? 'প্রধান শিক্ষক' : 'Headmaster', n: headName, im: notice.fromPortal ? sg.headSig : '' },
        ].map((x) => (
          <div key={x.t} className="np-sign-box">
            <div className="np-sign-img">{x.im ? <img src={x.im} alt="" /> : null}</div>
            <div className="np-sign-line">{x.t}</div>
            {x.n && <div className="np-sign-name">{x.n}</div>}
          </div>
        ))}
      </div>
      <div className="np-copy">
        {bn ? 'অনুলিপি: সকল শ্রেণি শিক্ষক / বিদ্যালয়ের নোটিশ বোর্ড / ওয়েবসাইট / অফিস নথি' : 'Copy to: All class teachers / School notice board / Website / Office file'}
      </div>
      </div>
    </div>,
    document.body
  );
}

/* ================================ সাধারণ UI ================================ */
function Hero({ title, subtitle, icon: Icon, banner, children }) {
  return (
    <div className="relative overflow-hidden bg-gradient-to-br from-[#0F2942] via-[#163E64] to-[#0A3A3A] text-white">
      {banner && <img src={banner} alt="" className="absolute inset-0 w-full h-full object-cover opacity-20" />}
      <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-emerald-400/10" />
      <div className="absolute -left-10 -bottom-20 w-56 h-56 rounded-full bg-white/5" />
      <div className="relative max-w-7xl mx-auto px-4 py-12 sm:py-16">
        <div className="flex items-center gap-4">
          {Icon && (
            <div className="p-4 rounded-2xl bg-white/10 text-emerald-300 shrink-0">
              <Icon className="w-8 h-8" />
            </div>
          )}
          <div>
            <h2 className="text-3xl sm:text-4xl font-extrabold">{title}</h2>
            {subtitle && <p className="text-emerald-300 mt-1.5">{subtitle}</p>}
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
const Fact = ({ label, value, icon: Icon }) => (
  <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex items-start gap-3">
    {Icon && (
      <span className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 shrink-0">
        <Icon className="w-5 h-5" />
      </span>
    )}
    <div className="min-w-0">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-base font-bold text-[#0F2942] mt-0.5 break-words">{value}</p>
    </div>
  </div>
);
const Empty = ({ text }) => (
  <div className="bg-white border-2 border-dashed border-slate-300 rounded-2xl p-10 text-center text-slate-500">
    <Info className="w-8 h-8 mx-auto text-slate-400 mb-2" />
    <p className="text-sm font-medium">{text}</p>
  </div>
);
const SectionTitle = ({ children, sub }) => (
  <div className="mb-6">
    <h3 className="text-2xl font-extrabold text-[#0F2942] flex items-center gap-3">
      <span className="w-1.5 h-7 rounded bg-emerald-500" />
      {children}
    </h3>
    {sub && <p className="text-sm text-slate-500 mt-1 ml-4">{sub}</p>}
  </div>
);
const Prose = ({ text }) => {
  const p = paras(text);
  return (
    <div className="space-y-4">
      {p.map((x, i) => (
        <p key={i} className={i === 0 ? 'text-lg sm:text-xl font-medium text-slate-800 leading-relaxed' : 'text-base sm:text-lg text-slate-700 leading-relaxed'}>
          {x}
        </p>
      ))}
    </div>
  );
};

/* ================================== বাণী ================================== */
export function MessageCard({ lang, role, name, qualification, photo, message, compact, onMore }) {
  const bn = lang === 'bn';
  const roleLabel = role === 'head' ? (bn ? 'প্রধান শিক্ষক' : 'Headmaster') : (bn ? 'সহকারী প্রধান শিক্ষক' : 'Assistant Headmaster');
  const title = role === 'head' ? (bn ? 'প্রধান শিক্ষকের বাণী' : 'Message from the Headmaster') : (bn ? 'সহকারী প্রধান শিক্ষকের বাণী' : 'Message from the Assistant Headmaster');
  const body = paras(real(message) ? message : '');
  const Photo = (
    <>
      {photo ? (
        <img src={photo} alt="" className="w-36 h-36 rounded-full object-cover border-4 border-emerald-400 mb-4" />
      ) : (
        <div className="w-36 h-36 rounded-full bg-white/10 border-4 border-emerald-400/60 flex items-center justify-center mb-4">
          <Users className="w-14 h-14 text-emerald-300" />
        </div>
      )}
    </>
  );
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden grid grid-cols-1 md:grid-cols-12">
      <div className="md:col-span-4 bg-gradient-to-b from-[#0F2942] to-[#163E64] text-white p-8 flex flex-col items-center text-center justify-center">
        {Photo}
        <h3 className="text-xl font-bold">{real(name) ? name : bn ? 'নাম যুক্ত করা হয়নি' : 'Name not added'}</h3>
        {real(qualification) && <p className="text-xs text-emerald-300 mt-1">{qualification}</p>}
        <span className="mt-3 text-xs bg-white/10 px-3 py-1 rounded-full">{roleLabel}</span>
      </div>
      <div className="md:col-span-8 p-8 sm:p-10 relative">
        <Quote className="absolute right-6 top-5 w-14 h-14 text-emerald-100" />
        <h4 className="text-xl font-bold text-[#0F2942] mb-4 border-b border-slate-100 pb-3 relative">{title}</h4>
        {body.length === 0 ? (
          <p className="text-slate-500 text-sm">{bn ? 'বাণী শীঘ্রই যুক্ত করা হবে।' : 'The message will be added soon.'}</p>
        ) : (
          <div className={`space-y-3 text-slate-700 leading-relaxed relative ${compact ? 'line-clamp-6' : ''}`}>
            {body.map((x, i) => <p key={i}>{x}</p>)}
          </div>
        )}
        {compact && onMore && body.length > 0 && (
          <button onClick={onMore} className="mt-4 text-sm font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1">
            {bn ? 'পুরো বাণী পড়ুন' : 'Read full message'} <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
const msgProps = (s, bn) => ({
  head: {
    role: 'head', name: bn ? s.headmasterNameBn : s.headmasterNameEn || s.headmasterNameBn,
    qualification: s.headmasterQualification, photo: s.headmasterPhoto,
    message: pickLang(s.headmasterMessageBn, s.headmasterMessageEn, bn),
  },
  asst: {
    role: 'asst', name: bn ? s.asstNameBn : s.asstNameEn || s.asstNameBn,
    qualification: s.asstQualification, photo: s.asstPhoto,
    message: pickLang(s.asstMessageBn, s.asstMessageEn, bn),
  },
});
export function HeadmasterPage({ lang, settings }) {
  const bn = lang === 'bn';
  const m = msgProps(settings, bn);
  const showAsst = real(m.asst.name) || real(m.asst.message);
  return (
    <div>
      <Hero title={bn ? 'প্রধান শিক্ষক ও সহকারী প্রধান শিক্ষকের বাণী' : 'Messages from the Leadership'} subtitle={bn ? settings.schoolNameBn : settings.schoolNameEn} icon={UserCheck} />
      <div className="max-w-5xl mx-auto px-4 py-12 space-y-8">
        <MessageCard lang={lang} {...m.head} />
        {showAsst && <MessageCard lang={lang} {...m.asst} />}
      </div>
    </div>
  );
}
export function MessagesSection({ lang, settings, onMore }) {
  const bn = lang === 'bn';
  const m = msgProps(settings, bn);
  const h = real(m.head.name) || real(m.head.message);
  const a = real(m.asst.name) || real(m.asst.message);
  if (!h && !a) return null;
  return (
    <section className="bg-slate-50 border-t border-slate-200 py-12 px-4">
      <div className="max-w-7xl mx-auto space-y-6">
        <SectionTitle>{bn ? 'নেতৃত্বের বাণী' : 'Messages from the Leadership'}</SectionTitle>
        {h && <MessageCard lang={lang} {...m.head} compact onMore={onMore} />}
        {a && <MessageCard lang={lang} {...m.asst} compact onMore={onMore} />}
      </div>
    </section>
  );
}

/* ============================ বিদ্যালয় সম্পর্কে ============================ */
const WHY_BN = [
  ['জাতীয় শিক্ষাক্রম অনুসরণ', 'এনসিটিবি-র জাতীয় শিক্ষাক্রম অনুযায়ী পাঠদান ও মূল্যায়ন।', BookOpen],
  ['প্রথম থেকে দশম শ্রেণি', 'প্রাথমিক থেকে মাধ্যমিক স্তর পর্যন্ত এক প্রতিষ্ঠানে।', GraduationCap],
  ['তিন বিভাগ (নবম–দশম)', 'বিজ্ঞান, ব্যবসায় শিক্ষা ও মানবিক বিভাগ।', Layers],
  ['অনলাইন ভর্তি', 'ঘরে বসে অনলাইনে ভর্তির আবেদন করার সুবিধা।', Monitor],
  ['অনলাইন ফলাফল', 'রোল ও জন্ম তারিখ দিয়ে নিজের ফলাফল দেখার ব্যবস্থা।', Award],
  ['স্বচ্ছ মূল্যায়ন', 'নিয়মিত মূল্যায়ন, ট্রান্সক্রিপ্ট ও মেধাক্রম প্রকাশ।', CheckCircle],
];
const WHY_EN = [
  ['National Curriculum', 'Teaching and assessment follow the NCTB national curriculum.', BookOpen],
  ['Class 1 to Class 10', 'Primary to secondary education under one roof.', GraduationCap],
  ['Three Groups (9–10)', 'Science, Business Studies and Humanities.', Layers],
  ['Online Admission', 'Apply for admission online from home.', Monitor],
  ['Online Results', 'Check results with roll number and date of birth.', Award],
  ['Transparent Assessment', 'Regular assessment, transcripts and merit positions.', CheckCircle],
];
export function AboutPage({ lang, settings: s, navigateTo }) {
  const bn = lang === 'bn';
  const text = pickLang(s.aboutTextBn, s.aboutTextEn, bn);
  const facts = [
    ['EIIN', s.eiin, Landmark],
    [bn ? 'স্থাপিত' : 'Established', s.estd, Calendar],
    [bn ? 'শিক্ষাক্রম' : 'Curriculum', bn ? 'জাতীয় শিক্ষাক্রম (NCTB)' : 'National Curriculum (NCTB)', BookOpen],
    [bn ? 'শ্রেণিসমূহ' : 'Classes', bn ? '১ম – ১০ম শ্রেণি' : 'Class 1 – 10', GraduationCap],
  ].filter((f) => real(f[1]));
  const stats = [
    [bn ? 'শিক্ষার্থী' : 'Students', s.statStudents],
    [bn ? 'শিক্ষক' : 'Teachers', s.statTeachers],
    [bn ? 'পাসের হার' : 'Pass Rate', real(s.statPassRate) ? (String(s.statPassRate).includes('%') ? s.statPassRate : s.statPassRate + '%') : ''],
  ].filter((x) => real(x[1]));
  const why = bn ? WHY_BN : WHY_EN;
  return (
    <div>
      <Hero title={bn ? 'আমাদের সম্পর্কে' : 'About Us'} subtitle={bn ? s.schoolNameBn : s.schoolNameEn} icon={Building2} banner={s.bannerUrl}>
        {real(bn ? s.taglineBn : s.taglineEn) && <p className="mt-5 text-lg text-slate-200 max-w-2xl italic">“{bn ? s.taglineBn : s.taglineEn}”</p>}
      </Hero>
      <div className="max-w-7xl mx-auto px-4 py-10 space-y-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 -mt-16 relative">
          {facts.map((f, i) => <Fact key={i} label={f[0]} value={f[1]} icon={f[2]} />)}
        </div>
        {stats.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {stats.map((x, i) => (
              <div key={i} className="rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-800 text-white p-6 text-center shadow">
                <p className="text-4xl font-extrabold">{x[1]}</p>
                <p className="text-sm text-emerald-100 mt-1">{x[0]}</p>
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <article className="lg:col-span-2 bg-white p-6 sm:p-10 rounded-2xl border border-slate-200 shadow-sm">
            <SectionTitle>{bn ? 'বিদ্যালয় পরিচিতি' : 'School Overview'}</SectionTitle>
            {text ? <Prose text={text} /> : <Empty text={bn ? 'বিদ্যালয়ের পরিচিতি শীঘ্রই যুক্ত করা হবে।' : 'The school overview will be added soon.'} />}
          </article>
          <aside className="space-y-5">
            <div className="bg-[#0F2942] text-white p-6 rounded-2xl space-y-3">
              <h4 className="font-bold text-lg">{bn ? 'যোগাযোগ' : 'Contact'}</h4>
              {real(bn ? s.addressBn : s.addressEn) && <p className="text-sm flex gap-2"><MapPin className="w-4 h-4 mt-0.5 shrink-0 text-emerald-300" />{bn ? s.addressBn : s.addressEn}</p>}
              {real(s.phone) && <p className="text-sm flex gap-2"><Phone className="w-4 h-4 mt-0.5 shrink-0 text-emerald-300" />{s.phone}</p>}
              {real(s.email) && <p className="text-sm flex gap-2"><Mail className="w-4 h-4 mt-0.5 shrink-0 text-emerald-300" />{s.email}</p>}
              <button onClick={() => navigateTo('contact')} className="mt-2 w-full bg-emerald-500 hover:bg-emerald-400 text-slate-900 font-bold text-sm py-2.5 rounded-xl">
                {bn ? 'যোগাযোগের পাতা' : 'Contact Page'}
              </button>
            </div>
            <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-2">
              <h4 className="font-bold text-[#0F2942]">{bn ? 'দ্রুত লিংক' : 'Quick Links'}</h4>
              {[['admission', bn ? 'ভর্তি' : 'Admission'], ['exam-results', bn ? 'ফলাফল' : 'Results'], ['notice-board', bn ? 'নোটিশ বোর্ড' : 'Notice Board'], ['teachers', bn ? 'শিক্ষক ও কর্মচারী' : 'Faculty & Staff']].map(([id, l]) => (
                <button key={id} onClick={() => navigateTo(id)} className="w-full flex items-center justify-between text-sm font-semibold text-slate-700 hover:text-emerald-700 bg-slate-50 hover:bg-emerald-50 px-4 py-2.5 rounded-xl">
                  {l} <ArrowRight className="w-4 h-4" />
                </button>
              ))}
            </div>
          </aside>
        </div>
        <div>
          <SectionTitle sub={bn ? 'আমাদের শিক্ষা কার্যক্রমের মূল দিকসমূহ' : 'Key aspects of our academic programme'}>{bn ? 'আমাদের বৈশিষ্ট্য' : 'Why Choose Us'}</SectionTitle>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {why.map(([t, d, Icon], i) => (
              <div key={i} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition">
                <span className="inline-flex p-3 rounded-xl bg-emerald-50 text-emerald-700 mb-3"><Icon className="w-6 h-6" /></span>
                <h4 className="font-bold text-[#0F2942] mb-1">{t}</h4>
                <p className="text-sm text-slate-600">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ================================== ইতিহাস ================================== */
export function HistoryPage({ lang, settings: s, milestones = [] }) {
  const bn = lang === 'bn';
  const text = pickLang(s.historyTextBn, s.historyTextEn, bn);
  const y = parseInt(toEn(s.estd), 10);
  const now = new Date().getFullYear();
  const years = y > 1800 && y <= now ? now - y : 0;
  const list = (milestones || [])
    .filter((m) => real(m.year) || real(m.titleBn))
    .slice()
    .sort((a, b) => parseInt(toEn(a.year), 10) - parseInt(toEn(b.year), 10));
  return (
    <div>
      <Hero title={bn ? 'বিদ্যালয়ের ইতিহাস' : 'Our History'} subtitle={bn ? 'ঐতিহ্য ও পথচলা' : 'Heritage & Milestones'} icon={History} banner={s.bannerUrl}>
        {years > 0 && (
          <div className="mt-6 inline-flex items-center gap-3 bg-white/10 border border-white/20 rounded-2xl px-5 py-3">
            <span className="text-3xl font-extrabold text-emerald-300">{bn ? toBn(years) : years}+</span>
            <span className="text-sm text-slate-200">{bn ? `বছরের পথচলা (${s.estd} সাল থেকে)` : `years of journey (since ${s.estd})`}</span>
          </div>
        )}
      </Hero>
      <div className="max-w-5xl mx-auto px-4 py-12 space-y-12">
        <article className="bg-white p-6 sm:p-10 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
          <Quote className="absolute right-5 top-4 w-16 h-16 text-emerald-100" />
          <SectionTitle>{bn ? 'প্রতিষ্ঠার গল্প' : 'Our Story'}</SectionTitle>
          {text ? <Prose text={text} /> : <Empty text={bn ? 'বিদ্যালয়ের ইতিহাস শীঘ্রই যুক্ত করা হবে।' : 'The school history will be added soon.'} />}
        </article>
        {list.length > 0 && (
          <div>
            <SectionTitle sub={bn ? 'গুরুত্বপূর্ণ মাইলফলকসমূহ' : 'Important milestones'}>{bn ? 'সময়রেখা' : 'Timeline'}</SectionTitle>
            <ol className="relative border-l-4 border-emerald-200 ml-3 space-y-8">
              {list.map((m, i) => (
                <li key={m.id || i} className="ml-6 relative">
                  <span className="absolute -left-[2.15rem] top-1.5 w-5 h-5 rounded-full bg-emerald-500 border-4 border-white shadow" />
                  <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                    <span className="inline-block text-xs font-bold px-3 py-1 rounded-full bg-[#0F2942] text-white mb-2">{m.year}</span>
                    <h4 className="font-bold text-lg text-[#0F2942]">{bn ? m.titleBn : m.titleEn || m.titleBn}</h4>
                    {real(bn ? m.descBn : m.descEn || m.descBn) && <p className="text-slate-600 mt-1 leading-relaxed">{bn ? m.descBn : m.descEn || m.descBn}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================== লক্ষ্য ও উদ্দেশ্য ============================== */
const DEF = {
  missionBn: 'শিক্ষার্থীদের সুপ্ত প্রতিভার বিকাশ ঘটিয়ে প্রযুক্তিনির্ভর আধুনিক শিক্ষার মাধ্যমে তাদের সৎ, দক্ষ ও দেশপ্রেমিক নাগরিক হিসেবে গড়ে তোলা।',
  missionEn: 'To nurture the latent talents of every student and build honest, skilled and patriotic citizens through modern, technology-driven education.',
  visionBn: 'জাতীয় ও আন্তর্জাতিক মানের শিক্ষার পরিবেশ নিশ্চিত করে একটি আদর্শ ও অনুকরণীয় শিক্ষাপ্রতিষ্ঠান হিসেবে প্রতিষ্ঠা লাভ করা।',
  visionEn: 'To be established as an exemplary institution by ensuring a learning environment of national and international standard.',
  objectivesBn: ['জাতীয় শিক্ষাক্রম অনুযায়ী মানসম্মত ও সমতাভিত্তিক শিক্ষা নিশ্চিত করা।', 'প্রতিটি শিক্ষার্থীর প্রতিভা চিহ্নিত করে তা বিকাশের সুযোগ তৈরি করা।', 'বিজ্ঞান, গণিত ও তথ্যপ্রযুক্তিতে দক্ষ, যুক্তিবাদী ও সৃজনশীল প্রজন্ম গড়ে তোলা।', 'নৈতিকতা, সততা ও মানবিক মূল্যবোধে উজ্জীবিত নাগরিক তৈরি করা।', 'মুক্তিযুদ্ধের চেতনা ও দেশপ্রেমে শিক্ষার্থীদের অনুপ্রাণিত করা।', 'অভিভাবকদের সঙ্গে নিয়মিত যোগাযোগ রেখে শিক্ষার্থীর পাঠে মনোযোগ বাড়ানো ও ঝরে পড়া রোধ করা।', 'নিয়মিত মূল্যায়ন ও স্বচ্ছভাবে ফলাফল প্রকাশের মাধ্যমে জবাবদিহি নিশ্চিত করা।', 'খেলাধুলা, সংস্কৃতিচর্চা ও সহশিক্ষা কার্যক্রমে শিক্ষার্থীদের উৎসাহ দেওয়া।', 'নিরাপদ, পরিচ্ছন্ন, পরিবেশবান্ধব ও শিশুবান্ধব শিক্ষাপরিবেশ গড়ে তোলা।'],
  objectivesEn: ['Ensure quality and equitable education in line with the national curriculum.', 'Identify and nurture the talent of every student.', 'Develop a rational, creative generation skilled in science, mathematics and ICT.', 'Build citizens inspired by ethics, honesty and humanity.', 'Inspire students with the spirit of the Liberation War and patriotism.', 'Keep regular contact with guardians to improve engagement and reduce dropouts.', 'Ensure accountability through regular assessment and transparent results.', 'Encourage sports, cultural activities and co-curricular participation.', 'Provide a safe, clean, eco-friendly and child-friendly learning environment.'],
  valuesBn: ['সততা', 'শৃঙ্খলা', 'নিষ্ঠা', 'দেশপ্রেম', 'মানবিকতা', 'সৃজনশীলতা', 'সময়ানুবর্তিতা', 'পরিচ্ছন্নতা'],
  valuesEn: ['Honesty', 'Discipline', 'Dedication', 'Patriotism', 'Humanity', 'Creativity', 'Punctuality', 'Cleanliness'],
  pledgeBn: 'আমরা প্রতিটি শিশুকে জ্ঞানে, চরিত্রে ও মানবিকতায় সমৃদ্ধ করে আলোকিত আগামীর জন্য প্রস্তুত করতে অঙ্গীকারবদ্ধ।',
  pledgeEn: 'We are committed to enriching every child in knowledge, character and humanity, and preparing them for a brighter future.',
};
const listOf = (v) => String(v || '').split(/\n|,|،|;/).map((x) => x.replace(/^\s*[\d০-৯]+[.)]\s*/, '').trim()).filter(Boolean);
export function MissionVisionPage({ lang, settings: s }) {
  const bn = lang === 'bn';
  const k = (name) => (bn ? name + 'Bn' : name + 'En');
  const one = (name) => (real(s[k(name)]) ? s[k(name)] : DEF[k(name)]);
  const many = (name) => { const l = listOf(real(s[k(name)]) ? s[k(name)] : ''); return l.length ? l : DEF[k(name)]; };
  const objectives = many('objectives');
  const values = many('values');
  return (
    <div>
      <Hero title={bn ? 'লক্ষ্য ও উদ্দেশ্য' : 'Mission & Vision'} subtitle={bn ? 'আমাদের আদর্শ ও ভবিষ্যৎ পরিকল্পনা' : 'Our Core Ideals & Future Roadmap'} icon={Target} banner={s.bannerUrl} />
      <div className="max-w-7xl mx-auto px-4 py-12 space-y-14">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-white p-8 rounded-2xl border-t-4 border-[#0F2942] shadow-sm">
            <div className="w-14 h-14 rounded-2xl bg-blue-50 text-[#0F2942] flex items-center justify-center mb-4"><Target className="w-7 h-7" /></div>
            <h3 className="text-2xl font-bold text-[#0F2942] mb-3">{bn ? 'আমাদের লক্ষ্য (Mission)' : 'Our Mission'}</h3>
            <p className="text-slate-700 leading-relaxed text-lg whitespace-pre-line">{one('mission')}</p>
          </div>
          <div className="bg-white p-8 rounded-2xl border-t-4 border-emerald-600 shadow-sm">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4"><Sparkles className="w-7 h-7" /></div>
            <h3 className="text-2xl font-bold text-emerald-800 mb-3">{bn ? 'আমাদের উদ্দেশ্য (Vision)' : 'Our Vision'}</h3>
            <p className="text-slate-700 leading-relaxed text-lg whitespace-pre-line">{one('vision')}</p>
          </div>
        </div>
        <div>
          <SectionTitle sub={bn ? 'লক্ষ্য অর্জনে আমাদের কর্মপরিকল্পনা' : 'Our action plan to achieve the mission'}>{bn ? 'লক্ষ্য ও উদ্দেশ্যসমূহ' : 'Goals & Objectives'}</SectionTitle>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {objectives.map((o, i) => (
              <div key={i} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex gap-4 items-start">
                <span className="w-9 h-9 shrink-0 rounded-xl bg-[#0F2942] text-white font-bold flex items-center justify-center">{bn ? toBn(i + 1) : i + 1}</span>
                <p className="text-slate-700 leading-relaxed pt-1">{o}</p>
              </div>
            ))}
          </div>
        </div>
        <div>
          <SectionTitle sub={bn ? 'যে মূল্যবোধ আমরা ধারণ করি' : 'The values we uphold'}>{bn ? 'আমাদের মূল্যবোধ' : 'Core Values'}</SectionTitle>
          <div className="flex flex-wrap gap-3">
            {values.map((v, i) => (
              <span key={i} className="inline-flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold px-5 py-2.5 rounded-full">
                <Star className="w-4 h-4" /> {v}
              </span>
            ))}
          </div>
        </div>
        <div className="rounded-3xl bg-gradient-to-br from-[#0F2942] to-[#0A3A3A] text-white p-8 sm:p-12 text-center relative overflow-hidden">
          <Quote className="absolute left-6 top-4 w-16 h-16 text-white/10" />
          <Heart className="w-8 h-8 mx-auto text-emerald-300 mb-3" />
          <h3 className="text-sm tracking-widest uppercase text-emerald-300 mb-3">{bn ? 'আমাদের অঙ্গীকার' : 'Our Pledge'}</h3>
          <p className="text-xl sm:text-2xl font-medium leading-relaxed max-w-3xl mx-auto relative">{one('pledge')}</p>
        </div>
      </div>
    </div>
  );
}

/* ================================ একাডেমিক তথ্য ================================ */
const GPA = [['A+', '৮০–১০০', '৫.০০'], ['A', '৭০–৭৯', '৪.০০'], ['A−', '৬০–৬৯', '৩.৫০'], ['B', '৫০–৫৯', '৩.০০'], ['C', '৪০–৪৯', '২.০০'], ['D', '৩৩–৩৯', '১.০০'], ['F', '০–৩২', '০.০০']];
const PRI = [['A', '৮০–১০০%', 'অতি উত্তম'], ['B', '৬০–৭৯%', 'উত্তম'], ['C', '৪০–৫৯%', 'সন্তোষজনক'], ['D', '০–৩৯%', 'সহায়তা প্রয়োজন']];
export function AcademicInfoPage({ lang, settings: s, studentStats = [], navigateTo }) {
  const bn = lang === 'bn';
  const text = pickLang(s.academicInfoBn, s.academicInfoEn, bn);
  const facts = [
    [bn ? 'শিক্ষাবর্ষ' : 'Academic Session', s.acadSession, Calendar],
    [bn ? 'বিদ্যালয়ের সময়' : 'School Hours', s.acadTime, Clock],
    [bn ? 'শিফট' : 'Shift', s.acadShift, Layers],
    [bn ? 'সাপ্তাহিক ছুটি' : 'Weekly Holiday', s.acadWeekend, Calendar],
    [bn ? 'শিক্ষার মাধ্যম' : 'Medium', s.acadMedium, BookOpen],
    [bn ? 'শ্রেণিসমূহ' : 'Classes', bn ? '১ম – ১০ম শ্রেণি' : 'Class 1 – 10', GraduationCap],
    [bn ? 'বিভাগ (৯ম–১০ম)' : 'Groups (9–10)', bn ? 'বিজ্ঞান, ব্যবসায় শিক্ষা, মানবিক' : 'Science, Business Studies, Humanities', Layers],
    [bn ? 'শিক্ষাক্রম' : 'Curriculum', bn ? 'জাতীয় শিক্ষাক্রম (NCTB)' : 'National Curriculum (NCTB)', BookOpen],
  ].filter((f) => real(f[1]));
  const exams = listOf(real(s.acadExams) ? s.acadExams : '');
  const defaultExams = bn ? ['অর্ধবার্ষিক পরীক্ষা (৬ষ্ঠ–১০ম)', 'বার্ষিক পরীক্ষা (৬ষ্ঠ–১০ম)', 'প্রাক-নির্বাচনী ও নির্বাচনী পরীক্ষা (১০ম)', 'প্রান্তিক মূল্যায়ন – ১ম, ২য়, ৩য় (১ম–৫ম)'] : ['Half-yearly Exam (Class 6–10)', 'Annual Exam (Class 6–10)', 'Pre-test & Test Exam (Class 10)', 'Terminal Assessment – 1st, 2nd, 3rd (Class 1–5)'];
  const stats = (studentStats || []).filter((r) => real(r.total) || real(r.boys) || real(r.girls));
  const levels = bn
    ? [['প্রাথমিক স্তর', '১ম – ৫ম শ্রেণি', 'তিনটি প্রান্তিকে মূল্যায়ন; ধারাবাহিক ও সামষ্টিক নম্বর যুক্ত হয়ে চূড়ান্ত ফলাফল। গ্রেড A–D।'], ['নিম্ন মাধ্যমিক', '৬ষ্ঠ – ৮ম শ্রেণি', 'অর্ধবার্ষিক ও বার্ষিক পরীক্ষা; জিপিএ (৫.০০ স্কেল) ও মেধাক্রম। ঐচ্ছিক বিষয় ও জাতীয় দিবসে উপস্থিতির নম্বর।'], ['মাধ্যমিক', '৯ম – ১০ম শ্রেণি', 'বিজ্ঞান, ব্যবসায় শিক্ষা ও মানবিক বিভাগ; চতুর্থ বিষয়সহ জিপিএ; ১০ম শ্রেণিতে প্রাক-নির্বাচনী ও নির্বাচনী পরীক্ষা।']]
    : [['Primary', 'Class 1 – 5', 'Assessed in three terminals; continuous and summative marks form the final result. Grades A–D.'], ['Lower Secondary', 'Class 6 – 8', 'Half-yearly and annual exams; GPA (5.00 scale) and merit position. Optional subject included.'], ['Secondary', 'Class 9 – 10', 'Science, Business Studies and Humanities; GPA with 4th subject; pre-test and test exams in Class 10.']];
  return (
    <div>
      <Hero title={bn ? 'একাডেমিক তথ্য' : 'Academic Information'} subtitle={bn ? 'পাঠ্যক্রম, মূল্যায়ন ও একাডেমিক কাঠামো' : 'Curriculum, Assessment & Academic Structure'} icon={BookOpen} banner={s.bannerUrl} />
      <div className="max-w-7xl mx-auto px-4 py-12 space-y-14">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {facts.map((f, i) => <Fact key={i} label={f[0]} value={f[1]} icon={f[2]} />)}
        </div>
        {text && (
          <article className="bg-white p-6 sm:p-10 rounded-2xl border border-slate-200 shadow-sm">
            <SectionTitle>{bn ? 'বিস্তারিত' : 'Details'}</SectionTitle>
            <Prose text={text} />
          </article>
        )}
        <div>
          <SectionTitle sub={bn ? 'শ্রেণিস্তর অনুযায়ী পাঠদান ও মূল্যায়ন' : 'Teaching & assessment by level'}>{bn ? 'শিক্ষা কাঠামো' : 'Education Structure'}</SectionTitle>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {levels.map((l, i) => (
              <div key={i} className="bg-white p-6 rounded-2xl border-t-4 border-emerald-500 border-x border-b border-slate-200 shadow-sm">
                <h4 className="font-bold text-lg text-[#0F2942]">{l[0]}</h4>
                <p className="text-emerald-700 text-sm font-semibold mb-2">{l[1]}</p>
                <p className="text-slate-600 text-sm leading-relaxed">{l[2]}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
            <SectionTitle>{bn ? 'পরীক্ষাসমূহ' : 'Examinations'}</SectionTitle>
            <ul className="space-y-3">
              {(exams.length ? exams : defaultExams).map((e, i) => (
                <li key={i} className="flex gap-3 items-start text-slate-700"><CheckCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />{e}</li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-3 mt-6">
              <button onClick={() => navigateTo('class-routine')} className="text-sm font-semibold bg-slate-100 hover:bg-emerald-50 px-4 py-2 rounded-xl">{bn ? 'ক্লাস রুটিন' : 'Class Routine'}</button>
              <button onClick={() => navigateTo('exam-routine')} className="text-sm font-semibold bg-slate-100 hover:bg-emerald-50 px-4 py-2 rounded-xl">{bn ? 'পরীক্ষার রুটিন' : 'Exam Routine'}</button>
              <button onClick={() => navigateTo('exam-results')} className="text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl">{bn ? 'ফলাফল দেখুন' : 'Check Results'}</button>
            </div>
          </div>
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
            <div>
              <SectionTitle>{bn ? 'গ্রেডিং পদ্ধতি (৬ষ্ঠ–১০ম)' : 'Grading (Class 6–10)'}</SectionTitle>
              <div className="overflow-x-auto"><table className="w-full text-sm text-center">
                <thead><tr className="bg-slate-100"><th className="p-2">{bn ? 'গ্রেড' : 'Grade'}</th><th className="p-2">{bn ? 'নম্বর (%)' : 'Marks (%)'}</th><th className="p-2">{bn ? 'গ্রেড পয়েন্ট' : 'GP'}</th></tr></thead>
                <tbody>{GPA.map((g, i) => <tr key={i} className="border-t border-slate-100"><td className="p-2 font-bold">{g[0]}</td><td className="p-2">{g[1]}</td><td className="p-2">{g[2]}</td></tr>)}</tbody>
              </table></div>
            </div>
            <div>
              <h4 className="font-bold text-[#0F2942] mb-2">{bn ? 'প্রাথমিক স্তর (১ম–৫ম)' : 'Primary (Class 1–5)'}</h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PRI.map((g, i) => <div key={i} className="bg-slate-50 rounded-xl p-3 text-center"><p className="font-extrabold text-lg text-emerald-700">{g[0]}</p><p className="text-xs text-slate-600">{g[1]}</p><p className="text-[11px] text-slate-500">{g[2]}</p></div>)}
              </div>
            </div>
          </div>
        </div>
        {stats.length > 0 && (
          <div>
            <SectionTitle>{bn ? 'শ্রেণিভিত্তিক শিক্ষার্থী সংখ্যা' : 'Students by Class'}</SectionTitle>
            <div className="overflow-x-auto bg-white rounded-2xl border border-slate-200"><table className="w-full text-sm text-center">
              <thead><tr className="bg-slate-100"><th className="p-3">{bn ? 'শ্রেণি' : 'Class'}</th><th className="p-3">{bn ? 'ছাত্র' : 'Boys'}</th><th className="p-3">{bn ? 'ছাত্রী' : 'Girls'}</th><th className="p-3">{bn ? 'মোট' : 'Total'}</th></tr></thead>
              <tbody>{stats.map((r, i) => <tr key={i} className="border-t border-slate-100"><td className="p-3 font-bold">{bn ? toBn(r.className) : r.className}</td><td className="p-3">{real(r.boys) ? r.boys : '—'}</td><td className="p-3">{real(r.girls) ? r.girls : '—'}</td><td className="p-3 font-bold">{real(r.total) ? r.total : '—'}</td></tr>)}</tbody>
            </table></div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ================================ অবকাঠামো ================================ */
export const INFRA_FIELDS = [
  ['land', 'জমির পরিমাণ', 'Land Area', 'যেমন: ২.৫ একর'],
  ['buildings', 'ভবন সংখ্যা', 'Buildings', 'যেমন: ৩টি'],
  ['classrooms', 'শ্রেণিকক্ষ', 'Classrooms', 'যেমন: ১৫টি'],
  ['multimedia', 'মাল্টিমিডিয়া ক্লাসরুম', 'Multimedia Classrooms', 'যেমন: ৪টি'],
  ['scienceLab', 'বিজ্ঞানাগার', 'Science Lab', 'যেমন: ১টি (পদার্থ, রসায়ন, জীববিজ্ঞান)'],
  ['ictLab', 'আইসিটি / কম্পিউটার ল্যাব', 'ICT Lab', 'যেমন: ১টি'],
  ['computers', 'কম্পিউটার সংখ্যা', 'Computers', 'যেমন: ২০টি'],
  ['libraryBooks', 'পাঠাগারে বই', 'Library Books', 'যেমন: ২,৫০০টি'],
  ['playground', 'খেলার মাঠ', 'Playground', 'যেমন: ১টি, আয়তন ...'],
  ['toiletBoys', 'ছাত্রদের টয়লেট', "Boys' Toilets", 'যেমন: ৪টি'],
  ['toiletGirls', 'ছাত্রীদের টয়লেট', "Girls' Toilets", 'যেমন: ৪টি'],
  ['water', 'বিশুদ্ধ পানির ব্যবস্থা', 'Drinking Water', 'যেমন: ৩টি নলকূপ'],
  ['electricity', 'বিদ্যুৎ / সৌরবিদ্যুৎ', 'Electricity', 'যেমন: আছে, সৌর প্যানেলসহ'],
  ['internet', 'ইন্টারনেট সংযোগ', 'Internet', 'যেমন: ব্রডব্যান্ড, ওয়াই-ফাই'],
  ['prayerRoom', 'নামাজ / প্রার্থনা কক্ষ', 'Prayer Room', 'যেমন: ১টি'],
  ['commonRoom', 'ছাত্রী কমন রুম', "Girls' Common Room", 'যেমন: আছে'],
  ['ramp', 'প্রতিবন্ধীবান্ধব র‍্যাম্প', 'Accessibility Ramp', 'যেমন: আছে'],
  ['boundary', 'সীমানাপ্রাচীর', 'Boundary Wall', 'যেমন: আছে'],
];
export function FacilitiesPage({ lang, facilities = [], infra = {} }) {
  const bn = lang === 'bn';
  const stats = INFRA_FIELDS.filter((f) => real(infra[f[0]])).map((f) => ({ label: bn ? f[1] : f[2], value: infra[f[0]] }));
  const list = (facilities || []).filter((f) => real(bn ? f.titleBn : f.titleEn || f.titleBn) && (real(f.descBn) || real(f.descEn) || f.photo));
  return (
    <div>
      <Hero title={bn ? 'অবকাঠামো ও সুবিধাসমূহ' : 'Infrastructure & Facilities'} subtitle={bn ? 'শিক্ষা সহায়ক অবকাঠামো ও ক্যাম্পাস সুবিধা' : 'Educational infrastructure & campus facilities'} icon={Building2} />
      <div className="max-w-7xl mx-auto px-4 py-12 space-y-12">
        {stats.length > 0 && (
          <div>
            <SectionTitle>{bn ? 'এক নজরে অবকাঠামো' : 'Infrastructure at a Glance'}</SectionTitle>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {stats.map((x, i) => (
                <div key={i} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <p className="text-xs text-slate-500">{x.label}</p>
                  <p className="text-xl font-extrabold text-[#0F2942] mt-1 break-words">{x.value}</p>
                </div>
              ))}
            </div>
          </div>
        )}
        {list.length > 0 && (
          <div>
            <SectionTitle>{bn ? 'সুবিধাসমূহ' : 'Facilities'}</SectionTitle>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {list.map((fac) => {
                const desc = bn ? fac.descBn : fac.descEn || fac.descBn;
                return (
                  <div key={fac.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                    {fac.photo && <img src={fac.photo} alt="" className="w-full h-52 object-cover" />}
                    <div className="p-6">
                      <h3 className="text-xl font-bold text-[#0F2942] mb-2">{bn ? fac.titleBn : fac.titleEn || fac.titleBn}</h3>
                      {real(desc) && <p className="text-slate-600 leading-relaxed whitespace-pre-line">{desc}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {stats.length === 0 && list.length === 0 && <Empty text={bn ? 'অবকাঠামোর তথ্য শীঘ্রই যুক্ত করা হবে।' : 'Infrastructure details will be added soon.'} />}
      </div>
    </div>
  );
}

/* ================================== অর্জন ================================== */
export const realAch = (a) => real(a.titleBn) || real(a.titleEn);
export function AchievementsPage({ lang, achievements = [] }) {
  const bn = lang === 'bn';
  const list = (achievements || []).filter(realAch).slice().sort((a, b) => parseInt(toEn(b.year), 10) - parseInt(toEn(a.year), 10));
  return (
    <div>
      <Hero title={bn ? 'অর্জন ও সাফল্য' : 'Achievements'} subtitle={bn ? 'বিদ্যালয়ের গৌরবময় অর্জনসমূহ' : 'Milestones we are proud of'} icon={Trophy} />
      <div className="max-w-5xl mx-auto px-4 py-12">
        {list.length === 0 ? (
          <Empty text={bn ? 'অর্জনের তথ্য শীঘ্রই যুক্ত করা হবে।' : 'Achievements will be added soon.'} />
        ) : (
          <div className="space-y-6">
            {list.map((a) => (
              <div key={a.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden grid grid-cols-1 sm:grid-cols-12">
                {a.photo && <img src={a.photo} alt="" className="sm:col-span-4 w-full h-48 sm:h-full object-cover" />}
                <div className={`p-6 ${a.photo ? 'sm:col-span-8' : 'sm:col-span-12'}`}>
                  <div className="flex items-center gap-3 mb-2">
                    <span className="p-2 rounded-lg bg-amber-50 text-amber-600"><Award className="w-5 h-5" /></span>
                    {real(a.year) && <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#0F2942] text-white">{a.year}</span>}
                  </div>
                  <h3 className="text-xl font-bold text-slate-900">{bn ? a.titleBn : a.titleEn || a.titleBn}</h3>
                  {real(bn ? a.descBn : a.descEn || a.descBn) && <p className="text-slate-600 mt-2 leading-relaxed whitespace-pre-line">{bn ? a.descBn : a.descEn || a.descBn}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================= শিক্ষক ও কর্মচারী ============================= */
export function TeacherCard({ teacher, lang }) {
  const bn = lang === 'bn';
  const lead = tierOf(teacher) < 3;
  return (
    <div className={`bg-white rounded-2xl border shadow-sm overflow-hidden hover:shadow-md transition ${lead ? 'border-emerald-300 ring-1 ring-emerald-200' : 'border-slate-200'}`}>
      <div className="aspect-[4/5] bg-slate-100 flex items-center justify-center overflow-hidden">
        {teacher.photoUrl ? <img src={teacher.photoUrl} alt={teacher.nameBn} className="w-full h-full object-cover object-top" /> : <Users className="w-14 h-14 text-slate-300" />}
      </div>
      <div className="p-5">
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">{bn ? teacher.designationBn : teacher.designationEn || teacher.designationBn}</span>
        <h4 className="font-bold text-lg text-[#0F2942] mt-2">{bn ? teacher.nameBn : teacher.nameEn || teacher.nameBn}</h4>
        <div className="mt-3 space-y-1.5 text-xs text-slate-600">
          {teacher.qualification && <p><strong>{bn ? 'শিক্ষাগত যোগ্যতা:' : 'Qualification:'}</strong> {teacher.qualification}</p>}
          {teacher.subject && <p><strong>{bn ? 'বিষয়:' : 'Subject:'}</strong> {teacher.subject}</p>}
          {teacher.contact && <p><strong>{bn ? 'যোগাযোগ:' : 'Contact:'}</strong> {teacher.contact}</p>}
        </div>
      </div>
    </div>
  );
}
export function TeachersPage({ lang, teachers = [] }) {
  const bn = lang === 'bn';
  const [tab, setTab] = useState('teacher');
  const T = orderedTeachers(teachers, 'teacher');
  const S = orderedTeachers(teachers, 'staff');
  const list = tab === 'teacher' ? T : S;
  const tabBtn = (id, label, n) => (
    <button onClick={() => setTab(id)} className={`px-6 py-3 rounded-xl text-sm font-bold transition ${tab === id ? 'bg-[#0F2942] text-white shadow' : 'bg-white text-slate-700 border border-slate-200 hover:bg-emerald-50'}`}>
      {label} <span className={`ml-1.5 text-xs px-2 py-0.5 rounded-full ${tab === id ? 'bg-white/20' : 'bg-slate-100'}`}>{bn ? toBn(n) : n}</span>
    </button>
  );
  return (
    <div>
      <Hero title={bn ? 'শিক্ষক ও কর্মচারী' : 'Faculty & Staff'} subtitle={bn ? 'সম্মানিত শিক্ষক ও কর্মচারীবৃন্দের তালিকা' : 'Directory of Faculty & Staff'} icon={Users} />
      <div className="max-w-7xl mx-auto px-4 py-10">
        <div className="flex flex-wrap gap-3 mb-8">
          {tabBtn('teacher', bn ? 'শিক্ষকবৃন্দ' : 'Teachers', T.length)}
          {tabBtn('staff', bn ? 'কর্মচারীবৃন্দ' : 'Staff', S.length)}
        </div>
        {list.length === 0 ? (
          <Empty text={bn ? 'এই তালিকায় এখনো কেউ যুক্ত হননি।' : 'No one has been added to this list yet.'} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {list.map((t) => <TeacherCard key={t.id} teacher={t} lang={lang} />)}
          </div>
        )}
      </div>
    </div>
  );
}
