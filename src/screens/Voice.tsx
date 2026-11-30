import { t } from '../i18n';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store';
import { Avatar, BackHeader, Icon, Seg, Wave } from '../components/ui';
import { Recorder, audio } from '../lib/audio';
import { dayLabel, fmtClock, minutesSince, nextAlarm } from '../lib/time';
import { memberState } from './Group';

const MAX_MS = 30000;

export function RecordVoice({ to, initialKind }: { to: string; initialKind?: 'morning' | 'favorite' }) {
  const { api, data, back, toast, reloadVoices } = useApp();
  const who = data.members.find((m) => m.id === to)!;
  const theirNext = nextAlarm(data.alarms.filter((a) => a.user_id === to), who.timezone);
  const [kind, setKind] = useState<'morning' | 'favorite'>(initialKind || (theirNext ? 'morning' : 'favorite'));
  const [state, setState] = useState<'idle' | 'rec' | 'done'>('idle');
  const [ms, setMs] = useState(0);
  const [level, setLevel] = useState(0);
  const [clip, setClip] = useState<{ blob: Blob; ms: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(false);
  const rec = useRef<Recorder | null>(null);
  const timer = useRef<number>();

  useEffect(() => () => { rec.current?.cancel(); clearInterval(timer.current); audio.stopAll(); }, []);

  const start = async () => {
    try {
      await audio.unlock();
      rec.current = new Recorder();
      await rec.current.start(setLevel);
      setState('rec'); setMs(0); setClip(null);
      const t0 = Date.now();
      timer.current = window.setInterval(() => { const e = Date.now() - t0; setMs(e); if (e >= MAX_MS) stop(); }, 100);
    } catch { toast(t('需要麦克风权限才能录音', 'Microphone access is needed to record')); }
  };
  const stop = async () => {
    clearInterval(timer.current);
    if (!rec.current) return;
    const r = await rec.current.stop(); rec.current = null;
    setClip(r); setMs(r.ms); setState('done'); setLevel(0);
  };
  const preview = async () => {
    if (!clip) return;
    if (playing) { audio.stopVoice(); setPlaying(false); return; }
    try { setPlaying(true); const b = await audio.decode(await clip.blob.arrayBuffer()); await audio.playBuffer(b); } catch { toast(t('这段录音播放不了，重录一下试试', 'Can\'t play this clip — try recording again')); }
    setPlaying(false);
  };
  const send = async () => {
    if (!clip) return;
    setBusy(true);
    try {
      await api.sendVoice(clip.blob, to, kind, kind === 'morning' && theirNext ? new Date(theirNext).toISOString() : null, clip.ms);
      await reloadVoices();
      toast(kind === 'morning' ? t(`已保存，${who.nickname}下次闹钟会听到`, `Saved! ${who.nickname} will hear it at the next alarm`) : t(`已保存到${who.nickname}的收藏声音`, `Saved to ${who.nickname}'s saved sounds`));
      back();
    } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };
  const sec = (x: number) => `0:${String(Math.floor(x / 1000)).padStart(2, '0')}`;
  const morningOff = kind === 'morning' && !theirNext;

  const when = theirNext ? `${dayLabel(theirNext, who.timezone).split(' · ')[0]} ${fmtClock(theirNext, who.timezone)}` : '';
  return (
    <div className="screen" style={{ paddingBottom: 28, gap: 16 }}>
      <BackHeader title={t(`给${who.nickname}录一段`, `Record for ${who.nickname}`)} onBack={back} />
      <Seg value={kind} options={[['morning', t('明早留言', 'Morning message')], ['favorite', t('收藏声音', 'Saved sounds')]]} onChange={setKind} />
      <div className="row" style={{ gap: 12, padding: '2px 2px' }}>
        <Avatar ch={who.avatar_char} color={who.avatar_color} size={40} />
        <span className="row grow" style={{ gap: 6, fontSize: 14, color: morningOff ? 'var(--muted)' : 'var(--ink)' }}>
          <Icon name={kind === 'morning' ? 'alarm' : 'heart'} size={15} color="var(--green)" />
          {kind === 'morning' ? (theirNext ? t(`${when} 播放一次`, `Plays once ${when.replace(/^(\w)/, (c) => c.toLowerCase())}`) : t('TA 接下来没有闹钟', 'No upcoming alarm')) : t('可反复使用，TA 可以设成每天的起床声', 'Reusable — they can set it as their daily sound')}
        </span>
      </div>

      <div className="col" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, minHeight: 300, opacity: morningOff ? 0.5 : 1 }}>
        <div className="serif" style={{ fontSize: 72, fontStyle: 'italic', fontWeight: 300, color: 'var(--deep)', lineHeight: 1 }}>{sec(ms)}</div>
        <div className="cap">{state === 'rec' ? t('录音中 · 再点一下停止', 'Recording · tap to stop') : t('最长 0:30', 'Up to 0:30')}</div>
        <div style={{ height: 48 }}><Wave bars={28} height={44} color={state === 'rec' ? 'var(--orange)' : 'var(--green)'} level={state === 'rec' ? level : state === 'done' ? undefined : 0.05} seed={state === 'done' ? 3 : 1 + Math.floor(ms / 150)} /></div>
        <div className="row" style={{ gap: 28, marginTop: 10, alignItems: 'flex-start' }}>
          <RoundBtn icon="redo" label={t('重录', 'Redo')} size={56} disabled={state !== 'done'} onClick={() => { setClip(null); setState('idle'); setMs(0); }} />
          {state === 'rec' ? (
            <RoundBtn icon="pause" label={t('停止', 'Stop')} size={78} bg="var(--orange)" color="var(--deep)" onClick={stop} pulse />
          ) : (
            <RoundBtn icon="mic" label={t('录音', 'Record')} size={78} bg="var(--orange)" color="var(--deep)" disabled={morningOff} onClick={start} />
          )}
          <RoundBtn icon={playing ? 'pause' : 'play'} label={t('试听', 'Preview')} size={56} disabled={state !== 'done'} onClick={preview} />
        </div>
      </div>
      <button className="btn primary" disabled={!clip || busy || morningOff} onClick={send}>{t('保存录音', 'Save Record')}</button>
    </div>
  );
}

