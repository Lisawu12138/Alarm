import { t } from '../i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../store';
import { Avatar, BackHeader, Icon, Sheet, Switch } from '../components/ui';
import { WEEK_ORDER, wkName, wkShort, dayLabel, fmtClock, fmtUntil, hm, nextAlarm, zonedParts } from '../lib/time';
import { audio } from '../lib/audio';
import type { AlarmDay, Voice } from '../types';

type Day = Omit<AlarmDay, 'user_id'>;

export function morningVoicesFor(voices: Voice[], uid: string, at: number | null) {
  if (!at) return [];
  return voices.filter((v) => v.to_user === uid && v.kind === 'morning' && !v.used_at && v.for_alarm_at && Math.abs(Date.parse(v.for_alarm_at) - at) < 3 * 60000);
}

export async function playVoice(path: string) {
  const { api } = await import('../api');
  await audio.unlock();
  const buf = await audio.decode(await api.voiceAudio(path));
  await audio.playBuffer(buf);
}

function SunDot({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" style={{ flex: 'none' }}>
      {Array.from({ length: 8 }).map((_, i) => { const a = (i * Math.PI) / 4; return <line key={i} x1={28 + 19 * Math.cos(a)} y1={28 + 19 * Math.sin(a)} x2={28 + 25 * Math.cos(a)} y2={28 + 25 * Math.sin(a)} stroke="var(--olive)" strokeWidth="2" strokeLinecap="round" />; })}
      <circle cx="28" cy="28" r="14" fill="var(--sun)" stroke="var(--olive)" strokeWidth="1.2" />
    </svg>
  );
}

export function Radio({ on }: { on: boolean }) {
  return <span style={{ width: 22, height: 22, borderRadius: 999, flex: 'none', border: on ? '6px solid var(--green)' : '1.5px solid var(--olive)', background: on ? 'var(--white)' : 'transparent', boxSizing: 'border-box' }} />;
}

