// @ts-nocheck
import React, { useState, useEffect, useRef } from 'react';
import { Edit2, Trash2, ChevronUp, ChevronDown, Plus, Upload, FileText, X } from 'lucide-react';
import { ImageUploadField } from './ImageUploadField';
import { fetchSchoolMeta } from '../firebase/results';
import { real, orderedTeachers, moveTeacher, groupOf, tierOf, INFRA_FIELDS } from './SitePages';

const inputCls = 'w-full border border-slate-300 rounded-xl px-3.5 py-2 text-sm bg-white';
const Txt = ({ label, value, onChange, rows, ph, type = 'text', className = '' }) => (
  <div className={className}>
    {label && <label className="block text-xs font-bold text-slate-700 mb-1">{label}</label>}
    {rows ? (
      <textarea rows={rows} value={value || ''} placeholder={ph} onChange={(e) => onChange(e.target.value)} className={inputCls} />
    ) : (
      <input type={type} value={value || ''} placeholder={ph} onChange={(e) => onChange(e.target.value)} className={inputCls} />
    )}
  </div>
);
const Card = ({ title, hint, children }) => (
  <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
    {title && <h3 className="font-bold text-lg text-[#0F2942]">{title}</h3>}
    {hint && <p className="text-xs text-slate-500 -mt-2">{hint}</p>}
    {children}
  </div>
);

/* সেটিংসের ফর্ম: টাইপ করলে একটু পরে নিজে থেকে siteData-তে যায়, ট্যাব বদলালেও হারায় না */
export function useSettingsDraft(siteData, setSiteData) {
  const [form, setForm] = useState(siteData.settings);
  const ref = useRef(form);
  const dirty = useRef(false);
  const set = (k, v) => {
    dirty.current = true;
    setForm((f) => {
      const n = { ...f, [k]: v };
      ref.current = n;
      return n;
    });
  };
  const replace = (n) => {
    dirty.current = true;
    ref.current = n;
    setForm(n);
  };
  useEffect(() => {
    if (!dirty.current) return;
    const id = setTimeout(() => {
      dirty.current = false;
      setSiteData((prev) => ({ ...prev, settings: ref.current }));
    }, 500);
    return () => clearTimeout(id);
  }, [form]);
  useEffect(
    () => () => {
      if (dirty.current) {
        dirty.current = false;
        setSiteData((prev) => ({ ...prev, settings: ref.current }));
      }
    },
    []
  );
  return [form, set, replace];
}

