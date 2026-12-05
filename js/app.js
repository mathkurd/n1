/* صفحهٔ دانش‌آموز — پلکان جبر و معادله */
{
const app = document.getElementById('app');
const SK = 'jabr7-student';               // فقط توکن ورود روی دستگاه می‌ماند؛ داده‌ها در Supabase است
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[−–—]/g, '-').replace(/[٫\/]/g, '.').replace(/\s/g, '');
const st3 = n => '★'.repeat(n) + '☆'.repeat(3 - n);
const fromRow = r => ({ a: r.attempts, q: r.answered, k: r.correct, m: r.mastered ? 1 : 0, st: r.stars, tm: r.seconds, r: r.replays, last: r.last_set || [] });
const blank = () => ST.map(() => ({ a: 0, q: 0, k: 0, m: 0, st: 0, tm: 0, r: 0, last: [] }));

let U = null;                 // {token, name, class, s:[...]}
let preview = location.hash === '#preview';
let VIDEO = Array(9).fill('');
let tmr = null, Z = null;

document.getElementById('sub').textContent = '· ' + (window.CONFIG.SCHOOL_TITLE || '');
document.getElementById('credit').textContent = window.CONFIG.CREDIT || '';

const allDone = () => U && U.s.every(x => x.m);
const unlocked = i => preview || i === 0 || (U && U.s[i - 1].m);

function top() {
  document.getElementById('who').textContent = preview ? 'پیش‌نمایش (بدون ذخیره)' : U ? `${U.name} · ${U.class}` : '';
  document.getElementById('bMap').hidden = !(U || preview);
  document.getElementById('bOut').hidden = !(U || preview);
}
function busy(msg) { app.innerHTML = `<p class="mut">${msg || 'لحظه‌ای صبر کن…'}</p>`; }
function errBox(msg, retry) {
  app.innerHTML = `<div class="err"><b>مشکلی پیش آمد</b><p>${esc(msg)}</p><div class="rowb"><button class="pri" id="eR">دوباره امتحان کن</button><button id="eL">صفحهٔ ورود</button></div></div>`;
  document.getElementById('eR').onclick = retry; document.getElementById('eL').onclick = logout;
}

/* ---------- ورود ---------- */
function vLogin(msg) {
  U = null; preview = false; top();
  app.innerHTML = `<section class="hero"><div>
  <h2>از پلهٔ اول تا معادله، با سرعت خودت</h2>
  <p class="mut">هر مرحله با یک درس کوتاه شروع می‌شود، بعد ۱۰ سؤال از بانک صدسؤالی همان مرحله می‌آید. فقط با ۱۰ پاسخ درست از ۱۰ به پلهٔ بعد می‌روی؛ اگر نشد، ۱۰ سؤال تازه می‌گیری.</p>
  <form class="form" id="f"><label for="nm">نام و نام خانوادگی</label><input id="nm" required autocomplete="name" placeholder="مثلاً سارا احمدی">
  <label for="cl">کلاس</label><input id="cl" required placeholder="مثلاً هفتم ۱">
  <label for="pn">رمز (۴ رقم؛ بار اول هر رمزی بنویسی همان رمز تو می‌شود)</label><input id="pn" required inputmode="numeric" autocomplete="off" maxlength="8" placeholder="مثلاً ۱۳۹۲" type="password">
  <button class="pri" type="submit" id="go">ورود و شروع</button><span class="msg" id="lm">${msg ? esc(msg) : ''}</span></form>
  </div>${stairsSVG()}</section>
  <div class="rules"><div><b>۱. درس</b>اول قاعده و یک مثال حل‌شده را گام‌به‌گام می‌بینی.</div><div><b>۲. ده سؤال</b>سؤال‌ها هر بار تصادفی‌اند و بعد از هر پاسخ راه‌حل را می‌بینی.</div><div><b>۳. تسلط کامل</b>۱۰ از ۱۰ یعنی پلهٔ بعد باز می‌شود؛ وگرنه دوباره تمرین.</div></div>
  <p class="mut" style="margin-top:28px;font-size:14px"><a href="teacher.html">ورود دبیر</a></p>`;
  document.getElementById('f').onsubmit = async e => {
    e.preventDefault();
    const n = document.getElementById('nm').value.trim(), c = document.getElementById('cl').value.trim(), p = norm(document.getElementById('pn').value);
    const lm = document.getElementById('lm'), go = document.getElementById('go');
    if (!/^\d{4,8}$/.test(p)) { lm.textContent = 'رمز باید ۴ تا ۸ رقم باشد.'; return; }
    go.disabled = true; lm.textContent = 'در حال ورود…';
    try {
      const d = await API.rpc('student_login', { p_name: n, p_class: c, p_pin: p });
      if (d.error) { lm.textContent = d.error; go.disabled = false; return; }
      try { localStorage.setItem(SK, d.token); } catch (x) {}
      await load(d.token);
    } catch (x) { lm.textContent = x.message; go.disabled = false; }
  };
}
function logout() { clearInterval(tmr); try { localStorage.removeItem(SK); } catch (e) {} if (preview) { location.hash = ''; } vLogin(); }

