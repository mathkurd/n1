/* پنل دبیر — گزارش پیشرفت دانش‌آموزان از Supabase */
{
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\s/g, '');
const pct = (a, b) => b ? Math.round(100 * a / b) : null;
const dt = s => s ? new Date(s).toLocaleDateString('fa-IR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
let DATA = [], CLS = '', VID = [];

function vLogin(msg) {
  document.getElementById('bOut').hidden = true; document.getElementById('who').textContent = '';
  app.innerHTML = `<h2 style="font-size:32px;font-weight:900">ورود دبیر</h2>
  <form class="form" id="f"><label for="em">ایمیل</label><input id="em" type="email" required autocomplete="username" dir="ltr">
  <label for="pw">رمز</label><input id="pw" type="password" required autocomplete="current-password" dir="ltr">
  <button class="pri" id="go">ورود</button><span class="msg" id="lm">${esc(msg || '')}</span></form>
  <p class="mut" style="font-size:14px;margin-top:20px">حساب دبیر را در Supabase ← Authentication بسازید و ایمیلش را در جدول teachers ثبت کنید (راهنما در README).</p>`;
  document.getElementById('f').onsubmit = async e => {
    e.preventDefault(); const lm = document.getElementById('lm'), go = document.getElementById('go');
    go.disabled = true; lm.textContent = 'در حال ورود…';
    try { await API.signIn(document.getElementById('em').value.trim(), document.getElementById('pw').value); load(); }
    catch (x) { lm.textContent = /invalid/i.test(x.message) ? 'ایمیل یا رمز درست نیست.' : x.message; go.disabled = false; }
  };
}

async function load() {
  const tk = await API.token(); if (!tk) return vLogin();
  app.innerHTML = '<p class="mut">در حال دریافت داده‌ها…</p>';
  try {
    const ok = await API.rpc('is_teacher', {}, tk);
    if (!ok) { API.signOut(); return vLogin('این حساب در فهرست دبیران (جدول teachers) نیست.'); }
    const [st, vd] = await Promise.all([
      API.req('/rest/v1/students?select=id,name,class,created_at,last_seen,progress(stage,attempts,answered,correct,mastered,stars,seconds,replays,mastered_at)&order=class.asc,name.asc', { token: tk }),
      API.req('/rest/v1/stage_videos?select=stage,url&order=stage', { token: tk })
    ]);
    DATA = st.map(s => {
      const p = Array(9).fill(null).map((_, i) => s.progress.find(x => x.stage === i + 1) || { stage: i + 1, attempts: 0, answered: 0, correct: 0, mastered: false, stars: 0, seconds: 0, replays: 0 });
      const sum = k => p.reduce((t, x) => t + (+x[k] || 0), 0);
      return { ...s, p, m: p.filter(x => x.mastered).length, a: sum('attempts'), q: sum('answered'), k: sum('correct'), tm: sum('seconds'), rp: sum('replays') };
    });
    VID = Array(9).fill(''); vd.forEach(v => VID[v.stage - 1] = v.url || '');
    const s = API.session(); document.getElementById('who').textContent = s && s.email || '';
    document.getElementById('bOut').hidden = false;
    render();
  } catch (e) { app.innerHTML = `<div class="err"><b>خطا</b><p>${esc(e.message)}</p><button class="pri" id="rt">دوباره</button></div>`; document.getElementById('rt').onclick = load; }
}

function render() {
  const classes = [...new Set(DATA.map(d => d.class))].sort((a, b) => a.localeCompare(b, 'fa'));
  const R = DATA.filter(d => !CLS || d.class === CLS), n = R.length;
  const per = ST.map((_, i) => R.filter(r => r.p[i].mastered).length);
  const avgM = n ? (R.reduce((t, r) => t + r.m, 0) / n) : 0, Q = R.reduce((t, r) => t + r.q, 0), Kc = R.reduce((t, r) => t + r.k, 0);
  app.innerHTML = `<div class="prog"><h2>${CLS ? 'کلاس ' + esc(CLS) : 'همهٔ کلاس‌ها'}</h2>
   <select id="cf" aria-label="انتخاب کلاس" class="sel"><option value="">همهٔ کلاس‌ها</option>${classes.map(c => `<option ${c === CLS ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
   <button id="rf">به‌روزرسانی</button></div>
  <div class="kpis"><div><b>${fa(n)}</b><span>دانش‌آموز</span></div><div><b>${fa(avgM.toFixed(1)).replace('.', '٫')}</b><span>میانگین مراحل مسلط از ۹</span></div><div><b>${fa(R.filter(r => r.m === 9).length)}</b><span>همهٔ مراحل را تمام کرده‌اند</span></div><div><b>${Q ? fa(pct(Kc, Q)) + '٪' : '—'}</b><span>درصد پاسخ درست</span></div></div>
  ${n ? `<section style="margin:24px 0"><h3 class="h3">تعداد دانش‌آموزانِ مسلط در هر مرحله</h3>${ST.map((s, i) => `<div class="hbar"><b style="font-weight:500">${fa(i + 1)}. ${s.t.split(' ').slice(0, 3).join(' ')}</b><span class="trk"><i style="width:${100 * per[i] / n}%;background:${LV[Math.floor(i / 3)].c}"></i></span><span class="n">${fa(per[i])}</span></div>`).join('')}</section>
  <section><h3 class="h3">داده‌های فردی</h3><div class="scroll"><table class="tbl stack"><thead><tr><th>نام</th><th>کلاس</th><th>مراحل مسلط</th><th>تلاش‌ها</th><th>سؤال پاسخ‌داده</th><th>درصد درستی</th><th>زمان (دقیقه)</th><th>تکرار داوطلبانه</th><th>آخرین ورود</th><th></th></tr></thead><tbody>
  ${R.map(r => `<tr><td data-l="نام"><button class="lnk" data-d="${r.id}">${esc(r.name)}</button></td><td data-l="کلاس">${esc(r.class)}</td><td data-l="مراحل مسلط" class="n">${fa(r.m)} از ۹</td><td data-l="تلاش‌ها" class="n">${fa(r.a)}</td><td data-l="سؤال پاسخ‌داده" class="n">${fa(r.q)}</td><td data-l="درصد درستی" class="n">${r.q ? fa(pct(r.k, r.q)) + '٪' : '—'}</td><td data-l="زمان (دقیقه)" class="n">${fa(Math.round(r.tm / 60))}</td><td data-l="تکرار داوطلبانه" class="n">${fa(r.rp)}</td><td data-l="آخرین ورود">${dt(r.last_seen)}</td><td data-l=""><button class="lnk" data-d="${r.id}">جزئیات</button></td></tr>`).join('')}
  </tbody></table></div>
  <div class="rowb"><button class="pri" id="c1">دانلود جدول دانش‌آموزان (CSV)</button><button id="c2">دانلود همهٔ تلاش‌ها (CSV)</button><span class="msg" id="cm"></span></div></section>` : '<p class="mut" style="margin:24px 0">هنوز دانش‌آموزی وارد نشده است.</p>'}
  <section class="band b0" style="margin-top:28px"><h3>ویدیوی آموزشی هر مرحله</h3><p style="margin:0 0 10px;font-size:15px">لینک صفحهٔ ویدیو در آپارات (مثل aparat.com/v/abc12) یا یوتیوب، یا لینک مستقیم فایل mp4. خالی بگذارید تا فقط درس متحرک نمایش داده شود.</p>
  <form id="vf" class="vids">${ST.map((s, i) => `<label for="v${i}">${fa(i + 1)}. ${s.t}</label><input id="v${i}" dir="ltr" value="${esc(VID[i])}" placeholder="https://www.aparat.com/v/...">`).join('')}<button class="pri">ذخیرهٔ لینک‌ها</button><span class="msg" id="vm"></span></form></section>
  <div id="dlg"></div>`;
  const g = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
  document.getElementById('cf').onchange = e => { CLS = e.target.value; render(); };
  g('rf', load); g('c1', () => csvStudents(R)); g('c2', () => csvAttempts(R));
  app.querySelectorAll('[data-d]').forEach(b => b.onclick = () => detail(b.dataset.d));
  document.getElementById('vf').onsubmit = saveVideos;
}

function download(name, rows) {
  const csv = '﻿' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function csvStudents(R) {
  const h = ['نام', 'کلاس', 'مراحل مسلط', 'کل تلاش', 'سؤال پاسخ‌داده', 'پاسخ درست', 'زمان_دقیقه', 'تکرار داوطلبانه', ...ST.flatMap((_, i) => [`م${i + 1}_مسلط`, `م${i + 1}_تلاش`, `م${i + 1}_درست`, `م${i + 1}_پاسخ`, `م${i + 1}_ستاره`]), 'تاریخ ثبت‌نام', 'آخرین ورود'];
  download('jabr-students.csv', [h, ...R.map(r => [r.name, r.class, r.m, r.a, r.q, r.k, Math.round(r.tm / 60), r.rp, ...r.p.flatMap(x => [x.mastered ? 1 : 0, x.attempts, x.correct, x.answered, x.stars]), r.created_at, r.last_seen])]);
}
async function csvAttempts(R) {
  const m = document.getElementById('cm'); m.textContent = 'در حال دریافت…';
  try {
    const tk = await API.token(); const ids = new Set(R.map(r => r.id)), nm = Object.fromEntries(DATA.map(d => [d.id, d]));
    let all = [], from = 0;
    for (;;) { const part = await API.req('/rest/v1/attempts?select=student_id,stage,score,seconds,is_replay,answers,created_at&order=created_at.asc', { token: tk, headers: { Range: `${from}-${from + 999}` } }); all = all.concat(part); if (part.length < 1000) break; from += 1000; }
    all = all.filter(a => ids.has(a.student_id));
    download('jabr-attempts.csv', [['نام', 'کلاس', 'مرحله', 'نمره از ۱۰', 'ثانیه', 'تکرار داوطلبانه', 'زمان', 'پاسخ‌ها (شمارهٔ سؤال در بانک:درست/نادرست)'],
      ...all.map(a => [nm[a.student_id].name, nm[a.student_id].class, a.stage, a.score, a.seconds, a.is_replay ? 1 : 0, a.created_at, (a.answers || []).map(x => `${x.i}:${x.ok ? 1 : 0}`).join(' ')])]);
    m.textContent = `${fa(all.length)} تلاش دانلود شد.`;
  } catch (e) { m.textContent = e.message; }
}
async function saveVideos(e) {
  e.preventDefault(); const m = document.getElementById('vm'); m.textContent = 'در حال ذخیره…';
  try {
    const rows = ST.map((_, i) => ({ stage: i + 1, url: document.getElementById('v' + i).value.trim() }));
    await API.req('/rest/v1/stage_videos', { method: 'POST', body: rows, token: await API.token(), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
    rows.forEach((r, i) => VID[i] = r.url); m.textContent = 'ذخیره شد ✓';
  } catch (x) { m.textContent = x.message; }
}

function detail(id) {
  const r = DATA.find(d => d.id === id); if (!r) return;
  const box = document.getElementById('dlg');
  box.innerHTML = `<div class="ovl" id="ov"><div class="dlg" role="dialog" aria-label="جزئیات ${esc(r.name)}"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><h3 class="h3" style="margin:0">${esc(r.name)} · ${esc(r.class)}</h3><button id="cx" aria-label="بستن">✕</button></div>
  <table class="tbl" style="margin-top:10px"><thead><tr><th>مرحله</th><th>وضعیت</th><th>تلاش</th><th>درست/پاسخ</th><th>دقیقه</th></tr></thead><tbody>
  ${r.p.map((x, i) => `<tr><td>${fa(i + 1)}. ${ST[i].t}</td><td>${x.mastered ? '<span class="stars">' + '★'.repeat(x.stars) + '</span> مسلط' : x.attempts ? 'در حال تمرین' : '—'}</td><td class="n">${fa(x.attempts)}</td><td class="n">${fa(x.correct)}/${fa(x.answered)}</td><td class="n">${fa(Math.round(x.seconds / 60))}</td></tr>`).join('')}</tbody></table>
  <form class="form" id="rp" style="max-width:none"><label for="np">رمز تازه برای دانش‌آموز (اگر رمزش را فراموش کرده)</label><div class="rowb" style="margin:0"><input id="np" inputmode="numeric" maxlength="8" style="flex:1 1 140px"><button class="pri">تغییر رمز</button></div><span class="msg" id="rm"></span></form>
  <div class="rowb"><button id="del" class="danger">حذف این دانش‌آموز و همهٔ داده‌هایش</button></div></div></div>`;
  const close = () => box.innerHTML = '';
  document.getElementById('cx').onclick = close; document.getElementById('ov').onclick = e => { if (e.target.id === 'ov') close(); };
  document.getElementById('rp').onsubmit = async e => {
    e.preventDefault(); const m = document.getElementById('rm'), p = norm(document.getElementById('np').value);
    try { const d = await API.rpc('teacher_reset_pin', { p_student: id, p_pin: p }, await API.token()); m.textContent = d.error || 'رمز تغییر کرد ✓'; } catch (x) { m.textContent = x.message; }
  };
  const del = document.getElementById('del');
  del.onclick = async () => {
    if (!del.dataset.c) { del.dataset.c = 1; del.textContent = 'مطمئنید؟ دوباره بزنید'; return; }
    try { await API.req('/rest/v1/students?id=eq.' + encodeURIComponent(id), { method: 'DELETE', token: await API.token() }); close(); load(); } catch (x) { del.textContent = x.message; }
  };
}

document.getElementById('bOut').onclick = () => { API.signOut(); vLogin(); };
if (!API.configured) vLogin('ابتدا فایل js/config.js را با آدرس و کلید Supabase کامل کنید.'); else load();
}
