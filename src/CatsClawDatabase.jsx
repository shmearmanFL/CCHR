import React, { useState, useMemo, useEffect } from 'react';
import {
  Search, Plus, ShieldAlert, Camera, X, MessageSquare,
  ChevronLeft, ChevronRight, Filter, RotateCcw, AlertTriangle, CheckCircle2
} from 'lucide-react';

// Starter component wired for Vite + Tailwind + Vercel.
// Connect Firestore collections ('reports', 'users', 'questions') in src/firebase.js
// to persist data across devices.

const COOLDOWN_REPORT_MS = 60_000;
const COOLDOWN_QUESTION_MS = 15_000;

function getAgeBracket(birthdayStr) {
  if (!birthdayStr) return 'N/A';
  const dob = new Date(birthdayStr);
  if (Number.isNaN(dob.getTime())) return 'N/A';
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
  if (age < 18) return 'Under 18';
  if (age <= 24) return '18–24';
  if (age <= 34) return '25–34';
  if (age <= 44) return '35–44';
  if (age <= 54) return '45–54';
  return '55+';
}

async function compressImage(file, maxWidth = 600, quality = 0.5) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const STORAGE_KEY = 'cats_claw_reports_v1';

export default function CatsClawDatabase() {
  const [reports, setReports] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [viewMode, setViewMode] = useState('cards');
  const [searchQuery, setSearchQuery] = useState('');
  const [formFilter, setFormFilter] = useState('ALL');
  const [photoOnly, setPhotoOnly] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [activeReport, setActiveReport] = useState(null);
  const [galleryIdx, setGalleryIdx] = useState(0);

  // Minimal privacy-first contributor profile
  const [profile, setProfile] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('cats_claw_profile_v1') || 'null');
    } catch {
      return null;
    }
  });
  const [aliasInput, setAliasInput] = useState(profile?.alias || '');
  const [birthdayInput, setBirthdayInput] = useState(profile?.birthday || '');

  // Form state
  const [form, setForm] = useState({
    productName: '',
    brand: 'N/A',
    formType: 'Capsules',
    batchNumber: '',
    mfgDate: 'N/A',
    expDate: 'N/A',
    mgPerTab: 'N/A',
    mgPerPkg: 'N/A',
    location: '',
    datePurchased: new Date().toISOString().slice(0, 10),
    experienceNotes: '',
    outcomeTag: 'Neutral / Typical',
    photos: [],
    honeypot: '',
  });

  const [errorMsg, setErrorMsg] = useState('');
  const [storageWarning, setStorageWarning] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [questionAlias, setQuestionAlias] = useState(profile?.alias || 'Anonymous');
  const [questionHoneypot, setQuestionHoneypot] = useState('');
  const [cooldownLeft, setCooldownLeft] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(reports));
      setStorageWarning('');
    } catch {
      setStorageWarning(
        'Browser storage is full (often from photos). Remove photos or connect Firestore to save more reports.'
      );
    }
  }, [reports]);

  useEffect(() => {
    const timer = setInterval(() => {
      const last = Number(localStorage.getItem('cats_claw_last_report_ts') || 0);
      const rem = Math.max(0, Math.ceil((COOLDOWN_REPORT_MS - (Date.now() - last)) / 1000));
      setCooldownLeft(rem);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((r) => {
      if (formFilter !== 'ALL' && r.formType !== formFilter) return false;
      if (photoOnly && (!r.photos || r.photos.length === 0)) return false;
      if (!q) return true;
      return [
        r.id, r.productName, r.brand, r.batchNumber, r.location,
        r.alias, r.experienceNotes, r.outcomeTag, r.mgPerTab, r.mgPerPkg
      ].some((val) => String(val || '').toLowerCase().includes(q));
    });
  }, [reports, searchQuery, formFilter, photoOnly]);

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const remaining = 2 - form.photos.length;
    if (remaining <= 0) return;
    const selected = files.slice(0, remaining);
    const compressed = await Promise.all(selected.map((f) => compressImage(f)));
    setForm((prev) => ({ ...prev, photos: [...prev.photos, ...compressed] }));
    e.target.value = '';
  };

  const handleSubmitReport = (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (form.honeypot) return; // Bot trap

    const lastReportTs = Number(localStorage.getItem('cats_claw_last_report_ts') || 0);
    if (Date.now() - lastReportTs < COOLDOWN_REPORT_MS) {
      const sec = Math.ceil((COOLDOWN_REPORT_MS - (Date.now() - lastReportTs)) / 1000);
      setErrorMsg(`Spam filter active: please wait ${sec}s before submitting another report.`);
      return;
    }

    const cleanAlias = aliasInput.trim();
    if (!cleanAlias || !birthdayInput) {
      setErrorMsg('Please enter an Alias and Birthday to sign up/contribute.');
      return;
    }
    if (!form.productName.trim()) {
      setErrorMsg('Please enter a product name (or N/A).');
      return;
    }
    if (!form.batchNumber.trim()) {
      setErrorMsg('Batch / Lot Number is required (N/A is acceptable).');
      return;
    }

    const isDuplicate = reports.some(
      (r) =>
        r.productName.toLowerCase() === form.productName.trim().toLowerCase() &&
        r.batchNumber.toLowerCase() === form.batchNumber.trim().toLowerCase() &&
        r.experienceNotes.trim() === form.experienceNotes.trim()
    );
    if (isDuplicate) {
      setErrorMsg('Duplicate report detected for this product, batch, and notes.');
      return;
    }

    const savedProfile = { alias: cleanAlias, birthday: birthdayInput };
    setProfile(savedProfile);
    try {
      localStorage.setItem('cats_claw_profile_v1', JSON.stringify(savedProfile));
    } catch {
      // Ignore profile storage errors
    }

    const year = new Date().getFullYear();
    const seq = String(reports.length + 1).padStart(4, '0');
    const newReport = {
      id: `CC-${year}-${seq}`,
      alias: cleanAlias,
      ageBracket: getAgeBracket(birthdayInput),
      productName: form.productName.trim(),
      brand: form.brand.trim() || 'N/A',
      formType: form.formType || 'N/A',
      batchNumber: form.batchNumber.trim(),
      mfgDate: form.mfgDate.trim() || 'N/A',
      expDate: form.expDate.trim() || 'N/A',
      mgPerTab: form.mgPerTab.trim() || 'N/A',
      mgPerPkg: form.mgPerPkg.trim() || 'N/A',
      location: form.location.trim() || 'N/A',
      datePurchased: form.datePurchased || 'N/A',
      datePublished: new Date().toISOString().slice(0, 10),
      experienceNotes: form.experienceNotes.trim() || 'N/A',
      outcomeTag: form.outcomeTag,
      photos: form.photos,
      questions: [],
    };

    try {
      localStorage.setItem('cats_claw_last_report_ts', String(Date.now()));
    } catch {
      // Ignore cooldown storage errors
    }
    setReports((prev) => [newReport, ...prev]);
    setShowSubmitModal(false);
    setForm({
      productName: '',
      brand: 'N/A',
      formType: 'Capsules',
      batchNumber: '',
      mfgDate: 'N/A',
      expDate: 'N/A',
      mgPerTab: 'N/A',
      mgPerPkg: 'N/A',
      location: '',
      datePurchased: new Date().toISOString().slice(0, 10),
      experienceNotes: '',
      outcomeTag: 'Neutral / Typical',
      photos: [],
      honeypot: '',
    });
  };

  const handleAddQuestion = (e) => {
    e.preventDefault();
    if (questionHoneypot || !activeReport || !questionText.trim()) return;

    const lastQ = Number(localStorage.getItem('cats_claw_last_q_ts') || 0);
    if (Date.now() - lastQ < COOLDOWN_QUESTION_MS) {
      setErrorMsg('Please wait a few seconds before posting another question.');
      return;
    }

    const qItem = {
      id: `${Date.now()}`,
      alias: (questionAlias || 'Anonymous').trim(),
      text: questionText.trim(),
      createdAt: new Date().toISOString().slice(0, 10),
    };

    try {
      localStorage.setItem('cats_claw_last_q_ts', String(Date.now()));
    } catch {
      // Ignore cooldown storage errors
    }
    setErrorMsg('');
    setReports((prev) =>
      prev.map((r) =>
        r.id === activeReport.id ? { ...r, questions: [...(r.questions || []), qItem] } : r
      )
    );
    setActiveReport((prev) =>
      prev ? { ...prev, questions: [...(prev.questions || []), qItem] } : null
    );
    setQuestionText('');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-24">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              Cat&apos;s Claw Data
            </h1>
            <p className="text-xs text-slate-500">
              Public Botanical Harm Reduction &amp; Batch Registry
            </p>
          </div>
          <button
            onClick={() => { setErrorMsg(''); setShowSubmitModal(true); }}
            className="inline-flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-medium px-3.5 py-2 rounded-lg"
          >
            <Plus className="w-4 h-4" /> Submit Report
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-4 space-y-4">
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5 text-xs sm:text-sm text-amber-900">
          <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
          <p>
            Community-submitted reports are for harm reduction and research only—not medical advice or lab verification.
          </p>
        </div>

        {storageWarning && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-start gap-2.5 text-xs sm:text-sm text-red-900">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-red-700" />
            <p>{storageWarning}</p>
          </div>
        )}

        {/* Search & Filters */}
        <section className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search product, brand, batch #, location, alias..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div className="flex items-center gap-2">
              <select
                value={formFilter}
                onChange={(e) => setFormFilter(e.target.value)}
                className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
              >
                <option value="ALL">All Forms</option>
                <option value="Capsules">Capsules</option>
                <option value="Tablets">Tablets</option>
                <option value="Tincture">Tincture</option>
                <option value="Powder">Powder</option>
                <option value="N/A">N/A</option>
              </select>
              <button
                onClick={() => setPhotoOnly((v) => !v)}
                className={`text-sm px-3 py-2 rounded-lg border ${
                  photoOnly
                    ? 'bg-emerald-50 border-emerald-600 text-emerald-800 font-medium'
                    : 'border-slate-300 text-slate-700'
                }`}
              >
                Photos
              </button>
              <button
                onClick={() => setViewMode((v) => (v === 'cards' ? 'table' : 'cards'))}
                className="text-sm px-3 py-2 rounded-lg border border-slate-300 text-slate-700"
              >
                {viewMode === 'cards' ? 'Table' : 'Cards'}
              </button>
            </div>
          </div>

          {(searchQuery || formFilter !== 'ALL' || photoOnly) && (
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Showing {filteredReports.length} of {reports.length} reports</span>
              <button
                onClick={() => { setSearchQuery(''); setFormFilter('ALL'); setPhotoOnly(false); }}
                className="inline-flex items-center gap-1 text-emerald-700 hover:underline"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset filters
              </button>
            </div>
          )}
        </section>

        {/* Empty State or Results */}
        {filteredReports.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center space-y-2">
            <Filter className="w-7 h-7 text-slate-400 mx-auto" />
            <h2 className="font-semibold text-slate-800">No contributions yet</h2>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              This registry starts empty. Submit the first Cat&apos;s Claw report with photos, batch details, and user experience notes.
            </p>
          </div>
        ) : viewMode === 'cards' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredReports.map((r) => (
              <article
                key={r.id}
                onClick={() => { setActiveReport(r); setGalleryIdx(0); setErrorMsg(''); }}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm hover:border-emerald-500 cursor-pointer transition"
              >
                {r.photos?.length > 0 && (
                  <div className="relative h-44 bg-slate-100">
                    <img src={r.photos[0]} alt={r.productName} className="w-full h-full object-cover" />
                    <span className="absolute bottom-2 right-2 bg-black/70 text-white text-xs px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                      <Camera className="w-3 h-3" /> {r.photos.length}
                    </span>
                  </div>
                )}
                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-mono font-semibold text-emerald-800">{r.id}</span>
                    <span>Pub: {r.datePublished}</span>
                  </div>
                  <h3 className="font-semibold text-slate-900">{r.productName}</h3>
                  <p className="text-xs text-slate-600">
                    Brand: <span className="font-medium">{r.brand}</span> · Batch: <span className="font-mono">{r.batchNumber}</span>
                  </p>
                  <p className="text-xs text-slate-600">
                    {r.mgPerTab} / tab · {r.mgPerPkg} / pkg · Loc: {r.location}
                  </p>
                  <p className="text-sm text-slate-700 line-clamp-2">{r.experienceNotes}</p>
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span>By {r.alias} ({r.ageBracket})</span>
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="w-3.5 h-3.5" /> {(r.questions || []).length}
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 text-slate-700 text-xs uppercase">
                <tr>
                  <th className="px-3 py-2.5">ID</th>
                  <th className="px-3 py-2.5">Product</th>
                  <th className="px-3 py-2.5">Brand</th>
                  <th className="px-3 py-2.5">Batch</th>
                  <th className="px-3 py-2.5">mg/tab</th>
                  <th className="px-3 py-2.5">Location</th>
                  <th className="px-3 py-2.5">Q&amp;A</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredReports.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => { setActiveReport(r); setGalleryIdx(0); setErrorMsg(''); }}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="px-3 py-2.5 font-mono text-xs">{r.id}</td>
                    <td className="px-3 py-2.5 font-medium">{r.productName}</td>
                    <td className="px-3 py-2.5">{r.brand}</td>
                    <td className="px-3 py-2.5 font-mono text-xs">{r.batchNumber}</td>
                    <td className="px-3 py-2.5">{r.mgPerTab}</td>
                    <td className="px-3 py-2.5">{r.location}</td>
                    <td className="px-3 py-2.5">{(r.questions || []).length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {/* Submit Report Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="font-bold text-lg">Submit Cat&apos;s Claw Report</h2>
              <button onClick={() => setShowSubmitModal(false)} className="p-1 text-slate-500 hover:text-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="bg-red-50 border border-red-200 text-red-800 text-sm rounded-lg p-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" /> {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmitReport} className="space-y-4">
              {/* Honeypot */}
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={form.honeypot}
                onChange={(e) => setForm({ ...form, honeypot: e.target.value })}
                className="hidden"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Alias (Required)</label>
                  <input
                    value={aliasInput}
                    onChange={(e) => setAliasInput(e.target.value)}
                    placeholder="e.g. BayBotanist"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Birthday (Required, anonymized)</label>
                  <input
                    type="date"
                    value={birthdayInput}
                    onChange={(e) => setBirthdayInput(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Product Name</label>
                  <input
                    value={form.productName}
                    onChange={(e) => setForm({ ...form, productName: e.target.value })}
                    placeholder="e.g. Uncaria tomentosa Extract"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Brand (N/A allowed)</label>
                  <div className="flex gap-1.5">
                    <input
                      value={form.brand}
                      onChange={(e) => setForm({ ...form, brand: e.target.value })}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    />
                    <button type="button" onClick={() => setForm({ ...form, brand: 'N/A' })} className="px-2.5 text-xs border rounded-lg">N/A</button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Batch / Lot # (Required, N/A ok)</label>
                  <div className="flex gap-1.5">
                    <input
                      value={form.batchNumber}
                      onChange={(e) => setForm({ ...form, batchNumber: e.target.value })}
                      placeholder="e.g. B-2026-04 or N/A"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                    />
                    <button type="button" onClick={() => setForm({ ...form, batchNumber: 'N/A' })} className="px-2.5 text-xs border rounded-lg">N/A</button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Manufacture Date</label>
                  <input
                    value={form.mfgDate}
                    onChange={(e) => setForm({ ...form, mfgDate: e.target.value })}
                    placeholder="YYYY-MM-DD or N/A"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Expiration Date</label>
                  <input
                    value={form.expDate}
                    onChange={(e) => setForm({ ...form, expDate: e.target.value })}
                    placeholder="YYYY-MM-DD or N/A"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">mg per Tab / Cap</label>
                  <input
                    value={form.mgPerTab}
                    onChange={(e) => setForm({ ...form, mgPerTab: e.target.value })}
                    placeholder="e.g. 500mg or N/A"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">mg per Package</label>
                  <input
                    value={form.mgPerPkg}
                    onChange={(e) => setForm({ ...form, mgPerPkg: e.target.value })}
                    placeholder="e.g. 30000mg or N/A"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Location Acquired (Optional)</label>
                  <input
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="e.g. Tampa area or N/A"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Photos (up to 2, auto-compressed)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotoUpload}
                  className="block w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:text-emerald-800 file:font-medium"
                />
                {form.photos.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {form.photos.map((src, idx) => (
                      <div key={idx} className="relative w-16 h-16 rounded-lg overflow-hidden border">
                        <img src={src} alt="" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, photos: prev.photos.filter((_, i) => i !== idx) }))}
                          className="absolute top-0.5 right-0.5 bg-black/70 text-white rounded-full p-0.5"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">User Experience &amp; Notes</label>
                <textarea
                  rows={4}
                  value={form.experienceNotes}
                  onChange={(e) => setForm({ ...form, experienceNotes: e.target.value })}
                  placeholder="Describe onset, effects, GI tolerance, packaging condition, or N/A..."
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowSubmitModal(false)} className="px-4 py-2 text-sm border rounded-lg">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={cooldownLeft > 0}
                  className="px-4 py-2 text-sm bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-medium rounded-lg inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {cooldownLeft > 0 ? `Wait ${cooldownLeft}s` : 'Publish Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail & Q&A Modal */}
      {activeReport && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <span className="font-mono text-xs text-emerald-800 font-semibold">{activeReport.id}</span>
                <h2 className="text-lg font-bold">{activeReport.productName}</h2>
                <p className="text-xs text-slate-500">
                  By {activeReport.alias} ({activeReport.ageBracket}) · Published {activeReport.datePublished}
                </p>
              </div>
              <button onClick={() => setActiveReport(null)} className="p-1 text-slate-500 hover:text-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeReport.photos?.length > 0 && (
              <div className="relative bg-slate-100 rounded-xl overflow-hidden">
                <img
                  src={activeReport.photos[galleryIdx]}
                  alt=""
                  className="w-full max-h-72 object-contain mx-auto"
                />
                {activeReport.photos.length > 1 && (
                  <>
                    <button
                      onClick={() => setGalleryIdx((i) => (i - 1 + activeReport.photos.length) % activeReport.photos.length)}
                      className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/60 text-white p-1.5 rounded-full"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setGalleryIdx((i) => (i + 1) % activeReport.photos.length)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/60 text-white p-1.5 rounded-full"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            )}

            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-slate-50 p-3 rounded-xl border">
              <div><dt className="text-slate-500">Brand</dt><dd className="font-semibold">{activeReport.brand}</dd></div>
              <div><dt className="text-slate-500">Batch #</dt><dd className="font-mono font-semibold">{activeReport.batchNumber}</dd></div>
              <div><dt className="text-slate-500">Location</dt><dd className="font-semibold">{activeReport.location}</dd></div>
              <div><dt className="text-slate-500">Mfg Date</dt><dd className="font-semibold">{activeReport.mfgDate}</dd></div>
              <div><dt className="text-slate-500">Exp Date</dt><dd className="font-semibold">{activeReport.expDate}</dd></div>
              <div><dt className="text-slate-500">mg/tab · mg/pkg</dt><dd className="font-semibold">{activeReport.mgPerTab} · {activeReport.mgPerPkg}</dd></div>
            </dl>

            <div className="space-y-1">
              <h3 className="text-sm font-semibold">Experience Notes</h3>
              <p className="text-sm text-slate-700 whitespace-pre-wrap">{activeReport.experienceNotes}</p>
            </div>

            <div className="border-t border-slate-200 pt-4 space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4" /> Questions &amp; Discussion ({(activeReport.questions || []).length})
              </h3>
              <div className="space-y-2">
                {(activeReport.questions || []).map((q) => (
                  <div key={q.id} className="bg-slate-50 border rounded-lg p-2.5 text-sm">
                    <div className="text-xs text-slate-500 mb-0.5">{q.alias} · {q.createdAt}</div>
                    <p>{q.text}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={handleAddQuestion} className="space-y-2">
                <input
                  type="text"
                  name="company"
                  tabIndex={-1}
                  autoComplete="off"
                  value={questionHoneypot}
                  onChange={(e) => setQuestionHoneypot(e.target.value)}
                  className="hidden"
                />
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={questionAlias}
                    onChange={(e) => setQuestionAlias(e.target.value)}
                    placeholder="Your alias"
                    className="sm:w-36 border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    value={questionText}
                    onChange={(e) => setQuestionText(e.target.value)}
                    placeholder="Ask a question about this batch or experience..."
                    className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-sm bg-slate-900 text-white rounded-lg font-medium"
                  >
                    Ask
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
