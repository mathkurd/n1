/* ارتباط با Supabase از راه REST (بدون کتابخانهٔ بیرونی، تا به CDN وابسته نباشد) */
const API = (() => {
  const U = (window.CONFIG.SUPABASE_URL || '').replace(/\/$/, '');
  const K = window.CONFIG.SUPABASE_ANON_KEY || '';
  const configured = U.startsWith('https://') && !U.includes('YOUR-PROJECT') && K && !K.startsWith('YOUR-');

  async function req(path, { method = 'GET', body, token, headers = {} } = {}) {
    if (!configured) throw new Error('سامانه هنوز به Supabase وصل نشده است (فایل js/config.js را کامل کنید).');
    let r;
    try {
      r = await fetch(U + path, {
        method,
        headers: { apikey: K, Authorization: 'Bearer ' + (token || K), 'Content-Type': 'application/json', ...headers },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    } catch (e) { throw new Error('اتصال به سرور برقرار نشد؛ اینترنت را بررسی کن و دوباره امتحان کن.'); }
    const t = await r.text();
    let d = null; try { d = t ? JSON.parse(t) : null; } catch (e) { d = t; }
    if (!r.ok) throw new Error((d && (d.message || d.error_description || d.msg || d.error)) || ('خطای سرور ' + r.status));
    return d;
  }
  const rpc = (fn, args, token) => req('/rest/v1/rpc/' + fn, { method: 'POST', body: args || {}, token });

  /* ورود دبیر با Supabase Auth */
  const TK = 'jabr7-teacher-session';
  function session() { try { return JSON.parse(sessionStorage.getItem(TK)); } catch (e) { return null; } }
  function keep(d) { const s = { at: d.access_token, rt: d.refresh_token, exp: Date.now() + (d.expires_in - 60) * 1000, email: d.user && d.user.email }; try { sessionStorage.setItem(TK, JSON.stringify(s)); } catch (e) {} return s; }
  async function signIn(email, password) { return keep(await req('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } })); }
  async function token() {
    let s = session(); if (!s) return null;
    if (Date.now() > s.exp) {
      try { s = keep(await req('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.rt } })); }
      catch (e) { signOut(); return null; }
    }
    return s.at;
  }
  function signOut() { try { sessionStorage.removeItem(TK); } catch (e) {} }

  return { configured, req, rpc, signIn, signOut, token, session };
})();