/* ============================== শিক্ষক ও কর্মচারী ============================== */
const DESIGNATIONS = ['প্রধান শিক্ষক', 'সহকারী প্রধান শিক্ষক', 'সিনিয়র সহকারী শিক্ষক', 'সহকারী শিক্ষক', 'সহকারী শিক্ষক (কম্পিউটার)', 'অফিস সহকারী', 'কম্পিউটার অপারেটর', 'অফিস সহায়ক', 'আয়া', 'নৈশপ্রহরী', 'পরিচ্ছন্নতাকর্মী'];
export function AdminTeachersManager({ lang, siteData, setSiteData, showToast }) {
  const bn = lang === 'bn';
  const EMPTY = { nameBn: '', nameEn: '', designationBn: '', designationEn: '', qualification: '', subject: '', contact: '', photoUrl: '', group: 'auto' };
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [filter, setFilter] = useState('all');
  const setF = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const all = siteData.teachers || [];
  const setList = (fn) => setSiteData((prev) => ({ ...prev, teachers: fn(prev.teachers || []) }));

  const importFromPortal = async () => {
    try {
      const m = await fetchSchoolMeta();
      if (!m) return showToast(bn ? 'পোর্টালে এখনো তথ্য প্রকাশিত হয়নি। ফলাফল পোর্টালে একবার লগইন করুন।' : 'No data from the result portal yet.', 'error');
      const bnD = (v) => String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
      const have = new Set(all.map((x) => (x.nameBn || '').trim()));
      const byName = new Map();
      const note = (name, key) => {
        const n = (name || '').trim();
        if (!n || have.has(n)) return;
        if (!byName.has(n)) byName.set(n, { head: false, asst: false, classes: [] });
        const o = byName.get(n);
        if (key === 'head') o.head = true;
        else if (key === 'asst') o.asst = true;
        else o.classes.push(key);
      };
      note(m.head, 'head');
      note(m.asst, 'asst');
      Object.keys(m.classTeachers || {}).sort((a, b) => Number(a) - Number(b)).forEach((c) => note(m.classTeachers[c].name, c));
      const added = [];
      byName.forEach((o, n) => {
        const b = [], e = [];
        if (o.head) { b.push('প্রধান শিক্ষক'); e.push('Headmaster'); }
        if (o.asst) { b.push('সহকারী প্রধান শিক্ষক'); e.push('Assistant Headmaster'); }
        if (o.classes.length) { b.push('শ্রেণি শিক্ষক – শ্রেণি ' + o.classes.map(bnD).join(', ')); e.push('Class Teacher – Class ' + o.classes.join(', ')); }
        added.push({ id: `teacher-${Date.now()}-${added.length}`, nameBn: n, nameEn: n, designationBn: b.join(' ও '), designationEn: e.join(' & '), qualification: '', subject: '', contact: '', photoUrl: '', group: 'teacher', source: 'portal' });
      });
      setSiteData((prev) => {
        const s = { ...prev.settings };
        if (m.eiin && !real(s.eiin)) s.eiin = m.eiin;
        if (m.head && !real(s.headmasterNameBn)) s.headmasterNameBn = m.head;
        return { ...prev, settings: s, teachers: [...(prev.teachers || []), ...added] };
      });
      showToast(bn ? `ফলাফল পোর্টাল থেকে ${bnD(added.length)} জন যুক্ত হয়েছে। প্রধান শিক্ষক/সহকারী প্রধান শিক্ষক নিজে থেকে সবার উপরে থাকবে।` : `${added.length} imported.`);
    } catch {
      showToast(bn ? 'পোর্টাল থেকে তথ্য আনা যায়নি' : 'Could not import from the portal', 'error');
    }
  };

  const reset = () => { setEditingId(null); setForm(EMPTY); };
  const edit = (x) => {
    setEditingId(x.id);
    setForm({ ...EMPTY, ...x, group: x.group === 'staff' || x.group === 'teacher' ? x.group : 'auto' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const submit = (e) => {
    e.preventDefault();
    const rec = { ...form, nameEn: form.nameEn || form.nameBn, designationEn: form.designationEn || form.designationBn };
    if (rec.group === 'auto') delete rec.group;
    if (editingId) {
      setList((l) => l.map((x) => (x.id === editingId ? { ...x, ...rec, group: rec.group } : x)));
      showToast(bn ? 'তথ্য আপডেট হয়েছে!' : 'Updated!');
    } else {
      setList((l) => [...l, { ...rec, id: `teacher-${Date.now()}` }]);
      showToast(bn ? 'যুক্ত হয়েছে!' : 'Added!');
    }
    reset();
  };

  const view = filter === 'all' ? [...orderedTeachers(all, 'teacher'), ...orderedTeachers(all, 'staff')] : orderedTeachers(all, filter);
  const bucketOf = (t) => orderedTeachers(all, groupOf(t)).filter((x) => tierOf(x) === tierOf(t));
  const nT = orderedTeachers(all, 'teacher').length;
  const nS = orderedTeachers(all, 'staff').length;
  const fb = (id, label) => (
    <button type="button" onClick={() => setFilter(id)} className={`px-4 py-2 rounded-xl text-xs font-bold ${filter === id ? 'bg-[#0F2942] text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>{label}</button>
  );

  return (
    <div className="space-y-6">
      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-emerald-900 max-w-xl">
          {bn ? 'ফলাফল পোর্টালে দেওয়া প্রধান শিক্ষক, সহকারী প্রধান শিক্ষক ও শ্রেণি শিক্ষকদের নাম এখানে আনুন। তারপর ছবি ও বিস্তারিত যোগ করুন।' : 'Import names entered in the result portal, then add photos and details.'}
        </p>
        <button type="button" onClick={importFromPortal} className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold px-4 py-2.5 rounded-xl">{bn ? 'ফলাফল পোর্টাল থেকে আনুন' : 'Import from Result Portal'}</button>
      </div>

      <form onSubmit={submit} className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
        <h3 className="font-bold text-lg text-[#0F2942]">{editingId ? (bn ? 'তথ্য সম্পাদনা করুন' : 'Edit Profile') : (bn ? 'শিক্ষক / কর্মচারী যুক্ত করুন' : 'Add Teacher / Staff')}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">{bn ? 'ধরন' : 'Type'}</label>
            <select value={form.group} onChange={(e) => setF('group', e.target.value)} className={inputCls}>
              <option value="auto">{bn ? 'স্বয়ংক্রিয় (পদবি দেখে)' : 'Auto (from designation)'}</option>
              <option value="teacher">{bn ? 'শিক্ষক' : 'Teacher'}</option>
              <option value="staff">{bn ? 'কর্মচারী' : 'Staff'}</option>
            </select>
          </div>
          <Txt label={bn ? 'নাম (বাংলা) *' : 'Name (Bangla) *'} value={form.nameBn} onChange={(v) => setF('nameBn', v)} />
          <Txt label="Full Name (English)" value={form.nameEn} onChange={(v) => setF('nameEn', v)} />
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">{bn ? 'পদবি (বাংলা) *' : 'Designation *'}</label>
            <input list="desig" required value={form.designationBn} onChange={(e) => setF('designationBn', e.target.value)} className={inputCls} placeholder="যেমন: সহকারী শিক্ষক / আয়া" />
            <datalist id="desig">{DESIGNATIONS.map((d) => <option key={d} value={d} />)}</datalist>
          </div>
          <Txt label="Designation (English)" value={form.designationEn} onChange={(v) => setF('designationEn', v)} />
          <Txt label={bn ? 'শিক্ষাগত যোগ্যতা' : 'Qualification'} value={form.qualification} onChange={(v) => setF('qualification', v)} />
          <Txt label={bn ? 'পাঠদানের বিষয় (শিক্ষকদের জন্য)' : 'Subject (teachers)'} value={form.subject} onChange={(v) => setF('subject', v)} />
          <Txt label={bn ? 'যোগাযোগ (মোবাইল/ইমেইল)' : 'Contact'} value={form.contact} onChange={(v) => setF('contact', v)} />
          <ImageUploadField label={bn ? 'ছবি' : 'Photo'} value={form.photoUrl} onChange={(v) => setF('photoUrl', v)} maxDim={480} aspect={0.8} quality={0.82} className="sm:col-span-2" />
        </div>
        <div className="flex gap-2">
          <button type="submit" className="bg-emerald-600 text-white text-xs font-bold px-5 py-2.5 rounded-xl">{editingId ? (bn ? 'আপডেট করুন' : 'Update') : (bn ? 'সংরক্ষণ করুন' : 'Save')}</button>
          {editingId && <button type="button" onClick={reset} className="bg-slate-100 text-slate-700 text-xs font-bold px-5 py-2.5 rounded-xl">{bn ? 'বাতিল' : 'Cancel'}</button>}
        </div>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        {fb('all', `${bn ? 'সব' : 'All'} (${all.length})`)}
        {fb('teacher', `${bn ? 'শিক্ষক' : 'Teachers'} (${nT})`)}
        {fb('staff', `${bn ? 'কর্মচারী' : 'Staff'} (${nS})`)}
        <button type="button" onClick={() => { setList((l) => l.map(({ order, ...r }) => r)); showToast(bn ? 'হাতে ঠিক করা ক্রম মুছে স্বয়ংক্রিয় ক্রমে ফেরানো হয়েছে' : 'Manual order cleared'); }} className="ml-auto text-xs font-semibold text-slate-600 underline">
          {bn ? 'স্বয়ংক্রিয় ক্রমে ফেরান' : 'Reset order'}
        </button>
      </div>
      <p className="text-xs text-slate-500 -mt-3">{bn ? 'প্রধান শিক্ষক ও সহকারী প্রধান শিক্ষক নিজে থেকেই সবার উপরে থাকেন। বাকিদের ▲ ▼ দিয়ে ক্রম ঠিক করুন। শিক্ষক ও কর্মচারী ওয়েবসাইটে আলাদা ট্যাবে দেখাবে।' : 'Headmaster and assistant headmaster always stay on top; reorder others with the arrows.'}</p>

      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {view.length === 0 ? (
          <p className="p-6 text-sm text-slate-500 text-center">{bn ? 'এখনো কেউ যুক্ত হয়নি।' : 'Nobody added yet.'}</p>
        ) : (
          view.map((t, n) => {
            const b = bucketOf(t);
            const i = b.findIndex((x) => x.id === t.id);
            const fixed = tierOf(t) < 3;
            return (
              <div key={t.id} className="p-4 flex items-center gap-3">
                <span className="w-7 text-center text-xs font-bold text-slate-400">{n + 1}</span>
                {t.photoUrl ? <img src={t.photoUrl} alt="" className="w-10 h-12 rounded-md object-cover" /> : <div className="w-10 h-12 rounded-md bg-slate-100" />}
                <div className="flex-1 min-w-0">
                  <h4 className="font-bold text-sm truncate">{t.nameBn} <span className="text-slate-500 font-normal">({t.designationBn})</span></h4>
                  <p className="text-xs text-slate-500 truncate">
                    <span className={`px-1.5 py-0.5 rounded mr-1.5 font-semibold ${groupOf(t) === 'staff' ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>{groupOf(t) === 'staff' ? 'কর্মচারী' : 'শিক্ষক'}</span>
                    {[t.qualification, t.subject, t.contact].filter(Boolean).join(' • ')}
                  </p>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  {!fixed && (
                    <>
                      <button type="button" disabled={i <= 0} onClick={() => setList((l) => moveTeacher(l, t.id, -1))} className="p-2 rounded-lg bg-slate-100 disabled:opacity-30" title="উপরে"><ChevronUp className="w-4 h-4" /></button>
                      <button type="button" disabled={i >= b.length - 1} onClick={() => setList((l) => moveTeacher(l, t.id, 1))} className="p-2 rounded-lg bg-slate-100 disabled:opacity-30" title="নিচে"><ChevronDown className="w-4 h-4" /></button>
                    </>
                  )}
                  {fixed && <span className="text-[10px] font-bold text-emerald-700 self-center px-2">📌 উপরে স্থির</span>}
                  <button type="button" onClick={() => edit(t)} className="p-2 rounded-lg bg-emerald-50 text-emerald-700"><Edit2 className="w-4 h-4" /></button>
                  <button type="button" onClick={() => { if (window.confirm(bn ? 'মুছে ফেলবেন?' : 'Delete?')) setList((l) => l.filter((x) => x.id !== t.id)); }} className="p-2 rounded-lg bg-rose-50 text-rose-700"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/* ================================ সাধারণ তালিকা এডিটর ================================ */
function CrudList({ title, hint, items, save, fields, prefix, showToast, lang, rowTitle, rowSub, addLabel }) {
  const bn = lang === 'bn';
  const empty = Object.fromEntries(fields.map((f) => [f.k, '']));
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState(null);
  const submit = (e) => {
    e.preventDefault();
    if (editId) save(items.map((x) => (x.id === editId ? { ...x, ...form } : x)));
    else save([...items, { ...form, id: `${prefix}-${Date.now()}` }]);
    showToast(bn ? 'সংরক্ষিত হয়েছে' : 'Saved');
    setForm(empty);
    setEditId(null);
  };
  const edit = (x) => {
    setEditId(x.id);
    setForm(Object.fromEntries(fields.map((f) => [f.k, f.k === 'photo' || real(x[f.k]) ? x[f.k] || '' : ''])));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const a = items.slice();
    [a[i], a[j]] = [a[j], a[i]];
    save(a);
  };
  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
        <h3 className="font-bold text-lg text-[#0F2942]">{editId ? (bn ? 'সম্পাদনা' : 'Edit') : title}</h3>
        {hint && <p className="text-xs text-slate-500 -mt-2">{hint}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {fields.map((f) =>
            f.type === 'photo' ? (
              <ImageUploadField key={f.k} label={f.label} value={form[f.k]} onChange={(v) => setForm((s) => ({ ...s, [f.k]: v }))} maxDim={900} quality={0.8} className="sm:col-span-2" />
            ) : (
              <Txt key={f.k} label={f.label} value={form[f.k]} rows={f.rows} ph={f.ph} onChange={(v) => setForm((s) => ({ ...s, [f.k]: v }))} className={f.rows ? 'sm:col-span-2' : ''} />
            )
          )}
        </div>
        <div className="flex gap-2">
          <button type="submit" className="bg-emerald-600 text-white text-xs font-bold px-5 py-2.5 rounded-xl inline-flex items-center gap-1.5"><Plus className="w-4 h-4" />{editId ? (bn ? 'আপডেট' : 'Update') : addLabel}</button>
          {editId && <button type="button" onClick={() => { setEditId(null); setForm(empty); }} className="bg-slate-100 text-xs font-bold px-5 py-2.5 rounded-xl">{bn ? 'বাতিল' : 'Cancel'}</button>}
        </div>
      </form>
      <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {items.length === 0 && <p className="p-6 text-sm text-slate-500 text-center">{bn ? 'এখনো কিছু যুক্ত হয়নি।' : 'Nothing added yet.'}</p>}
        {items.map((x, i) => (
          <div key={x.id} className="p-4 flex items-center gap-3">
            {x.photo && <img src={x.photo} alt="" className="w-14 h-12 rounded-md object-cover" />}
            <div className="flex-1 min-w-0">
              <h4 className="font-bold text-sm truncate">{rowTitle(x)}</h4>
              <p className="text-xs text-slate-500 truncate">{rowSub(x)}</p>
            </div>
            <div className="flex gap-1.5 shrink-0">
              <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="p-2 rounded-lg bg-slate-100 disabled:opacity-30"><ChevronUp className="w-4 h-4" /></button>
              <button type="button" disabled={i === items.length - 1} onClick={() => move(i, 1)} className="p-2 rounded-lg bg-slate-100 disabled:opacity-30"><ChevronDown className="w-4 h-4" /></button>
              <button type="button" onClick={() => edit(x)} className="p-2 rounded-lg bg-emerald-50 text-emerald-700"><Edit2 className="w-4 h-4" /></button>
              <button type="button" onClick={() => { if (window.confirm(bn ? 'মুছে ফেলবেন?' : 'Delete?')) save(items.filter((y) => y.id !== x.id)); }} className="p-2 rounded-lg bg-rose-50 text-rose-700"><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ===================================== অর্জন ===================================== */
export function AdminAchievementsManager({ lang, siteData, setSiteData, showToast }) {
  const bn = lang === 'bn';
  return (
    <CrudList
      lang={lang} showToast={showToast} prefix="ach" addLabel={bn ? 'অর্জন যুক্ত করুন' : 'Add Achievement'}
      title={bn ? 'নতুন অর্জন যুক্ত করুন' : 'Add New Achievement'}
      hint={bn ? 'যেমন: এসএসসিতে জিপিএ-৫ প্রাপ্ত, উপজেলা ক্রীড়া প্রতিযোগিতায় চ্যাম্পিয়ন, বিজ্ঞান মেলায় পুরস্কার। ওয়েবসাইটে সাল অনুযায়ী (নতুন আগে) দেখাবে।' : ''}
      items={siteData.achievements || []}
      save={(list) => setSiteData((p) => ({ ...p, achievements: list }))}
      fields={[
        { k: 'year', label: bn ? 'সাল *' : 'Year *', ph: 'যেমন: ২০২৫' },
        { k: 'titleBn', label: bn ? 'শিরোনাম (বাংলা) *' : 'Title (Bangla) *' },
        { k: 'titleEn', label: 'Title (English)' },
        { k: 'descBn', label: bn ? 'বিবরণ (বাংলা)' : 'Description (Bangla)', rows: 3 },
        { k: 'descEn', label: 'Description (English)', rows: 2 },
        { k: 'photo', label: bn ? 'ছবি (ঐচ্ছিক)' : 'Photo (optional)', type: 'photo' },
      ]}
      rowTitle={(x) => `${real(x.year) ? x.year + ' — ' : ''}${real(x.titleBn) ? x.titleBn : '[নমুনা — সম্পাদনা বা মুছে ফেলুন]'}`}
      rowSub={(x) => (real(x.descBn) ? x.descBn : '')}
    />
  );
}

/* ================================ অবকাঠামো ও সুবিধা ================================ */
export function AdminInfraManager({ lang, siteData, setSiteData, showToast }) {
  const bn = lang === 'bn';
  const [infra, setInfra] = useState(siteData.infra || {});
  const ref = useRef(infra);
  const dirty = useRef(false);
  const set = (k, v) => {
    dirty.current = true;
    setInfra((o) => (ref.current = { ...o, [k]: v }));
  };
  useEffect(() => {
    if (!dirty.current) return;
    const id = setTimeout(() => { dirty.current = false; setSiteData((p) => ({ ...p, infra: ref.current })); }, 500);
    return () => clearTimeout(id);
  }, [infra]);
  useEffect(() => () => { if (dirty.current) { dirty.current = false; setSiteData((p) => ({ ...p, infra: ref.current })); } }, []);
  return (
    <div className="space-y-8">
      <Card title={bn ? 'অবকাঠামোগত তথ্য' : 'Infrastructure Details'} hint={bn ? 'যেটার তথ্য আছে শুধু সেটাই লিখুন; ফাঁকা ঘর ওয়েবসাইটে দেখাবে না। লেখা নিজে থেকেই সংরক্ষিত হয়।' : 'Fill only what applies; empty fields are hidden on the website.'}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {INFRA_FIELDS.map(([k, b, e, ph]) => (
            <Txt key={k} label={bn ? b : e} value={infra[k]} ph={ph} onChange={(v) => set(k, v)} />
          ))}
        </div>
      </Card>
      <div>
        <h3 className="font-bold text-lg text-[#0F2942] mb-3">{bn ? 'সুবিধা ও স্থাপনা (ছবিসহ)' : 'Facilities (with photos)'}</h3>
        <CrudList
          lang={lang} showToast={showToast} prefix="fac" addLabel={bn ? 'সুবিধা যুক্ত করুন' : 'Add Facility'}
          title={bn ? 'নতুন সুবিধা যুক্ত করুন' : 'Add Facility'}
          hint={bn ? 'যেমন: পাঠাগার, বিজ্ঞানাগার, আইসিটি ল্যাব, খেলার মাঠ, মসজিদ, ছাত্রী কমন রুম।' : ''}
          items={siteData.facilities || []}
          save={(list) => setSiteData((p) => ({ ...p, facilities: list }))}
          fields={[
            { k: 'titleBn', label: bn ? 'নাম (বাংলা) *' : 'Title (Bangla) *' },
            { k: 'titleEn', label: 'Title (English)' },
            { k: 'descBn', label: bn ? 'বিবরণ (বাংলা)' : 'Description (Bangla)', rows: 3 },
            { k: 'descEn', label: 'Description (English)', rows: 2 },
            { k: 'photo', label: bn ? 'ছবি (ঐচ্ছিক)' : 'Photo (optional)', type: 'photo' },
          ]}
          rowTitle={(x) => x.titleBn}
          rowSub={(x) => (real(x.descBn) ? x.descBn : '[বিবরণ যুক্ত করুন]')}
        />
      </div>
    </div>
  );
}

/* ========================= পরিচিতি, ইতিহাস, লক্ষ্য ও একাডেমিক ========================= */
export function AdminSchoolInfoManager({ lang, siteData, setSiteData, showToast }) {
  const bn = lang === 'bn';
  const [form, set] = useSettingsDraft(siteData, setSiteData);
  const [sec, setSec] = useState('about');
  const clean = (k) => (real(form[k]) ? form[k] : '');
  const T = (k, label, rows, ph) => <Txt key={k} label={label} value={clean(k)} rows={rows} ph={ph} onChange={(v) => set(k, v)} />;
  const tabs = [['about', 'পরিচিতি'], ['history', 'ইতিহাস'], ['mission', 'লক্ষ্য ও উদ্দেশ্য'], ['academic', 'একাডেমিক তথ্য']];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {tabs.map(([id, l]) => (
          <button key={id} type="button" onClick={() => setSec(id)} className={`px-5 py-2.5 rounded-xl text-sm font-bold ${sec === id ? 'bg-[#0F2942] text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>{l}</button>
        ))}
      </div>
      <p className="text-xs text-slate-500">{bn ? 'লেখা নিজে থেকেই সংরক্ষিত হয়। নতুন লাইনে গেলে ওয়েবসাইটে নতুন অনুচ্ছেদ হবে।' : 'Changes save automatically. A new line becomes a new paragraph.'}</p>

      {sec === 'about' && (
        <Card title="বিদ্যালয় পরিচিতি">
          {T('aboutTextBn', 'পরিচিতি (বাংলা) — প্রথম অনুচ্ছেদ বড় করে দেখাবে', 8, 'বিদ্যালয়ের সংক্ষিপ্ত পরিচয়, অবস্থান, শিক্ষার্থী ও শিক্ষাকার্যক্রম সম্পর্কে লিখুন...')}
          {T('aboutTextEn', 'About (English)', 5)}
        </Card>
      )}

      {sec === 'history' && (
        <>
          <Card title="প্রতিষ্ঠার ইতিহাস" hint="স্থাপিত সাল সাধারণ সেটিংসে দিলে ‘…বছরের পথচলা’ নিজে থেকে হিসাব হয়ে দেখাবে।">
            {T('historyTextBn', 'ইতিহাস (বাংলা)', 8, 'কীভাবে, কার উদ্যোগে ও কবে বিদ্যালয়টি প্রতিষ্ঠিত হয়েছে...')}
            {T('historyTextEn', 'History (English)', 5)}
          </Card>
          <CrudList
            lang={lang} showToast={showToast} prefix="ms" addLabel="মাইলফলক যুক্ত করুন" title="সময়রেখায় মাইলফলক যুক্ত করুন"
            hint="যেমন: ১৯৬৫ — প্রতিষ্ঠা, ১৯৮০ — সরকারীকরণ, ২০১০ — বিজ্ঞান বিভাগ চালু। ওয়েবসাইটে সাল অনুযায়ী সাজানো থাকবে।"
            items={siteData.milestones || []}
            save={(list) => setSiteData((p) => ({ ...p, milestones: list }))}
            fields={[
              { k: 'year', label: 'সাল *' },
              { k: 'titleBn', label: 'শিরোনাম (বাংলা) *' },
              { k: 'titleEn', label: 'Title (English)' },
              { k: 'descBn', label: 'বিবরণ (বাংলা)', rows: 2 },
              { k: 'descEn', label: 'Description (English)', rows: 2 },
            ]}
            rowTitle={(x) => `${x.year} — ${x.titleBn}`}
            rowSub={(x) => x.descBn || ''}
          />
        </>
      )}

      {sec === 'mission' && (
        <Card title="লক্ষ্য, উদ্দেশ্য, মূল্যবোধ ও অঙ্গীকার" hint="ফাঁকা রাখলে ওয়েবসাইটে সাধারণ নমুনা লেখা দেখাবে; নিজের লেখা দিলে সেটাই দেখাবে। তালিকার প্রতিটি আইটেম আলাদা লাইনে লিখুন।">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {T('missionBn', 'লক্ষ্য (বাংলা)', 4)}
            {T('missionEn', 'Mission (English)', 4)}
            {T('visionBn', 'উদ্দেশ্য / ভিশন (বাংলা)', 4)}
            {T('visionEn', 'Vision (English)', 4)}
            {T('objectivesBn', 'লক্ষ্য-উদ্দেশ্যসমূহের তালিকা (প্রতি লাইনে একটি)', 8)}
            {T('objectivesEn', 'Objectives list (one per line)', 8)}
            {T('valuesBn', 'মূল্যবোধ (প্রতি লাইনে বা কমা দিয়ে)', 3)}
            {T('valuesEn', 'Values (one per line or comma)', 3)}
            {T('pledgeBn', 'অঙ্গীকার (বাংলা)', 3)}
            {T('pledgeEn', 'Pledge (English)', 3)}
          </div>
        </Card>
      )}

      {sec === 'academic' && (
        <Card title="একাডেমিক তথ্য" hint="ফাঁকা ঘর ওয়েবসাইটে দেখাবে না। গ্রেডিং পদ্ধতি ও শিক্ষা কাঠামো নিজে থেকেই দেখায়।">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {T('acadSession', 'শিক্ষাবর্ষ', 1, 'যেমন: ২০২৬')}
            {T('acadTime', 'বিদ্যালয়ের সময়', 1, 'যেমন: সকাল ১০:০০ – বিকাল ৪:০০')}
            {T('acadShift', 'শিফট', 1, 'যেমন: একটি (দিবা)')}
            {T('acadWeekend', 'সাপ্তাহিক ছুটি', 1, 'যেমন: শুক্র ও শনিবার')}
            {T('acadMedium', 'শিক্ষার মাধ্যম', 1, 'যেমন: বাংলা')}
          </div>
          {T('acadExams', 'পরীক্ষাসমূহ (প্রতি লাইনে একটি; ফাঁকা রাখলে স্বয়ংক্রিয় তালিকা)', 4, 'অর্ধবার্ষিক পরীক্ষা — জুন\nবার্ষিক পরীক্ষা — ডিসেম্বর')}
          {T('academicInfoBn', 'অতিরিক্ত বিবরণ (বাংলা)', 6, 'পাঠদান পদ্ধতি, শাখা, অতিরিক্ত ক্লাস, ব্যবহারিক ক্লাস ইত্যাদি')}
          {T('academicInfoEn', 'Additional details (English)', 4)}
        </Card>
      )}
    </div>
  );
}
