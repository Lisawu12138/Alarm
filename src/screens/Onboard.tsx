import { t } from '../i18n';
import { useEffect, useState } from 'react';
import { useApp } from '../store';
import { Avatar, BackHeader, Icon, PetSprite } from '../components/ui';
import { allTimezones, localTz, tzLabel } from '../lib/time';
import type { GroupPreview } from '../types';

export function CodeBoxes({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <label style={{ position: 'relative', display: 'flex', gap: 7 }}>
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="code-box" style={i === value.length ? { borderWidth: 1.5, borderColor: 'var(--green)' } : undefined}>
          {value[i] || (i === value.length ? <span style={{ width: 2, height: 24, background: 'var(--deep)' }} /> : '')}
        </div>
      ))}
      <input className="code-input" autoFocus={autoFocus} value={value} maxLength={6} autoCapitalize="characters" autoComplete="off"
        onChange={(e) => onChange(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} />
    </label>
  );
}

export function TzSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const list = allTimezones();
  return (
    <label className="field" style={{ gap: 10 }}>
      <Icon name="globe" size={18} color="var(--green)" />
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {!list.includes(value) && <option value={value}>{tzLabel(value)}</option>}
        {list.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')} ({tzLabel(z).split(' · ')[1]})</option>)}
      </select>
    </label>
  );
}

/** Lily pad with a little notch */
export function LilyPad({ width = 320, color = 'var(--mint)' }: { width?: number; color?: string }) {
  const h = width * 0.26;
  return (
    <svg width={width} height={h} viewBox="0 0 320 84" style={{ display: 'block' }}>
      <path d="M160 6 C250 6 316 24 316 44 C316 64 250 80 160 80 C120 80 92 77 72 72 L94 50 L56 68 C26 60 4 52 4 44 C4 24 70 6 160 6 Z" fill={color} stroke="var(--olive)" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M160 44 L108 66 M160 44 L230 70 M160 44 L262 22 M160 44 L118 16" stroke="var(--olive)" strokeOpacity=".18" strokeWidth="1" />
    </svg>
  );
}