export function AlarmTab() {
  const { api, data, uid, reload, toast, go, armed, arm, voices, testRing } = useApp();
  const me = data.profile;
  const mine = data.alarms.filter((a) => a.user_id === uid);
  const initial: Day[] = [0, 1, 2, 3, 4, 5, 6].map((w) => {
    const a = mine.find((x) => x.weekday === w);
    return { weekday: w, alarm_time: a?.alarm_time ?? null, enabled: true };
  });
  const [days, setDays] = useState<Day[]>(initial);
  const next = nextAlarm(days.map((d) => ({ ...d, user_id: uid })), me.timezone);
  const nextWd = next ? zonedParts(next, me.timezone).wd : -1;
  const [sel, setSel] = useState<number>(nextWd >= 0 ? nextWd : zonedParts(Date.now(), me.timezone).wd);
  const [edit, setEdit] = useState(false);
  const saveT = useRef<number>();
  const selDay = days.find((d) => d.weekday === sel)!;

  const mv = morningVoicesFor(voices, uid, next);
  const chosen = mv.find((v) => v.selected);
  const fav = voices.find((v) => v.id === me.favorite_voice_id);
  const nick = (id: string) => data.members.find((m) => m.id === id)?.nickname || t('朋友', 'a friend');
  const lineup: { label: string; sub: string }[] = chosen
    ? [{ label: t(`${nick(chosen.from_user)}的语音留言`, `Voice message from ${nick(chosen.from_user)}`), sub: t('只响下一次', 'Next alarm only') }]
    : mv.map((v) => ({ label: t(`${nick(v.from_user)}的语音留言`, `Voice message from ${nick(v.from_user)}`), sub: t('只响下一次', 'Next alarm only') }));
  if (!lineup.length && fav) lineup.push({ label: t(`${nick(fav.from_user)}的常用音效`, `Saved sound from ${nick(fav.from_user)}`), sub: t('每天', 'Every day') });

  const persist = (nd: Day[]) => {
    setDays(nd);
    clearTimeout(saveT.current);
    saveT.current = window.setTimeout(async () => {
      try { await api.saveAlarmDays(nd); await reload(); } catch (e) { toast((e as Error).message); }
    }, 400);
  };

  return (
    <div className="screen with-tab" style={{ gap: 16 }}>
      <div className="h1 bold">{t('闹钟', 'Alarm')}</div>

      <div className="soft" style={{ border: '1px solid var(--olive)', padding: '16px 18px', gap: 12, display: 'flex', flexDirection: 'column' }}>
        <div className="row" style={{ gap: 14 }}>
          <SunDot />
          <div className="col grow" style={{ gap: 2 }}>
            {next ? (<>
              <div className="sub" style={{ color: 'var(--ink)', fontWeight: 500 }}>{dayLabel(next, me.timezone)} · {fmtUntil(next)}</div>
              <div className="big-time" style={{ fontSize: 54, color: 'var(--deep)' }}>{fmtClock(next, me.timezone)}</div>
            </>) : (<>
              <div className="sub">{t('还没有闹钟', 'No alarm yet')}</div>
              <div className="big-time" style={{ fontSize: 44, color: 'var(--deep)', opacity: 0.5 }}>--:--</div>
            </>)}
          </div>
        </div>
        {next && (
          <button className="row" onClick={() => arm(!armed)} style={{ background: armed ? 'var(--deep)' : 'var(--white)', color: armed ? 'var(--paper)' : 'var(--deep)', border: '1px solid var(--olive)', borderRadius: 12, padding: '10px 12px', gap: 10, textAlign: 'left' }}>
            <Icon name="moon" size={18} color={armed ? 'var(--sun)' : 'var(--green)'} />
            <span className="grow" style={{ fontSize: 14, fontWeight: 500 }}>{armed ? t('待命中 · 屏幕保持常亮', 'Standing by · screen stays on') : t('睡前开启待命', 'Stand by before bed')}</span>
            <span style={{ fontSize: 12, opacity: 0.75 }}>{armed ? t('取消', 'Cancel') : t('网页版需要', 'Needed on web')}</span>
          </button>
        )}
      </div>

      <div className="week">
        {WEEK_ORDER.map((w) => {
          const d = days.find((x) => x.weekday === w)!;
          const isNext = w === nextWd && !!d.alarm_time;
          return (
            <button key={w} className={`day ${d.alarm_time ? '' : 'rest'} ${isNext ? 'next' : ''} ${sel === w ? 'sel' : ''}`} onClick={() => (sel === w ? setEdit(true) : setSel(w))}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>{wkShort(w)}</span>
              {d.alarm_time ? <span className="num" style={{ fontSize: 13, fontWeight: 600, color: 'var(--deep)' }}>{hm(d.alarm_time)}</span> : <Icon name="moon" size={15} color="var(--muted)" />}
            </button>
          );
        })}
      </div>

      <button className="row card strong" style={{ padding: '14px 16px', gap: 12, textAlign: 'left' }} onClick={() => setEdit(true)}>
        <span className="grow" style={{ fontWeight: 500, fontSize: 16 }}>{wkName(sel)}</span>
        <span className="num" style={{ fontSize: 20, fontWeight: 600, color: selDay.alarm_time ? 'var(--deep)' : 'var(--muted)' }}>{selDay.alarm_time ? hm(selDay.alarm_time) : t('休息', 'Day off')}</span>
        <Icon name="chevRight" size={18} color="var(--muted)" />
      </button>

      <div className="col" style={{ gap: 8 }}>
        <div className="row"><span className="h3 grow">{t('闹钟声音', 'Alarm sound')}</span>
          <button className="link" style={{ fontSize: 14, color: 'var(--green)' }} onClick={() => go({ name: 'sounds' })}>{t('更换', 'Change')}</button></div>
        {lineup.length > 0 && (
          <div className="col" style={{ gap: 0 }}>
            {lineup.map((x, i) => (
              <div key={i} className="row" style={{ padding: '10px 2px', borderBottom: '1px solid var(--line)', gap: 12 }}>
                <span className="center round" style={{ width: 24, height: 24, borderRadius: 999, border: '1px solid var(--olive)', fontSize: 12, fontWeight: 600, color: 'var(--deep)', flex: 'none' }}>{i + 1}</span>
                <span className="grow" style={{ fontSize: 15 }}>{x.label}</span><span className="cap">{x.sub}</span>
              </div>
            ))}
            {!chosen && mv.length > 1 && <div className="cap" style={{ padding: '6px 2px' }}>{t('多条留言会随机轮流播放', 'Messages play in a random rotation')}</div>}
          </div>
        )}
        <div className="label" style={{ marginTop: 4 }}>{lineup.length ? t('留言放完后', 'Then') : t('默认铃声', 'Default tone')}</div>
        <div className="row card" style={{ padding: '10px 12px 10px 16px', gap: 12 }}>
          <Radio on /><span className="grow" style={{ fontWeight: 500 }}>{t('晨露', 'Morning Dew')}</span>
          <button className="icon-btn" style={{ background: 'var(--mint)', border: '1px solid var(--olive)' }} aria-label="play" onClick={async () => { await audio.unlock(); audio.setVolume(me.volume); audio.previewRing(); }}><Icon name="play" size={14} color="var(--deep)" /></button>
        </div>
      </div>

      <button className="btn white" style={{ border: '1px solid var(--olive)', borderRadius: 14, fontWeight: 500 }} onClick={() => testRing()}><Icon name="alarm" size={18} />{t('预览闹钟', 'Preview alarm')}</button>

      {edit && (
        <DayEditor day={selDay} onClose={() => setEdit(false)}
          onSave={(d, all) => { persist(days.map((x) => (all ? (x.alarm_time || x.weekday === d.weekday ? { ...x, alarm_time: d.alarm_time } : x) : x.weekday === d.weekday ? d : x))); setEdit(false); }} />
      )}
    </div>
  );
}

