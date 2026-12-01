import { t } from '../i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../store';
import { Avatar, BackHeader, Icon, Sheet, Switch } from '../components/ui';
import { WEEK_ORDER, wkName, wkShort, dayLabel, fmtClock, fmtUntil, hm, nextAlarm, zonedParts } from '../lib/time';
import { audio } from '../lib/audio';
import type { AlarmDay, Profile, Voice } from '../types';

type Day = Omit<AlarmDay, 'user_id'>;

export function morningVoicesFor(voices: Voice[], uid: string, at: number | null) {
  if (!at) return [];
  return voices.filter((v) => v.to_user === uid && v.kind === 'morning' && !v.used_at && v.for_alarm_at && Math.abs(Date.parse(v.for_alarm_at) - at) < 3 * 60000);
}

/** Each alarm plays exactly one sound: one friend's morning message, or the default tone. */
export function alarmChoice(voices: Voice[], uid: string, me: Profile, at: number | null): Voice | null {
  if (!at) return null;
  if (me.tone_alarm_at && Math.abs(Date.parse(me.tone_alarm_at) - at) < 3 * 60000) return null;
  const mv = morningVoicesFor(voices, uid, at);
  return mv.find((v) => v.selected) || mv.slice().sort((a, b) => b.created_at.localeCompare(a.created_at))[0] || null;
}

export async function playVoice(path: string) {
  const { api } = await import('../api');
  await audio.unlock();
  const buf = await audio.decode(await api.voiceAudio(path));
  await audio.playBuffer(buf);
}

export function Radio({ on }: { on: boolean }) {
  return <span style={{ width: 22, height: 22, borderRadius: 999, flex: 'none', border: on ? '6px solid var(--deep)' : '1.5px solid var(--olive)', background: on ? 'var(--white)' : 'var(--soft)', boxSizing: 'border-box' }} />;
}

