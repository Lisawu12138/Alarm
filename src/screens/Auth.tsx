import { useState } from 'react';
import { api } from '../api';
import { Icon, PetSprite } from '../components/ui';
import { localTz } from '../lib/time';
import { t } from '../i18n';
import { LangSwitch } from './Settings';

function Sunrise() {
  // sun dome with rays, drawn to the full width of the screen
  const rays = Array.from({ length: 9 }, (_, i) => -80 + i * 20);
  return (
    <svg viewBox="0 0 390 120" width="100%" style={{ display: 'block', marginBottom: -1 }} preserveAspectRatio="none">
      {rays.map((a) => {
        const r = (a * Math.PI) / 180;
        const cx = 195, cy = 250, r0 = 196, r1 = 214;
        const x0 = cx + r0 * Math.sin(r), y0 = cy - r0 * Math.cos(r), x1 = cx + r1 * Math.sin(r), y1 = cy - r1 * Math.cos(r);
        return <line key={a} x1={x0} y1={y0 - 8} x2={x1} y2={y1 - 8} stroke="var(--olive)" strokeWidth="5" strokeLinecap="round" />;
      })}
      {rays.map((a) => {
        const r = (a * Math.PI) / 180;
        const cx = 195, cy = 250, r0 = 196, r1 = 214;
        const x0 = cx + r0 * Math.sin(r), y0 = cy - r0 * Math.cos(r), x1 = cx + r1 * Math.sin(r), y1 = cy - r1 * Math.cos(r);
        return <line key={'i' + a} x1={x0} y1={y0 - 8} x2={x1} y2={y1 - 8} stroke="var(--sun)" strokeWidth="3" strokeLinecap="round" />;
      })}
      <path d="M -10 120 C 60 40, 140 50, 195 50 S 330 40, 400 120 Z" fill="var(--sun)" stroke="var(--olive)" strokeWidth="1.5" />
    </svg>
  );
}