function DayEditor({ day, onClose, onSave }: { day: Day; onClose: () => void; onSave: (d: Day, all: boolean) => void }) {
  const [rest, setRest] = useState(!day.alarm_time);
  const [tm, setTm] = useState(hm(day.alarm_time) || '07:30');
  const [all, setAll] = useState(false);
  return (
    <Sheet onClose={onClose}>
      <div className="h2">{wkName(day.weekday)}</div>
      {!rest && <label className="field" style={{ justifyContent: 'center', height: 84 }}>
        <input type="time" value={tm} onChange={(e) => setTm(e.target.value)} style={{ fontFamily: 'var(--serif)', fontSize: 46, fontWeight: 300, textAlign: 'center', color: 'var(--deep)' }} /></label>}
      <div className="card strong col" style={{ gap: 0 }}>
        <div className="row" style={{ padding: '12px 16px' }}><Icon name="moon" size={18} color="var(--green)" /><span className="grow" style={{ fontWeight: 500 }}>{t('这天休息', 'Day off')}</span><Switch on={rest} onChange={setRest} /></div>
        {!rest && <div className="row" style={{ padding: '12px 16px', borderTop: '1px solid var(--line)' }}><Icon name="alarm" size={18} color="var(--green)" /><span className="grow" style={{ fontWeight: 500 }}>{t('所有响铃日都用这个时间', 'Use for every alarm day')}</span><Switch on={all} onChange={setAll} /></div>}
      </div>
      <button className="btn primary" onClick={() => onSave({ ...day, alarm_time: rest ? null : tm + ':00' }, all && !rest)}>{t('好', 'Done')}</button>
    </Sheet>
  );
}