async function load(token) {
  busy('در حال دریافت پیشرفت تو…');
  try {
    const d = await API.rpc('get_progress', { p_token: token });
    if (!d) { try { localStorage.removeItem(SK); } catch (e) {} return vLogin('دوباره وارد شو.'); }
    U = { token, name: d.name, class: d.class, s: blank() };
    (d.progress || []).forEach(r => { U.s[r.stage - 1] = fromRow(r); });
    vMap();
  } catch (e) { errBox(e.message, () => load(token)); }
}
async function loadVideos() {
  try { const v = await API.req('/rest/v1/stage_videos?select=stage,url'); (v || []).forEach(r => { VIDEO[r.stage - 1] = r.url || ''; }); } catch (e) {}
}

function stairsSVG() {
  let s = ''; const cols = ['#1f7ae0', '#d99100', '#e2493f'];
  for (let i = 0; i < 9; i++) {
    const x = 340 - i * 40, y = 228 - i * 22, h = 270 - y;
    s += `<rect x="${x}" y="${y}" width="40" height="${h}" fill="${cols[Math.floor(i / 3)]}" opacity="${.55 + .15 * (i % 3)}"/><rect x="${x}" y="${y}" width="40" height="5" fill="#fff" opacity=".45"/><text x="${x + 20}" y="${y + 26}" text-anchor="middle" font-size="15" font-weight="700" fill="#fff" font-family="Vazirmatn">${fa(i + 1)}</text>`;
  }
  return `<svg class="stairs" style="direction:ltr" viewBox="0 0 400 290" role="img" aria-label="پلکان نُه مرحله‌ای در سه سطح"><rect x="10" y="270" width="380" height="6" rx="3" fill="currentColor" opacity=".2"/>${s}
  <g transform="translate(360,196)"><circle r="13" fill="currentColor"/><text y="5" text-anchor="middle" font-size="13" fill="var(--bg)" font-family="Vazirmatn" font-weight="900">x</text></g>
  <text x="30" y="30" direction="rtl" text-anchor="end" font-family="Vazirmatn" font-size="16" font-weight="900" fill="currentColor">۱۰ از ۱۰</text></svg>`;
}