export function AlarmTab() {
  const { api, data, uid, reload, toast, go, armed, arm, voices, testRing, member } = useApp();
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
  const [secs, setSecs] = useState(me.challenge_seconds);
  const saveT = useRef<number>();
  const secT = useRef<number>();
  const selDay = days.find((d) => d.weekday === sel)!;
  const choice = alarmChoice(voices, uid, me, next);
  const soundLabel = choice ? t(`明早留言 · ${member(choice.from_user)?.nickname || '朋友'}`, `Morning message · ${member(choice.from_user)?.nickname || 'a friend'}`) : t('默认铃声：晨露', 'Default tone: Morning Dew');

  const persist = (nd: Day[]) => {
    setDays(nd);
    clearTimeout(saveT.current);
    saveT.current = window.setTimeout(async () => {
      try { await api.saveAlarmDays(nd); await reload(); } catch (e) { toast((e as Error).message); }
    }, 400);
  };
  const until = next ? fmtUntil(next) : '';
  const day = next ? dayLabel(next, me.timezone).split(' · ')[0] : '';

  return (
    <div className="screen with-tab" style={{ gap: 14 }}>
      <div className="h1 bold">{t('闹钟', 'Alarm')}</div>

      <div className="soft col" style={{ padding: '16px 18px', gap: 6 }}>
        <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--deep)' }}>{t('下一次闹钟', 'Next alarm')}</div>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <span className="grow" style={{ fontSize: 56, fontWeight: 500, color: 'var(--deep)', lineHeight: 1, letterSpacing: '-.02em' }}>{next ? fmtClock(next, me.timezone) : '--:--'}</span>
          {next && <span className="col" style={{ alignItems: 'flex-end', gap: 2, paddingBottom: 6 }}><span style={{ fontWeight: 500, color: 'var(--deep)' }}>{day}</span><span className="cap">{until}</span></span>}
        </div>
        {next && (
          <button className="row" onClick={() => arm(!armed)} style={{ marginTop: 8, background: armed ? 'var(--deep)' : 'var(--white)', color: armed ? 'var(--paper)' : 'var(--deep)', border: '1px solid var(--oliveSoft)', borderRadius: 12, padding: '9px 12px', gap: 10, textAlign: 'left' }}>
            <Icon name="moon" size={17} color={armed ? 'var(--sun)' : 'var(--green)'} />
            <span className="grow" style={{ fontSize: 14, fontWeight: 500 }}>{armed ? t('待命中 · 屏幕保持常亮', 'Standing by · screen stays on') : t('睡前开启待命', 'Stand by before bed')}</span>
            <span style={{ fontSize: 12, opacity: 0.75 }}>{armed ? t('取消', 'Cancel') : t('网页版需要', 'Needed on web')}</span>
          </button>
        )}
      </div>

      <div className="label" style={{ color: 'var(--deep)', fontSize: 14 }}>{t('本周', 'This week')}</div>
      <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', padding: 6, gap: 2, marginTop: -6 }}>
        {WEEK_ORDER.map((w) => {
          const d = days.find((x) => x.weekday === w)!;
          const on = sel === w;
          return (
            <button key={w} onClick={() => (on ? setEdit(true) : setSel(w))} className="col" style={{ alignItems: 'center', gap: 3, padding: '8px 0', borderRadius: 10, background: on ? 'var(--sun)' : 'transparent' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: d.alarm_time ? 'var(--deep)' : 'var(--muted)' }}>{wkShort(w)}</span>
              <span style={{ fontSize: 11, fontWeight: 500, color: d.alarm_time ? 'var(--deep)' : 'var(--muted)' }}>{d.alarm_time ? hm(d.alarm_time) : t('休息', 'Off')}</span>
            </button>
          );
        })}
      </div>

      <div className="col" style={{ gap: 10, padding: '0 2px' }}>
        <button className="row" style={{ textAlign: 'left' }} onClick={() => setEdit(true)}>
          <span className="grow" style={{ fontWeight: 500, fontSize: 17, color: 'var(--deep)' }}>{wkName(sel)}</span>
          <span style={{ fontSize: 22, fontWeight: 500, color: selDay.alarm_time ? 'var(--deep)' : 'var(--muted)' }}>{selDay.alarm_time ? hm(selDay.alarm_time) : t('休息', 'Day off')}</span>
          <Icon name="chevRight" size={16} color="var(--deep)" />
        </button>
        <div className="row"><span className="grow" style={{ fontSize: 15 }}>{t('摇晃挑战', 'Shake challenge')}</span><span style={{ fontWeight: 700, color: 'var(--deep)' }}>{t(`${secs} 秒`, `${secs} sec`)}</span></div>
        <input type="range" min={15} max={60} step={5} value={secs} style={{ ['--p' as string]: `${((secs - 15) / 45) * 100}%` }}
          onChange={(e) => { const v = +e.target.value; setSecs(v); clearTimeout(secT.current); secT.current = window.setTimeout(() => api.updateProfile({ challenge_seconds: v }).then(reload), 400); }} />
        <div className="row" style={{ justifyContent: 'space-between', marginTop: -4 }}><span className="cap">15s</span><span className="cap">60s</span></div>
      </div>

      <button className="row card strong" style={{ padding: '14px 16px', gap: 12, textAlign: 'left' }} onClick={() => go({ name: 'sounds' })}>
        <span className="col grow" style={{ gap: 2 }}><span style={{ fontWeight: 500, fontSize: 16, color: 'var(--deep)' }}>{t('唤醒音频', 'Wake-up audio')}</span><span className="cap" style={{ color: 'var(--ink)' }}>{soundLabel}</span></span>
        <Icon name="chevRight" size={18} color="var(--deep)" />
      </button>

      <button className="btn white" style={{ border: '1px solid var(--oliveSoft)', borderRadius: 999, fontWeight: 500 }} onClick={() => testRing()}>{t('预览闹钟', 'Preview alarm')}</button>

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
  const mv = useMemo(() => morningVoicesFor(voices, uid, next).sort((a, b) => b.created_at.localeCompare(a.created_at)), [voices, uid, next]);
  const choice = alarmChoice(voices, uid, me, next);
  const [playing, setPlaying] = useState<string | null>(null);
  const nick = (id: string) => data.members.find((m) => m.id === id);

  useEffect(() => () => audio.stopAll(), []);

  const play = async (v: Voice) => {
    if (playing === v.id) { audio.stopVoice(); setPlaying(null); return; }
    setPlaying(v.id);
    try { await playVoice(v.storage_path); } catch { toast(t('这段语音播放不了', "Can't play this clip")); }
    setPlaying((p) => (p === v.id ? null : p));
  };
  const pick = async (id: string | null) => {
    try {
      for (const v of mv) { const s = v.id === id; if (v.selected !== s) await api.updateVoice(v.id, { selected: s }); }
      await api.updateProfile({ tone_alarm_at: id ? null : next ? new Date(next).toISOString() : null });
      await Promise.all([reloadVoices(), reload()]);
    } catch (e) { toast((e as Error).message); }
  };
  const mmss = (ms: number | null) => { const s = Math.round((ms || 0) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const PlayBtn = ({ on, onClick }: { on: boolean; onClick: () => void }) => (
    <button className="icon-btn" style={{ background: 'var(--soft)', border: 0, width: 34, height: 34 }} onClick={onClick} aria-label="play"><Icon name={on ? 'pause' : 'play'} size={13} color="var(--deep)" /></button>
  );

  return (
    <div className="screen" style={{ gap: 12 }}>
      <BackHeader title={t('唤醒音频', 'Wake-up audio')} sub={next ? t(`${dayLabel(next, me.timezone).split(' · ')[0]} ${fmtClock(next, me.timezone)} 的闹钟`, `${dayLabel(next, me.timezone).split(' · ')[0]} alarm · ${fmtClock(next, me.timezone)}`) : t('还没有设闹钟', 'No alarm set yet')} onBack={back} />

      <div className="h3" style={{ fontWeight: 700 }}>{t('闹钟声音', 'Alarm sound')}</div>
      <div className="card list" style={{ marginTop: -4 }}>
        {mv.map((v) => { const p = nick(v.from_user); const on = choice?.id === v.id; return (
          <div key={v.id} className="list-row" style={{ padding: '12px 14px' }}>
            <button className="row grow" style={{ gap: 12, textAlign: 'left' }} onClick={() => pick(v.id)}>
              <Radio on={on} />{p && <Avatar ch={p.avatar_char} color={p.avatar_color} size={34} />}
              <span className="col" style={{ gap: 1 }}><span style={{ fontWeight: on ? 700 : 500, color: 'var(--deep)' }}>{p?.nickname || t('朋友', 'A friend')}</span><span className="cap">{t('明早留言', 'Morning message')} · {mmss(v.duration_ms)}</span></span>
            </button>
            <PlayBtn on={playing === v.id} onClick={() => play(v)} />
          </div>); })}
        <div className="list-row" style={{ padding: '12px 14px' }}>
          <button className="row grow" style={{ gap: 12, textAlign: 'left' }} onClick={() => pick(null)}>
            <Radio on={!choice} /><span className="center" style={{ width: 34, height: 34, borderRadius: 999, background: 'var(--soft)', flex: 'none' }}><Icon name="sun" size={18} color="var(--deep)" /></span>
            <span className="col" style={{ gap: 1 }}><span style={{ fontWeight: !choice ? 700 : 500, color: 'var(--deep)' }}>{t('晨露', 'Morning Dew')}</span><span className="cap">{t('默认铃声', 'Default tone')}</span></span>
          </button>
          <PlayBtn on={false} onClick={async () => { await audio.unlock(); audio.setVolume(me.volume); audio.previewRing(); }} />
        </div>
      </div>
      <div className="cap" style={{ lineHeight: 1.6 }}>{mv.length
        ? t('每次闹钟只播一种声音。明早留言只用这一次，响铃时会循环播放直到你摇完。', 'Each alarm plays one sound. A morning message is used for this alarm only and loops until you finish shaking.')
        : t('还没有人给你录明早留言。朋友在小组页点你旁边的「Morning message」就能录。', 'No morning messages yet. Friends can tap "Morning message" next to your name on the group page.')}</div>

      <div className="h3" style={{ fontWeight: 700, marginTop: 8 }}>{t('实时叫醒', 'Live wake-up')}</div>
      <div className="row" style={{ background: 'var(--soft)', border: '1px solid var(--olive)', borderRadius: 14, padding: '14px 16px', marginTop: -4 }}>
        <div className="grow"><div style={{ fontWeight: 700, color: 'var(--deep)', fontSize: 15 }}>{t('自动播放实时叫醒', 'Auto-play live calls')}</div><div className="cap" style={{ color: 'var(--ink)' }}>{t('关闭后需要先接听', 'Turn off to answer first.')}</div></div>
        <Switch on={me.allow_live_autoplay} onChange={(v) => api.updateProfile({ allow_live_autoplay: v }).then(reload)} />
      </div>
      <button className="btn white" style={{ border: '1px solid var(--oliveSoft)', fontWeight: 500 }} onClick={() => testRing(true)}>{t('预览实时叫醒', 'Preview live wake-up')}</button>
    </div>
  );
}