function RoundBtn({ icon, label, size, bg = 'var(--white)', color = 'var(--ink)', onClick, disabled, pulse }: { icon: string; label: string; size: number; bg?: string; color?: string; onClick: () => void; disabled?: boolean; pulse?: boolean }) {
  return (
    <div className="col" style={{ alignItems: 'center', gap: 8, opacity: disabled ? 0.4 : 1 }}>
      <button className={`center ${pulse ? 'pulse' : ''}`} disabled={disabled} onClick={onClick} style={{ width: size, height: size, borderRadius: 999, background: bg, border: '1px solid var(--olive)' }}>
        <Icon name={icon} size={size * 0.4} color={color} />
      </button>
      <span className="cap" style={{ fontWeight: 500 }}>{label}</span>
    </div>
  );
}

export function LiveWake({ to }: { to: string }) {
  const { api, data, board, back, toast } = useApp();
  const who = data.members.find((m) => m.id === to)!;
  const bm = board?.members.find((m) => m.user_id === to);
  const st = bm ? memberState(bm) : null;
  const finished = st && (st.kind === 'done' || st.kind === 'skipped');
  const [phase, setPhase] = useState<'idle' | 'rec' | 'sending' | 'sent'>('idle');
  const [level, setLevel] = useState(0);
  const rec = useRef<Recorder | null>(null);
  const t0 = useRef(0);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 200); return () => { clearInterval(t); rec.current?.cancel(); }; }, []);

  const begin = async () => {
    if (finished || phase === 'rec' || phase === 'sending') return;
    try {
      rec.current = new Recorder(); t0.current = Date.now();
      setPhase('rec');
      await rec.current.start(setLevel);
    } catch { rec.current = null; setPhase('idle'); toast(t('需要麦克风权限', 'Microphone access needed')); }
  };
  const end = async () => {
    if (!rec.current) return;
    const r = await rec.current.stop(); rec.current = null; setLevel(0);
    if (r.ms < 600) { setPhase('idle'); toast(t('太短了，再说一句吧', 'Too short — say a bit more')); return; }
    setPhase('sending');
    try { await api.sendVoice(r.blob, to, 'live', bm?.scheduled_at || null, r.ms); setPhase('sent'); }
    catch (err) { toast((err as Error).message); setPhase('idle'); }
  };
  useEffect(() => { if (phase === 'rec' && Date.now() - t0.current > 60000) end(); });

  const el = phase === 'rec' ? Date.now() - t0.current : 0;
  const clock = `${Math.floor(el / 60000)}:${String(Math.floor(el / 1000) % 60).padStart(2, '0')}`;
  const status = finished ? t(`${who.nickname}已经起来了`, `${who.nickname} is already up`)
    : phase === 'rec' ? t('正在传声…', 'You\'re live…')
    : phase === 'sending' ? t('发送中…', 'Sending…')
    : phase === 'sent' ? (who.allow_live_autoplay ? t(`已送到，${who.nickname}那边会直接播放`, `Delivered — it plays right away for ${who.nickname}`) : t(`已送到，等${who.nickname}接听`, `Delivered — waiting for ${who.nickname} to answer`))
    : t(`点一下开始，对${who.nickname}说句话`, `Tap to start talking to ${who.nickname}`);
  const mins = bm?.scheduled_at ? minutesSince(bm.scheduled_at) : 0;

  return (
    <div className="screen night" style={{ alignItems: 'center', gap: 14, paddingBottom: 40 }}>
      <div className="row" style={{ width: '100%' }}>
        <button className="icon-btn" onClick={back} aria-label="back"><Icon name="chevLeft" size={18} color="var(--darkMuted)" /></button>
        <span className="row grow" style={{ gap: 6, fontSize: 13, color: 'var(--darkMuted)', justifyContent: 'center' }}><span style={{ width: 8, height: 8, borderRadius: 4, background: 'var(--orange)' }} />{t(`已响铃 ${Math.max(0, mins)} 分钟`, `Ringing for ${Math.max(0, mins)} min`)}</span>
        <div style={{ width: 36 }} />
      </div>
      <div style={{ position: 'relative', width: 240, height: 240, marginTop: 18 }}>
        {[[240, 0.08], [196, 0.14]].map(([d, o], i) => (
          <div key={i} className={phase === 'rec' ? 'pulse' : ''} style={{ position: 'absolute', left: (240 - d) / 2, top: (240 - d) / 2, width: d, height: d, borderRadius: '50%', background: 'var(--orange)', opacity: o, animationDelay: `${i * 0.25}s` }} />
        ))}
        <div style={{ position: 'absolute', left: 60, top: 60, borderRadius: '50%', boxShadow: '0 0 0 4px var(--ring)' }}><Avatar ch={who.avatar_char} color={who.avatar_color} size={120} /></div>
      </div>
      <div className="h1" style={{ color: 'var(--paper)', fontSize: 24 }}>{t(`和${who.nickname}连线`, `Live with ${who.nickname}`)}</div>
      <div style={{ fontSize: 14, color: 'var(--darkMuted)' }}>{status}</div>
      <div style={{ height: 46 }}><Wave bars={26} height={44} color="var(--orange)" level={phase === 'rec' ? level : 0.08} seed={1 + Math.floor(Date.now() / 160) % 50} /></div>
      {phase === 'rec' && <div className="num" style={{ fontSize: 18, color: 'var(--paper)' }}>{clock}</div>}
      <div className="spacer" />
      <button disabled={!!finished || phase === 'sending'} onClick={phase === 'rec' ? end : begin}
        style={{ position: 'relative', width: 112, height: 112, borderRadius: '50%', opacity: finished ? 0.4 : 1, background: phase === 'rec' ? 'var(--danger)' : 'var(--orange)', boxShadow: '0 0 0 5px var(--ring)' }} className="center">
        <Icon name={phase === 'rec' ? 'x' : phase === 'sent' ? 'redo' : 'mic'} size={40} color={phase === 'rec' ? 'var(--white)' : 'var(--deep)'} />
      </button>
      <div className="cap" style={{ color: 'var(--darkMuted)', fontSize: 14 }}>{phase === 'rec' ? t('点一下结束并发送', 'Tap to end') : phase === 'sent' ? t('再说一段', 'Tap to talk again') : t('点一下开始', 'Tap to start')}</div>
    </div>
  );
}