export function Onboard() {
  const { api, data, reload, toast } = useApp();
  const invite = sessionStorage.getItem('pa_invite') || '';
  const [mode, setMode] = useState<'start' | 'create' | 'join'>(invite ? 'join' : 'start');
  const [name, setName] = useState('');
  const [tz, setTz] = useState(localTz());
  const [code, setCode] = useState(invite);
  const [preview, setPreview] = useState<GroupPreview | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (code.length !== 6) { setPreview(undefined); return; }
    let live = true;
    api.previewGroup(code).then((p) => live && setPreview(p)).catch(() => live && setPreview(null));
    return () => { live = false; };
  }, [code, api]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); sessionStorage.removeItem('pa_invite'); await reload(); } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };

  if (mode === 'create') return (
    <div className="screen">
      <BackHeader title={t('创建小组', 'Create a group')} onBack={() => setMode('start')} />
      <div className="col" style={{ gap: 8 }}><div className="label">{t('组名', 'Group name')}</div>
        <label className="field"><input value={name} maxLength={20} placeholder={t('比如：早八互助会', 'e.g. Early Birds')} onChange={(e) => setName(e.target.value)} /></label></div>
      <div className="col" style={{ gap: 8 }}><div className="label">{t('小组时区', 'Group time zone')}</div><TzSelect value={tz} onChange={setTz} />
        <div className="cap" style={{ lineHeight: 1.6 }}>{t('每晚 22:00（按这个时区）结算一天：全组起床就发一杯蛋白奶昔，没人喂伙伴就会饿。之后可以在小组信息里改。', 'Each day closes at 10 PM in this time zone: if everyone wakes up you earn a protein shake, and if nobody feeds your companion it goes hungry. You can change this later.')}</div></div>
      <div className="spacer" />
      <button className="btn mint" disabled={!name.trim() || busy} onClick={() => run(() => api.createGroup(name.trim(), tz))}>{t('创建', 'Create')}</button>
    </div>
  );

  if (mode === 'join') return (
    <div className="screen">
      <BackHeader title={t('用邀请码加入', 'Join with an invite code')} onBack={() => setMode('start')} />
      <CodeBoxes value={code} onChange={setCode} autoFocus />
      {preview === null && <div className="err">{t('没有找到这个邀请码', "Couldn't find that invite code")}</div>}
      {preview && (
        <>
          <div className="row round" style={{ gap: 6, color: 'var(--green)', fontSize: 13, fontWeight: 500 }}><Icon name="check" size={15} />{t('找到了这个小组', 'Group found')}</div>
          <div className="soft col" style={{ padding: '20px 20px', gap: 14 }}>
            <div className="h1" style={{ fontSize: 26 }}>{preview.name}</div>
            <div className="row">
              <div className="row" style={{ gap: 0 }}>{preview.members.map((m, i) => <div key={i} style={{ marginLeft: i ? -8 : 0 }}><Avatar ch={m.avatar_char} color={m.avatar_color} size={38} /></div>)}</div>
              <span className="round" style={{ fontSize: 14, fontWeight: 600 }}>{t(`${preview.members.length} 位成员`, `${preview.members.length} members`)}</span>
            </div>
            <div className="card list" style={{ borderRadius: 14 }}>
              <div className="list-row" style={{ padding: '12px 14px' }}><Icon name="globe" size={18} color="var(--green)" /><span className="grow" style={{ fontWeight: 500 }}>{t('时区', 'Time zone')}</span><span className="sub">{tzLabel(preview.timezone)}</span></div>
              <div className="list-row" style={{ padding: '12px 14px' }}><Icon name="paw" size={18} color="var(--green)" /><span className="grow" style={{ fontWeight: 500 }}>{t('宠物', 'Pet')}</span>
                {preview.pet ? <span className="row" style={{ gap: 6 }}><PetSprite species={preview.pet.species} stage={1} height={22} /><span className="sub">{preview.pet.name}</span></span> : <span className="sub">{t('入组后一起领养', 'Adopt after joining')}</span>}</div>
            </div>
          </div>
        </>
      )}
      <div className="spacer" />
      <button className="btn mint" disabled={!preview || busy} onClick={() => run(() => api.joinGroup(code))}>{preview ? t(`加入${preview.name}`, `Join ${preview.name}`) : t('加入', 'Join')}</button>
    </div>
  );

  return (
    <div className="screen" style={{ gap: 14 }}>
      <div className="col" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18, minHeight: 330 }}>
        <div style={{ position: 'relative', width: 320, height: 150 }}>
          <div style={{ position: 'absolute', left: 0, bottom: 0 }}><LilyPad width={320} /></div>
          <div style={{ position: 'absolute', left: 34, bottom: 34 }}><PetSprite species="frog" stage={1} height={34} /></div>
          <div className="bob" style={{ position: 'absolute', right: 34, bottom: 30 }}><PetSprite species="frog" stage={3} height={98} /></div>
        </div>
        <div className="tc" style={{ fontSize: 15, lineHeight: 1.7, marginTop: 40 }}>
          {t(`你好，${data.profile.nickname}。`, 'Wake up with friends.')}<br />{t('和朋友一起早起，一起养大一只小伙伴。', 'Raise a little companion together.')}
        </div>
      </div>
      <button className="row" onClick={() => setMode('create')} style={{ background: 'var(--mint)', border: '1px solid var(--olive)', borderRadius: 14, padding: '18px 18px', gap: 14, textAlign: 'left' }}>
        <span className="center" style={{ background: 'var(--sun)', borderRadius: 999, width: 40, height: 40 }}><Icon name="plus" size={22} color="var(--deep)" /></span>
        <span className="grow"><div className="round" style={{ fontWeight: 600, fontSize: 17, color: 'var(--deep)' }}>{t('创建小组', 'Create a group')}</div><div className="cap" style={{ color: 'var(--ink)' }}>{t('建好后邀请朋友加入', 'Invite friends after setup.')}</div></span>
        <Icon name="chevRight" color="var(--deep)" />
      </button>
      <button className="col" onClick={() => setMode('join')} style={{ background: 'var(--white)', borderRadius: 14, padding: '16px 18px', gap: 12, textAlign: 'left' }}>
        <div className="row"><span className="grow round" style={{ fontSize: 17, fontWeight: 600, color: 'var(--deep)' }}>{t('用邀请码加入', 'Join with an invite code')}</span><Icon name="chevRight" color="var(--deep)" /></div>
        <div className="row" style={{ gap: 7 }}>{Array.from({ length: 6 }).map((_, i) => <div key={i} className="center" style={{ flex: 1, height: 46, borderRadius: 10, border: '1px solid var(--olive)' }}>{i === 0 && <span style={{ width: 2, height: 20, background: 'var(--deep)' }} />}</div>)}</div>
      </button>
    </div>
  );
}