export function AuthScreen() {
  const [mode, setMode] = useState<'home' | 'login' | 'signup' | 'phone'>('home');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [nick, setNick] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [phone, setPhone] = useState('+1 ');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const e164 = () => '+' + phone.replace(/[^0-9]/g, '');
  const sendCode = async () => {
    setErr('');
    if (e164().length < 9) return setErr(t('手机号看起来不完整', "That phone number looks incomplete"));
    setBusy(true);
    try { await api.sendPhoneCode(e164()); setCodeSent(true); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const verify = async () => {
    setErr(''); setBusy(true);
    try { await api.verifyPhoneCode(e164(), code.trim()); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };

  const submit = async () => {
    setErr('');
    if (!email.includes('@')) return setErr(t('邮箱格式不对', "That email doesn't look right"));
    if (pw.length < 6) return setErr(t('密码至少 6 位', 'Password needs at least 6 characters'));
    if (mode === 'signup' && !nick.trim()) return setErr(t('起个昵称吧', 'Pick a nickname'));
    setBusy(true);
    try {
      if (mode === 'signup') {
        const r = await api.signUp(email.trim(), pw, nick.trim().slice(0, 10), localTz());
        if (r.needsConfirm) setSent(true);
      } else await api.signIn(email.trim(), pw);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const google = async () => {
    setErr('');
    try { await api.signInWithGoogle(); } catch (e) { setErr((e as Error).message); }
  };

  return (
    <div className="screen" style={{ padding: 0, gap: 0 }}>
      <div className="row" style={{ justifyContent: 'flex-end', padding: 'calc(14px + var(--safe-t)) 20px 0' }}><LangSwitch /></div>
      <div className="center col" style={{ flex: 1, minHeight: 150, gap: 0 }}>
        {mode === 'home' ? (
          <div className="bob" style={{ marginTop: 40 }}><PetSprite species="frog" stage={1} height={40} /></div>
        ) : (
          <div className="col" style={{ alignItems: 'center', gap: 10 }}>
            <PetSprite species="frog" stage={1} height={34} />
            <div className="h1" style={{ fontFamily: 'var(--round)', fontWeight: 600 }}>{mode === 'signup' ? t('创建账号', 'Create an account') : mode === 'phone' ? t('手机号登录', 'Phone login') : t('邮箱登录', 'Email login')}</div>
          </div>
        )}
      </div>
      <Sunrise />
      <div style={{ background: 'var(--sun)', padding: '0 28px calc(22px + var(--safe-b))', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {sent ? (
          <div className="col" style={{ gap: 10, alignItems: 'center', textAlign: 'center', padding: '10px 0' }}>
            <div className="h3" style={{ fontWeight: 700 }}>{t('去邮箱点一下确认链接', 'Check your inbox and tap the confirmation link')}</div>
            <div className="sub" style={{ color: 'var(--ink)' }}>{t('确认后回到这里登录就行。', 'Then come back here and log in.')}</div>
            <button className="btn primary square sm" onClick={() => { setSent(false); setMode('login'); }}>{t('去登录', 'Go to log in')}</button>
          </div>
        ) : mode === 'home' ? (
          <>
            <button className="btn primary square" onClick={google}><span className="center" style={{ background: 'var(--white)', borderRadius: 999, width: 24, height: 24 }}><svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg></span>{t('用 Google 登录', 'Log in with Google')}</button>
            <button className="btn white square" style={{ border: '1px solid var(--oliveSoft)', fontWeight: 500 }} onClick={() => setMode('login')}>{t('用邮箱登录', 'Log in with Email')}</button>
            <button style={{ height: 40, fontSize: 17, fontWeight: 500, color: 'var(--deep)' }} onClick={() => { setMode('phone'); setErr(''); }}>{t('用手机号登录', 'Log in with phone')}</button>
            {err && <div className="err tc">{err}</div>}
            <div className="tc" style={{ fontSize: 13, marginTop: 10 }}>{t('还没有账号？', "Don't have an account?")} <button className="link" onClick={() => setMode('signup')}>{t('注册', 'Sign up')}</button></div>
            <div className="tc" style={{ fontSize: 11, lineHeight: 1.5 }}>{t('继续即表示你同意服务条款和隐私政策。', 'By continuing, you agree to our Terms of Service and Privacy Policy.')}</div>
          </>
        ) : mode === 'phone' ? (
          <>
            <label className="field"><input placeholder={t('手机号（含国家区号）', 'Phone number with country code')} type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={codeSent} /></label>
            {codeSent && <label className="field"><input placeholder={t('6 位验证码', '6-digit code')} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => e.key === 'Enter' && verify()} /></label>}
            {err && <div className="err">{err}</div>}
            {codeSent
              ? <button className="btn primary square" disabled={busy || code.length < 6} onClick={verify}>{t('登录', 'Log in')}</button>
              : <button className="btn primary square" disabled={busy} onClick={sendCode}>{t('发送验证码', 'Send code')}</button>}
            <div className="row" style={{ justifyContent: 'space-between', fontSize: 14, fontWeight: 500, padding: '4px 4px 0' }}>
              <button onClick={() => { setMode('home'); setErr(''); setCodeSent(false); setCode(''); }}>{t('返回', 'Back')}</button>
              {codeSent && <button onClick={() => { setCodeSent(false); setCode(''); }}>{t('换个号码', 'Change number')}</button>}
            </div>
          </>
        ) : (
          <>
            {mode === 'signup' && <label className="field"><input placeholder={t('昵称（朋友看到的名字）', 'Nickname (what friends see)')} value={nick} maxLength={10} onChange={(e) => setNick(e.target.value)} /></label>}
            <label className="field"><input placeholder={t('邮箱', 'Email')} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label className="field"><input placeholder={t('密码（至少 6 位）', 'Password (6+ characters)')} type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} /></label>
            {err && <div className="err">{err}</div>}
            <button className="btn primary square" disabled={busy} onClick={submit}>{mode === 'signup' ? t('注册并开始', 'Sign up') : t('登录', 'Log in')}</button>
            <div className="row" style={{ justifyContent: 'space-between', fontSize: 14, fontWeight: 500, padding: '4px 4px 0' }}>
              <button onClick={() => { setMode('home'); setErr(''); }}>{t('返回', 'Back')}</button>
              <button onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setErr(''); }}>{mode === 'signup' ? t('已有账号？登录', 'Have an account? Log in') : t('没有账号？注册', 'New here? Sign up')}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