/* ---------- نقشه ---------- */
function vMap() {
  top(); clearInterval(tmr);
  const s = preview ? blank() : U.s, done = s.filter(x => x.m).length, fin = !preview && allDone(), C = 2 * Math.PI * 34;
  app.innerHTML = `<div class="prog"><h2>${preview ? 'همهٔ مراحل (پیش‌نمایش)' : fin ? 'همهٔ پله‌ها را رفتی!' : 'پلهٔ بعدی‌ات منتظر است'}</h2>
  <svg class="ring" viewBox="0 0 84 84" aria-label="${fa(done)} از ۹ مرحله"><circle cx="42" cy="42" r="34" fill="none" stroke="var(--line)" stroke-width="9"/><circle cx="42" cy="42" r="34" fill="none" stroke="var(--ok)" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C * done / 9} ${C}" transform="rotate(-90 42 42)"/><text x="42" y="49" text-anchor="middle" font-size="20" font-weight="900" fill="currentColor" font-family="Vazirmatn">${fa(done)}/۹</text></svg></div>
  ${LV.map((L, l) => `<section class="band b${l}"><h3><span style="color:${L.c}">●</span>${L.n}<small>${L.d}</small></h3><div class="steps">${[0, 1, 2].map(j => {
    const i = l * 3 + j, x = s[i], u = unlocked(i), cl = x.m ? 'done' : u ? 'open' : 'lock';
    return `<button class="st ${cl}" data-i="${i}" ${u ? '' : 'aria-disabled="true"'}><span class="n">مرحلهٔ ${fa(i + 1)}</span><span class="t">${ST[i].t}</span><span class="s">${x.m ? `<span class="stars">${st3(x.st)}</span> · ${fa(x.a)} تلاش` : u ? (x.a ? `${fa(x.a)} تلاش · ادامه بده` : 'باز است') : '🔒 قفل'}</span></button>`;
  }).join('')}</div></section>`).join('')}
  ${fin ? '<div class="note">آفرین! حالا می‌توانی هر مرحله را دوباره تمرین کنی؛ سؤال‌ها هر بار تازه‌اند.</div>' : ''}`;
  app.querySelectorAll('.st').forEach(b => b.onclick = () => {
    const i = +b.dataset.i; if (!unlocked(i)) return;
    vLesson(i, !preview && s[i].m && !fin);
  });
}

/* ---------- درس ---------- */
function videoHTML(u) {
  if (!u) return '';
  let m;
  if ((m = u.match(/aparat\.com\/v\/([A-Za-z0-9]+)/))) return `<div class="vid"><iframe src="https://www.aparat.com/video/video/embed/videohash/${m[1]}/vt/frame" allowfullscreen title="ویدیوی آموزشی"></iframe></div>`;
  if ((m = u.match(/(?:youtu\.be\/|v=|embed\/)([A-Za-z0-9_-]{11})/))) return `<div class="vid"><iframe src="https://www.youtube.com/embed/${m[1]}" allowfullscreen title="ویدیوی آموزشی"></iframe></div>`;
  if (/\.(mp4|webm)(\?|$)/i.test(u)) return `<div class="vid"><video src="${esc(u)}" controls preload="metadata"></video></div>`;
  return `<p><a href="${esc(u)}" target="_blank" rel="noopener">باز کردن ویدیوی آموزشی</a></p>`;
}
function vLesson(i, reviewOnly) {
  top(); clearInterval(tmr); const S = ST[i], L = LV[Math.floor(i / 3)];
  app.innerHTML = `<div class="lesson"><div><span class="tag" style="background:${L.c}">${L.n} · مرحلهٔ ${fa(i + 1)}</span><h2 style="font-size:clamp(26px,3.6vw,38px);font-weight:900;margin-top:8px">${S.t}</h2></div>
  ${videoHTML(VIDEO[i])}
  <div class="screen" id="scr"><div class="lt">درس کوتاه</div><div class="ln on" style="font-size:17px;color:#d6daea">${S.l}</div>${S.ex.map(e => `<div class="ln">${e}</div>`).join('')}<div class="bar"><i id="pb"></i></div></div>
  <div class="rowb" style="margin-top:0"><button id="bAg">نمایش دوباره</button><button id="bNx">گام بعد</button>
  ${reviewOnly ? '<span class="mut" style="align-self:center">این مرحله را کامل کرده‌ای؛ تمرین دوباره پس از پایان همهٔ مراحل باز می‌شود.</span>' : '<button class="pri" id="bGo">شروع ۱۰ سؤال</button>'}</div><span class="msg" id="qm"></span></div>`;
  const ls = [...app.querySelectorAll('.ln')].slice(1), pb = document.getElementById('pb'); let k = 0;
  const show = () => { ls.forEach((e, j) => e.classList.toggle('on', j < k)); pb.style.width = (100 * k / ls.length) + '%'; };
  const nx = () => { if (k < ls.length) { k++; show(); } if (k >= ls.length) clearInterval(tmr); };
  const play = () => { clearInterval(tmr); k = 0; show(); tmr = setInterval(nx, 2200); };
  document.getElementById('bNx').onclick = () => { clearInterval(tmr); nx(); };
  document.getElementById('bAg').onclick = play;
  const g = document.getElementById('bGo'); if (g) g.onclick = () => { clearInterval(tmr); startQuiz(i, g); };
  play();
}