export function SoundPicker() {
  const { api, data, uid, voices, reload, reloadVoices, back, toast, testRing } = useApp();
  const me = data.profile;
  const next = nextAlarm(data.alarms.filter((a) => a.user_id === uid), me.timezone);
  const mv = useMemo(() => morningVoicesFor(voices, uid, next), [voices, uid, next]);
  const favs = voices.filter((v) => v.to_user === uid && v.kind === 'favorite');
  const [playing, setPlaying] = useState<string | null>(null);
  const nick = (id: string) => data.members.find((m) => m.id === id);

  useEffect(() => () => audio.stopAll(), []);

  const play = async (v: Voice) => {
    if (playing === v.id) { audio.stopVoice(); setPlaying(null); return; }
    setPlaying(v.id);
    try { await playVoice(v.storage_path); } catch { toast(t('这段语音播放不了', "Can't play this clip")); }
    setPlaying((p) => (p === v.id ? null : p));
  };
  const pickMorning = async (id: string | null) => {
    for (const v of mv) { const s = v.id === id; if (v.selected !== s) await api.updateVoice(v.id, { selected: s }); }
    await reloadVoices();
  };
  const ago = (iso: string) => { const d = new Date(iso); return t(`${d.getMonth() + 1}/${d.getDate()} 录`, `${d.getMonth() + 1}/${d.getDate()}`); };
  const PlayBtn = ({ v }: { v: Voice }) => (
    <button className="icon-btn" style={{ background: 'var(--mint)', border: '1px solid var(--olive)' }} onClick={() => play(v)} aria-label="play"><Icon name={playing === v.id ? 'pause' : 'play'} size={14} color="var(--deep)" /></button>
  );
  const Row = ({ v, on, onPick }: { v: Voice; on: boolean; onPick: () => void }) => {
    const p = nick(v.from_user);
    return (
      <div className="list-row" style={{ padding: '12px 4px' }}>
        <button className="row grow" style={{ gap: 12, textAlign: 'left' }} onClick={onPick}>
          <Radio on={on} />{p && <Avatar ch={p.avatar_char} color={p.avatar_color} size={34} />}
          <span className="col" style={{ gap: 1 }}><span style={{ fontWeight: on ? 700 : 500 }}>{p?.nickname || t('朋友', 'A friend')}</span><span className="cap">{((v.duration_ms || 0) / 1000).toFixed(0)}{t(' 秒', ' sec')} · {ago(v.created_at)}</span></span>
        </button>
        <PlayBtn v={v} />
      </div>
    );
  };
  const DefaultRow = ({ on, onPick, label, sub, icon }: { on: boolean; onPick: () => void; label: string; sub: string; icon: 'shuffle' | 'sun' }) => (
    <button className="list-row" style={{ padding: '12px 4px' }} onClick={onPick}>
      <Radio on={on} /><span className="center" style={{ width: 34, height: 34, borderRadius: 999, background: 'var(--sun)', border: '1px solid var(--olive)', flex: 'none' }}><Icon name={icon} size={17} color="var(--deep)" /></span>
      <span className="col grow" style={{ gap: 1 }}><span style={{ fontWeight: on ? 700 : 500 }}>{label}</span><span className="cap">{sub}</span></span>
    </button>
  );

  return (
    <div className="screen" style={{ gap: 12 }}>
      <BackHeader title={t('闹钟声音', 'Alarm sound')} sub={next ? t(`${dayLabel(next, me.timezone)} ${fmtClock(next, me.timezone)} 的闹钟`, `${dayLabel(next, me.timezone)} alarm · ${fmtClock(next, me.timezone)}`) : t('还没有设闹钟', 'No alarm set yet')} onBack={back} />

      <div className="row" style={{ gap: 8, paddingTop: 4 }}><span className="h3">{t('明早留言', 'Morning message')}</span><span className="chip" style={{ background: 'var(--sun)', color: 'var(--deep)', border: '1px solid var(--olive)' }}>{t('只播一次', 'Plays once')}</span></div>
      {mv.length ? (
        <div className="list">
          <DefaultRow on={!mv.some((v) => v.selected)} onPick={() => pickMorning(null)} icon="shuffle" label={t('默认', 'Default')} sub={t(`${mv.length} 条留言随机轮流播`, `All ${mv.length} message${mv.length > 1 ? 's' : ''} in random order`)} />
          {mv.map((v) => <Row key={v.id} v={v} on={v.selected} onPick={() => pickMorning(v.id)} />)}
        </div>
      ) : <div className="sub" style={{ lineHeight: 1.6 }}>{t('还没有人给你录明早留言。朋友在小组页点你旁边的「录音」就能录。', 'No morning messages yet. Friends can tap "Record" next to your name on the group page.')}</div>}

      <div className="h3" style={{ paddingTop: 8 }}>{t('收藏的声音', 'Saved sounds')}</div>
      <div className="cap" style={{ marginTop: -6 }}>{t('没有明早留言时每天播放', 'Plays every day when there is no morning message')}</div>
      <div className="list">
        <DefaultRow on={!me.favorite_voice_id} onPick={() => api.updateProfile({ favorite_voice_id: null }).then(reload)} icon="sun" label={t('默认 · 晨露', 'Default · Morning Dew')} sub={t('内置铃声', 'Built-in tone')} />
        {favs.map((v) => <Row key={v.id} v={v} on={me.favorite_voice_id === v.id} onPick={() => api.updateProfile({ favorite_voice_id: v.id }).then(reload)} />)}
      </div>
      {!favs.length && <div className="cap">{t('朋友给你录的常用声音会出现在这里。', 'Sounds friends save for you will show up here.')}</div>}

      <div className="row" style={{ background: 'var(--mint)', border: '1px solid var(--olive)', borderRadius: 14, padding: '14px 16px', marginTop: 8 }}>
        <div className="grow"><div style={{ fontWeight: 500, color: 'var(--deep)', fontSize: 15 }}>{t('自动播放实时叫醒', 'Auto-play live wake-up calls')}</div><div className="cap" style={{ color: 'var(--ink)' }}>{t('关闭后需要你手动接听', "When off, you'll tap to answer")}</div></div>
        <Switch on={me.allow_live_autoplay} onChange={(v) => api.updateProfile({ allow_live_autoplay: v }).then(reload)} />
      </div>
      <button className="btn white sm" style={{ border: '1px solid var(--olive)', borderRadius: 14, fontWeight: 500 }} onClick={() => testRing(true)}><Icon name="phone" size={17} />{t('预览实时叫醒', 'Preview live call')}</button>
    </div>
  );
}
