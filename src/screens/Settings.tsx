import { t } from '../i18n';
import { useRef, useState } from 'react';
import { useApp } from '../store';
import { AVATAR_COLORS, Avatar, BackHeader, Icon, Sheet, cssVar } from '../components/ui';
import { TzSelect } from './Onboard';
import { tzLabel } from '../lib/time';
import { audio } from '../lib/audio';
import { setLang, useLang } from '../i18n';

export function LangSwitch() {
  const lang = useLang();
  return (
    <div className="seg" style={{ padding: 3, flex: 'none' }}>
      <button className={lang === 'en' ? 'on' : ''} style={{ padding: '5px 12px', fontSize: 13 }} onClick={() => setLang('en')}>EN</button>
      <button className={lang === 'zh' ? 'on' : ''} style={{ padding: '5px 12px', fontSize: 13 }} onClick={() => setLang('zh')}>中文</button>
    </div>
  );
}

export function Settings() {
  const { api, data, reload, back, toast } = useApp();
  const me = data.profile;
  const [edit, setEdit] = useState<null | 'nick' | 'avatar' | 'tz'>(null);
  const [nick, setNick] = useState(me.nickname);
  const [ch, setCh] = useState(me.avatar_char);
  const [color, setColor] = useState(me.avatar_color);
  const [tz, setTz] = useState(me.timezone);
  const [vol, setVol] = useState(me.volume);
  const volT = useRef<number>();
  const [secs, setSecs] = useState(me.challenge_seconds);
  const secT = useRef<number>();

  const save = async (patch: Parameters<typeof api.updateProfile>[0]) => {
    try { await api.updateProfile(patch); await reload(); setEdit(null); toast(t('已保存', 'Saved')); } catch (e) { toast((e as Error).message); }
  };

  const Row = ({ icon, label, right, onClick }: { icon: string; label: string; right?: React.ReactNode; onClick?: () => void }) => {
    const inner = <><Icon name={icon} size={20} color="var(--green)" /><span className="grow" style={{ fontWeight: 500 }}>{label}</span>{right}{onClick && <Icon name="chevRight" size={16} color="var(--muted)" />}</>;
    return onClick ? <button className="list-row" style={{ padding: '14px 4px' }} onClick={onClick}>{inner}</button> : <div className="list-row" style={{ padding: '12px 4px' }}>{inner}</div>;
  };

  return (
    <div className="screen" style={{ gap: 16 }}>
      <BackHeader title={t('设置', 'Settings')} onBack={back} />
      <button className="row card strong" style={{ padding: '14px 16px', gap: 14, textAlign: 'left' }} onClick={() => setEdit('nick')}>
        <Avatar ch={me.avatar_char} color={me.avatar_color} size={56} />
        <span className="col grow" style={{ gap: 2 }}><span className="h3" style={{ fontWeight: 700 }}>{me.nickname}</span><span className="sub">{data.group?.name || t('还没有小组', 'No group yet')}</span></span>
        <Icon name="pencil" size={18} color="var(--muted)" />
      </button>

      <div className="list">
        <Row icon="globe" label={t('语言', 'Language')} right={<LangSwitch />} />
        <Row icon="pencil" label={t('显示名', 'Display name')} right={<span className="sub">{me.nickname}</span>} onClick={() => setEdit('nick')} />
        <Row icon="heart" label={t('头像', 'Avatar')} right={<Avatar ch={me.avatar_char} color={me.avatar_color} size={26} />} onClick={() => setEdit('avatar')} />
        <Row icon="alarm" label={t('我的时区', 'My time zone')} right={<span className="sub">{tzLabel(me.timezone)}</span>} onClick={() => setEdit('tz')} />
      </div>

      <div className="card strong col" style={{ gap: 10, padding: '14px 16px' }}>
        <div className="row"><Icon name="vibrate" size={20} color="var(--green)" /><span className="grow" style={{ fontWeight: 500 }}>{t('摇动挑战', 'Shake challenge')}</span><span className="round" style={{ color: 'var(--deep)', fontWeight: 600 }}>{t(`${secs} 秒`, `${secs} sec`)}</span></div>
        <input type="range" min={15} max={60} step={5} value={secs} style={{ ['--p' as string]: `${((secs - 15) / 45) * 100}%` }}
          onChange={(e) => { const v = +e.target.value; setSecs(v); clearTimeout(secT.current); secT.current = window.setTimeout(() => api.updateProfile({ challenge_seconds: v }).then(reload), 400); }} />
        <div className="row" style={{ justifyContent: 'space-between' }}><span className="cap">15s</span><span className="cap">{t('摇满才能关掉闹钟', 'Shake this long to stop the alarm')}</span><span className="cap">60s</span></div>
      </div>

      <div className="card strong col" style={{ gap: 12, padding: '14px 16px' }}>
        <div className="row"><Icon name="volume" size={20} color="var(--green)" /><span className="grow" style={{ fontWeight: 500 }}>{t('默认音量', 'Default volume')}</span><span className="round" style={{ color: 'var(--deep)', fontWeight: 600 }}>{vol}%</span></div>
        <input type="range" min={10} max={100} step={5} value={vol} style={{ ['--p' as string]: `${((vol - 10) / 90) * 100}%` }}
          onChange={(e) => { const v = +e.target.value; setVol(v); audio.setVolume(v); clearTimeout(volT.current); volT.current = window.setTimeout(() => api.updateProfile({ volume: v }).then(reload), 400); }} />
      </div>

      <div className="list">
        <Row icon="info" label={t('关于 Project Alarm', 'About Project Alarm')} right={<span className="sub">v0.4</span>} />
        <div className="list-row" style={{ alignItems: 'flex-start', padding: '12px 4px' }}><Icon name="moon" size={20} color="var(--green)" />
          <span className="cap" style={{ lineHeight: 1.7 }}>{t('网页版要在睡前打开闹钟页点「睡前开启待命」，并保持页面打开、屏幕常亮、插着电，闹钟才会准时响。建议同时设一个手机自带闹钟当备份；被手机闹钟叫醒后打开这里，1 小时内仍可以完成摇动挑战。', 'On the web, open the Alarm tab before bed and tap "Stand by", then keep the page open, the screen on and the phone plugged in so the alarm rings on time. Set your phone\'s own alarm as a backup too — if that wakes you, open the app within an hour to finish the shake challenge.')}</span></div>
      </div>
      <button className="btn danger-outline" onClick={() => api.signOut()}><Icon name="logout" size={18} />{t('退出登录', 'Log out')}</button>

      {edit === 'nick' && <Sheet onClose={() => setEdit(null)}>
        <div className="h2">{t('显示名', 'Display name')}</div>
        <label className="field"><input autoFocus value={nick} maxLength={10} onChange={(e) => setNick(e.target.value)} /></label>
        <button className="btn primary" disabled={!nick.trim()} onClick={() => save({ nickname: nick.trim() })}>{t('保存', 'Save')}</button>
      </Sheet>}
      {edit === 'avatar' && <Sheet onClose={() => setEdit(null)}>
        <div className="center"><Avatar ch={ch || '早'} color={color} size={84} /></div>
        <div className="label">{t('头像上的字', 'Letter on the avatar')}</div>
        <label className="field"><input value={ch} maxLength={2} onChange={(e) => setCh(e.target.value.slice(0, 2))} /></label>
        <div className="row"><span className="label grow">{t('颜色', 'Color')}</span>{AVATAR_COLORS.map((c) => <button key={c} className={`swatch ${color === c ? 'on' : ''}`} style={{ background: cssVar(c) }} onClick={() => setColor(c)} />)}</div>
        <button className="btn primary" disabled={!ch.trim()} onClick={() => save({ avatar_char: ch.trim(), avatar_color: color })}>{t('保存', 'Save')}</button>
      </Sheet>}
      {edit === 'tz' && <Sheet onClose={() => setEdit(null)}>
        <div className="h2">{t('我的时区', 'My time zone')}</div>
        <div className="sub">{t('闹钟按这个时区响。小组 22:00 的结算时区在小组信息里改。', 'Your alarms ring in this time zone. The group\'s 10 PM close uses the group time zone (change it in group info).')}</div>
        <TzSelect value={tz} onChange={setTz} />
        <button className="btn primary" onClick={() => save({ timezone: tz })}>{t('保存', 'Save')}</button>
      </Sheet>}
    </div>
  );
}