/* ---------- آزمون ---------- */
async function startQuiz(i, btn) {
  const b = bank(i), last = preview ? [] : U.s[i].last;
  let pool = [...b.keys()].filter(j => !last.includes(j)); if (pool.length < 10) pool = [...b.keys()];
  for (let j = pool.length - 1; j > 0; j--) { const r = Math.floor(Math.random() * (j + 1)); [pool[j], pool[r]] = [pool[r], pool[j]]; }
  const pick = pool.slice(0, 10); let replay = false;
  if (!preview) {
    if (btn) btn.disabled = true;
    try {
      const d = await API.rpc('start_attempt', { p_token: U.token, p_stage: i + 1, p_set: pick });
      if (d.error) { const m = document.getElementById('qm'); if (m) m.textContent = d.error; if (btn) btn.disabled = false; return; }
      replay = !!d.replay; const s = U.s[i]; s.a++; s.last = pick; if (replay) s.r++;
    } catch (e) { const m = document.getElementById('qm'); if (m) m.textContent = e.message; else errBox(e.message, () => startQuiz(i)); if (btn) btn.disabled = false; return; }
  }
  Z = { i, idx: pick, qs: pick.map(j => b[j]), n: 0, res: [], t0: Date.now(), replay };
  vQ();
}
function vQ() {
  top(); const q = Z.qs[Z.n], L = LV[Math.floor(Z.i / 3)];
  app.innerHTML = `<div class="quiz"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><b>${ST[Z.i].t}</b><span class="mut" style="font-size:14px">باید هر ۱۰ سؤال را درست جواب بدهی</span></div>
  <div class="dots">${Z.qs.map((_, j) => `<i class="${j < Z.n ? (Z.res[j] ? 'ok' : 'bad') : j === Z.n ? 'cur' : ''}"></i>`).join('')}</div>
  <div class="qcard" style="border-color:${L.c}"><div class="qn">سؤال ${fa(Z.n + 1)} از ۱۰</div>${q.q}
  ${q.t === 'num' ? `<form class="ans" id="af"><input id="ai" inputmode="text" autocomplete="off" aria-label="پاسخ" placeholder="پاسخ"><button class="pri">بررسی</button></form>` : `<div class="opts">${q.o.map((o, j) => `<button data-j="${j}">${M(o)}</button>`).join('')}</div>`}</div><div id="fb"></div></div>`;
  if (q.t === 'num') {
    const ai = document.getElementById('ai'); ai.focus();
    document.getElementById('af').onsubmit = e => { e.preventDefault(); const v = norm(ai.value); if (v === '' || isNaN(+v)) return; ai.disabled = true; e.target.querySelector('button').remove(); answer(Math.abs(+v - q.a) < 1e-9, M(q.a)); };
  } else app.querySelectorAll('.opts button').forEach(b => b.onclick = () => {
    const ok = q.o[b.dataset.j] === q.a;
    app.querySelectorAll('.opts button').forEach(x => { x.disabled = true; if (q.o[x.dataset.j] === q.a) x.classList.add('ok'); });
    if (!ok) b.classList.add('bad'); answer(ok, M(q.a));
  });
}
function answer(ok, cor) {
  const q = Z.qs[Z.n]; Z.res.push(ok);
  if (!preview) { const s = U.s[Z.i]; s.q++; if (ok) s.k++; API.rpc('record_answer', { p_token: U.token, p_stage: Z.i + 1, p_ok: ok }).catch(() => {}); }
  const last = Z.n === 9;
  document.getElementById('fb').innerHTML = `<div class="fb ${ok ? 'ok' : 'bad'}"><b>${ok ? 'درست است!' : 'درست نبود. پاسخ درست: ' + cor}</b><div>${q.s}</div></div><div class="rowb"><button class="pri" id="bq">${last ? 'دیدن نتیجه' : 'سؤال بعد'}</button></div>`;
  const bq = document.getElementById('bq'); bq.focus(); bq.onclick = () => { Z.n++; last ? finish() : vQ(); };
}
async function finish() {
  const sc = Z.res.filter(Boolean).length, i = Z.i, wasM = !preview && U.s[i].m;
  if (!preview) {
    busy('در حال ثبت نتیجه…');
    const args = { p_token: U.token, p_stage: i + 1, p_score: sc, p_seconds: Math.round((Date.now() - Z.t0) / 1000), p_answers: Z.idx.map((j, k) => ({ i: j, ok: Z.res[k] })), p_replay: Z.replay };
    try {
      const r = await API.rpc('finish_attempt', args);
      if (r.error) return errBox(r.error, finish);
      U.s[i] = fromRow(r);
    } catch (e) { return errBox(e.message + ' (نتیجه هنوز ثبت نشده؛ «دوباره امتحان کن» را بزن.)', finish); }
  }
  vRes(sc, i, !wasM && !preview && U.s[i].m);
}
function vRes(sc, i, first) {
  top(); const ok = sc === 10, nextI = i + 1 < 9 ? i + 1 : null, s = preview ? null : U.s[i];
  app.innerHTML = `<div class="res"><div class="score" style="color:${ok ? 'var(--ok)' : 'var(--ink)'}">${fa(sc)}<span style="font-size:.4em" class="mut"> از ۱۰</span></div>
  ${ok ? `<h2>${first ? 'تسلط کامل! پلهٔ بعد باز شد.' : 'باز هم ۱۰ از ۱۰!'}</h2>${s && s.m ? `<div class="stars" style="font-size:28px">${st3(s.st)}</div>` : ''}`
      : `<h2>${sc >= 7 ? 'خیلی نزدیک بودی!' : 'یک بار دیگر تمرین کن'}</h2><p class="mut" style="max-width:46ch">برای عبور باید هر ۱۰ سؤال درست باشد. با ۱۰ سؤال تازه دوباره امتحان کن، یا اول درس را یک بار دیگر ببین.</p>`}
  <div class="rowb" style="justify-content:center">${ok ? (nextI !== null && (preview || (s && s.m)) && !allDone() ? `<button class="pri" id="bn">رفتن به مرحلهٔ ${fa(nextI + 1)}</button>` : '') : `<button class="pri" id="br">۱۰ سؤال تازه</button><button id="bl">مرور درس</button>`}<button id="bm">نقشهٔ مراحل</button></div><span class="msg" id="qm"></span></div>`;
  const g = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
  g('bn', () => vLesson(nextI)); g('br', () => startQuiz(i, document.getElementById('br'))); g('bl', () => vLesson(i)); g('bm', vMap);
}

document.getElementById('bMap').onclick = vMap;
document.getElementById('bOut').onclick = logout;

/* ---------- شروع ---------- */
(async () => {
  loadVideos();
  if (preview) { top(); return vMap(); }
  if (!API.configured) { vLogin('سامانه هنوز به Supabase وصل نشده است: فایل js/config.js را کامل کنید.'); return; }
  let t = null; try { t = localStorage.getItem(SK); } catch (e) {}
  if (t) load(t); else vLogin();
})();
}
