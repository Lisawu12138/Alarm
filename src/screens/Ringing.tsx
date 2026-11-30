import { t } from '../i18n';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store';
import { Avatar, Dialog, Icon, PetSprite, ProgressArc, Wave, stageOf } from '../components/ui';
import { audio } from '../lib/audio';
import { listenShake, requestMotionPermission, vibrate } from '../lib/device';
import { fmtClock, mdLabel, wkName, zonedParts } from '../lib/time';
import { morningVoicesFor } from './Alarm';
import type { FinishResult, Voice } from '../types';

type Phase = 'tap' | 'ringing' | 'success';

export function Ringing({ at, test, previewLive, liveIn, clearLive, onClose }: { at: string; test?: boolean; previewLive?: boolean; liveIn: Voice | null; clearLive: () => void; onClose: () => void }) {
  const { api, data, uid, voices, setTab, board } = useApp();
  const me = data.profile;
  const secs = me.challenge_seconds;
  const [phase, setPhase] = useState<Phase>(audio.unlocked ? 'ringing' : 'tap');
  const [progress, setProgress] = useState(0);
  const [shaking, setShaking] = useState(false);
  const [decaying, setDecaying] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [nowPlaying, setNowPlaying] = useState<Voice | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [noMotion, setNoMotion] = useState(false);
  const [pendingLive, setPendingLive] = useState<Voice | null>(null);
  const [result, setResult] = useState<FinishResult | null>(null);
  const lastShake = useRef(0);
  const sawMotion = useRef(false);
  const progRef = useRef(0);
  const finished = useRef(false);
  const queueStop = useRef(false);
  const usedIds = useRef<string[]>([]);
  const simHold = useRef(false);
  const atMs = Date.parse(at);

  // start the alarm (after audio unlocked)
  useEffect(() => {
    if (phase !== 'ringing') return;
    audio.setVolume(me.volume);
    audio.setDuck(1);
    if (!test) api.startWake(at).catch(() => {});
    let cancelled = false;
    (async () => {
      const mv = test ? [] : morningVoicesFor(voices, uid, atMs);
      const sel = mv.find((v) => v.selected);
      let queue: Voice[] = sel ? [sel] : shuffle(mv);
      if (!queue.length && me.favorite_voice_id) { const f = voices.find((v) => v.id === me.favorite_voice_id); if (f) queue = [f]; }
      usedIds.current = mv.map((v) => v.id);
      for (const v of queue) {
        if (cancelled || queueStop.current) break;
        try {
          const buf = await audio.decode(await api.voiceAudio(v.storage_path));
          if (cancelled || queueStop.current) break;
          setNowPlaying(v);
          await audio.playBuffer(buf, 1.6);
        } catch { /* skip unplayable voice */ }
      }
      setNowPlaying(null);
      if (!cancelled && !finished.current) audio.startRing();
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // shake
  useEffect(() => {
    if (phase !== 'ringing') return;
    const off = listenShake(() => { lastShake.current = Date.now(); }, () => { sawMotion.current = true; });
    const nm = setTimeout(() => { if (!sawMotion.current) setNoMotion(true); }, 2500);
    const t = setInterval(() => {
      const n = Date.now(); setNow(n);
      if (finished.current) return;
      if (simHold.current) lastShake.current = n;
      const since = n - lastShake.current;
      const isShaking = since < 450;
      const isDecay = !isShaking && since > 1500 && progRef.current > 0;
      let p = progRef.current;
      if (isShaking) p += 0.1; else if (isDecay) p = Math.max(0, p - 0.05);
      progRef.current = p; setProgress(p);
      setShaking(isShaking); setDecaying(isDecay);
      audio.setDuck(isShaking ? 0.2 : 1);
      if (p >= secs) complete();
    }, 100);
    return () => { off(); clearInterval(t); clearTimeout(nm); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // incoming live wake
  useEffect(() => {
    if (!liveIn || phase === 'success') return;
    clearLive();
    if (me.allow_live_autoplay && phase === 'ringing') playLive(liveIn); else setPendingLive(liveIn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveIn]);

  // preview: a friend 'calls' a moment after the ring starts
  useEffect(() => {
    if (!previewLive || phase !== 'ringing') return;
    const friend = data.members.find((m) => m.id !== uid) || data.profile;
    const tm = setTimeout(() => {
      const fake: Voice = { id: 'preview-live', group_id: '', from_user: friend.id, to_user: uid, kind: 'live', storage_path: 'preview', duration_ms: 5000, for_alarm_at: null, selected: false, used_at: null, created_at: new Date().toISOString() };
      if (me.allow_live_autoplay) playLive(fake); else setPendingLive(fake);
    }, 1800);
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => () => audio.stopAll(), []);

  async function playLive(v: Voice) {
    setPendingLive(null);
    if (v.storage_path === 'preview') { audio.setDuck(0.15); setNowPlaying(v); await new Promise((r) => setTimeout(r, 5000)); setNowPlaying(null); audio.setDuck(1); return; }
    try {
      const buf = await audio.decode(await api.voiceAudio(v.storage_path));
      audio.setDuck(0.15); setNowPlaying(v);
      await audio.playBuffer(buf, 1.8);
    } catch { /* */ }
    setNowPlaying(null);
  }

  async function markUsed() {
    for (const id of usedIds.current) api.updateVoice(id, { used_at: new Date().toISOString() }).catch(() => {});
  }

  async function complete() {
    if (finished.current) return;
    finished.current = true; queueStop.current = true;
    audio.stopAll(); vibrate([80, 60, 80]);
    setPhase('success');
    if (test) { setResult({ group_day: '', done: 0, total: 0, reward_granted: false, reward_today: false, food_stock: data.group?.food_stock ?? 0 }); return; }
    try { setResult(await api.finishWake(at, 'done', secs)); } catch { /* */ }
    markUsed();
  }

  async function skip() {
    finished.current = true; queueStop.current = true;
    audio.stopAll();
    if (!test) { try { await api.finishWake(at, 'skipped'); } catch { /* */ } markUsed(); }
    onClose();
  }

  const z = zonedParts(atMs, me.timezone);
  const remain = Math.max(0, Math.ceil(secs - progress));
  const pet = data.pet;
  const person = (id?: string) => (id ? data.members.find((m) => m.id === id) : undefined);
  const mmss = (ms: number | null) => { const s = Math.round((ms || 0) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const participants = (board?.members || []).filter((m) => m.scheduled_at);

  if (phase === 'tap') {
    return (
      <div className="full night center" style={{ flexDirection: 'column', gap: 20, padding: 30 }} onClick={async () => { await audio.unlock(); await requestMotionPermission(); setPhase('ringing'); }}>
        <div className="big-time" style={{ fontSize: 92 }}>{fmtClock(atMs, me.timezone)}</div>
        <div style={{ fontWeight: 500, fontSize: 18 }}>{t('闹钟时间到了', "It's time to get up")}</div>
        <div className="btn" style={{ background: 'var(--sun)', color: 'var(--deep)', maxWidth: 280, borderRadius: 14, border: '1px solid var(--olive)', fontWeight: 500 }}>{t('点一下开始起床挑战', 'Tap to start the wake-up challenge')}</div>
      </div>
    );
  }

  if (phase === 'success') {
    const r = result;
    const all = !!r && r.total > 0 && r.done >= r.total;
    return (
      <div className="full" style={{ background: 'var(--paper)', padding: 'calc(20px + var(--safe-t)) 24px calc(24px + var(--safe-b))', alignItems: 'center', gap: 12, overflowY: 'auto' }}>
        <div style={{ position: 'relative', width: 250, height: 250, marginTop: 6, flex: 'none' }}>
          <svg width="250" height="250" viewBox="0 0 250 250" style={{ position: 'absolute', inset: 0 }}>
            {Array.from({ length: 12 }).map((_, i) => { const a = (i * Math.PI) / 6; return <line key={i} x1={125 + 104 * Math.cos(a)} y1={125 + 104 * Math.sin(a)} x2={125 + 120 * Math.cos(a)} y2={125 + 120 * Math.sin(a)} stroke="var(--olive)" strokeWidth="3" strokeLinecap="round" />; })}
            <circle cx="125" cy="125" r="94" fill="var(--sun)" stroke="var(--olive)" strokeWidth="1.5" />
          </svg>
          {pet && <div className="bob" style={{ position: 'absolute', left: 0, right: 0, bottom: 62, display: 'flex', justifyContent: 'center' }}><PetSprite species={pet.species} stage={stageOf(pet.fed_days)} height={104} width={170} /></div>}
        </div>
        <div className="serif" style={{ fontSize: 54, fontStyle: 'italic', fontWeight: 300, color: 'var(--deep)', lineHeight: 1 }}>{fmtClock(Date.now(), me.timezone)}</div>
        <div style={{ fontWeight: 500, fontSize: 16, color: 'var(--deep)' }}>{test ? t('预览结束 · 不计入小组', "Preview finished · doesn't count") : t(`起床成功 · 摇了 ${secs} 秒`, `You're up · Shook for ${secs} sec`)}</div>
        {!test && r && r.total > 0 && (
          <div className="row" style={{ gap: 10 }}>
            <div className="row" style={{ gap: 0 }}>{participants.map((m, i) => <div key={m.user_id} style={{ marginLeft: i ? -6 : 0 }}><Avatar ch={m.avatar_char} color={m.avatar_color} size={28} /></div>)}</div>
            <span style={{ fontSize: 14, fontWeight: 500 }}>{all ? t(`${r.total} 人都起来了`, `All ${r.total} members are up`) : t(`${r.done}/${r.total} 人起床 · 等其他人`, `${r.done}/${r.total} up · waiting for the others`)}</span>
            {all && <Icon name="check" size={16} color="var(--green)" />}
          </div>
        )}
        {!test && r?.reward_granted && (
          <div className="row" style={{ width: '100%', background: 'var(--mint)', border: '1px solid var(--olive)', borderRadius: 14, padding: '14px 16px', gap: 12 }}>
            <span className="center" style={{ background: 'var(--sun)', border: '1px solid var(--olive)', borderRadius: 999, width: 40, height: 40, flex: 'none' }}><Icon name="bowl" size={20} color="var(--deep)" /></span>
            <span className="grow"><div style={{ color: 'var(--deep)', fontWeight: 700, fontSize: 16 }}>{t('+1 份食物', '+1 serving of food')}</div><div className="cap" style={{ color: 'var(--ink)' }}>{t(`已放进小组库存 · 共 ${r.food_stock} 份`, `Added to the group stash · ${r.food_stock} total`)}</div></span>
          </div>
        )}
        <div className="spacer" />
        {pet && !test && (r?.food_stock ?? 0) > 0 && <button className="btn primary" style={{ width: '100%' }} onClick={() => { setTab('pet'); onClose(); }}>{t(`去喂${pet.name}`, `Feed ${pet.name}`)}</button>}
        <button className="btn white" style={{ width: '100%', border: '1px solid var(--olive)' }} onClick={() => { setTab('group'); onClose(); }}>{t('回到小组', 'Back to group')}</button>
      </div>
    );
  }

  const RS = 220;
  const live = pendingLive || (nowPlaying?.kind === 'live' ? nowPlaying : null);
  const lp = person(live?.from_user);
  const rec = nowPlaying && nowPlaying.kind !== 'live' ? nowPlaying : null;
  const rp = person(rec?.from_user);
  return (
    <div className="full night" style={{ padding: 'calc(16px + var(--safe-t)) 22px 0', alignItems: 'center', gap: 14, overflow: 'hidden' }}>
      <div className="row" style={{ width: '100%' }}>
        <span className="row grow" style={{ gap: 6, fontSize: 13, color: 'var(--darkMuted)', fontWeight: 500 }}><Icon name="alarm" size={16} color="var(--darkMuted)" />
          {test ? t('预览', 'Preview') : t(`${wkName(z.wd)} ${mdLabel(z.m, z.d)}`, `${wkName(z.wd)}, ${mdLabel(z.m, z.d)}`)}</span>
        <button className="icon-btn" aria-label="stop" onClick={() => (test ? skip() : setConfirmStop(true))}><Icon name="x" size={16} color="var(--darkMuted)" /></button>
      </div>
      <div className="big-time" style={{ fontSize: 88 }}>{fmtClock(atMs, me.timezone)}</div>

      {live ? (
        // LIVE: a friend is talking right now — warm, loud, interactive
        <div className="col" style={{ width: '100%', background: 'var(--orange)', border: '1px solid var(--olive)', borderRadius: 18, padding: '12px 14px', gap: 8, color: 'var(--deep)' }}>
          <div className="row" style={{ gap: 12 }}>
            {lp && <Avatar ch={lp.avatar_char} color={lp.avatar_color} size={42} ring={2} ringColor="deep" />}
            <span className="grow col" style={{ gap: 2 }}>
              <span className="row" style={{ gap: 6 }}><span className="chip" style={{ background: 'var(--danger)', color: 'var(--white)', fontWeight: 700, letterSpacing: '.06em' }}>● LIVE</span>
                <span className="cap" style={{ color: 'var(--deep)' }}>{pendingLive ? t('正在呼叫', 'Calling now') : t('正在说话', 'Speaking now')}</span></span>
              <span style={{ fontWeight: 700, fontSize: 15 }}>{t(`${lp?.nickname || '朋友'}在叫你起床`, `${lp?.nickname || 'A friend'} is waking you up`)}</span>
            </span>
            {pendingLive && <button className="pill" style={{ background: 'var(--deep)', color: 'var(--paper)', fontWeight: 700, padding: '10px 14px' }} onClick={() => playLive(pendingLive)}><Icon name="phone" size={15} />{t('接听', 'Answer')}</button>}
          </div>
          <Wave bars={28} height={26} color="var(--deep)" seed={Math.floor(now / 150) % 40} level={pendingLive ? 0.35 : 1} />
        </div>
      ) : (
        // RECORDED: a message left last night — calm, tape-like
        <div className="row" style={{ width: '100%', background: 'var(--darkCard)', border: '1px solid var(--darkLine)', borderRadius: 18, padding: '12px 14px 12px 12px', gap: 12 }}>
          {rp ? <Avatar ch={rp.avatar_char} color={rp.avatar_color} size={40} /> : <span className="center" style={{ width: 40, height: 40, borderRadius: 999, background: 'var(--darkLine)', flex: 'none' }}><Icon name="sun" size={20} color="var(--sun)" /></span>}
          <div className="grow col" style={{ gap: 5 }}>
            <span className="row" style={{ gap: 8 }}>
              <span style={{ fontWeight: 500, fontSize: 14 }} className="grow">{rec ? (rec.kind === 'favorite' ? t(`${rp?.nickname || '朋友'}的收藏声音`, `Saved sound from ${rp?.nickname || 'a friend'}`) : t(`${rp?.nickname || '朋友'}的语音留言`, `Voice message from ${rp?.nickname || 'a friend'}`)) : t('晨露', 'Morning Dew')}</span>
              {rec && <span className="num" style={{ fontSize: 13, color: 'var(--darkMuted)' }}>{mmss(rec.duration_ms)}</span>}
            </span>
            <span className="row" style={{ gap: 8 }}>
              <span className="chip" style={{ border: '1px solid var(--darkLine)', color: 'var(--darkMuted)' }}><Icon name={rec ? 'mic' : 'volume'} size={11} color="var(--darkMuted)" />{rec ? t('录音', 'Recorded') : t('铃声', 'Tone')}</span>
              <span className="grow"><Wave bars={18} height={18} color="var(--sun)" seed={Math.floor(now / 220) % 40} level={shaking ? 0.2 : 0.8} /></span>
            </span>
          </div>
        </div>
      )}

      <div style={{ position: 'relative', width: RS, height: RS, flex: 'none', marginTop: 6 }} className={shaking ? 'shaking' : ''}>
        <ProgressArc size={RS} pct={progress / secs} color="var(--sun)" track="var(--darkLine)" />
        <div className="center" style={{ position: 'absolute', inset: 0, flexDirection: 'column' }}>
          <span className="serif" style={{ fontSize: 72, lineHeight: 1 }}>{remain}</span><span className="cap" style={{ color: 'var(--darkMuted)' }}>{t('秒', 'sec')}</span>
        </div>
      </div>
      <div className="row" style={{ gap: 8, color: 'var(--sun)', fontWeight: 500, fontSize: 17 }}><Icon name="vibrate" size={20} color="var(--sun)" />{t('摇动手机', 'Shake your phone')}</div>
      <div className="cap" style={{ color: 'var(--darkMuted)' }}>{shaking ? t('有效摇动 · 铃声已调低', 'Good shaking · ring turned down') : decaying ? t('停摇了，进度在回退', 'You stopped — progress is slipping') : t('摇满就关掉闹钟', 'Fill the ring to turn the alarm off')}</div>
      {noMotion && (
        <button className="pill" style={{ background: 'var(--darkLine)', color: 'var(--paper)', padding: '10px 16px', touchAction: 'none', userSelect: 'none' }}
          onPointerDown={() => { simHold.current = true; }} onPointerUp={() => { simHold.current = false; }} onPointerLeave={() => { simHold.current = false; }}>
          {t('这台设备没有运动传感器 · 按住模拟摇动', 'No motion sensor · hold to simulate shaking')}</button>
      )}
      {test && <button className="pill" style={{ background: 'var(--white)', color: 'var(--deep)', padding: '10px 20px', fontSize: 15 }} onClick={skip}>{t('结束预览', 'Finish preview')}</button>}
      <div className="spacer" />
      <div style={{ position: 'relative', width: '100%', height: 110, flex: 'none' }}>
        <div style={{ position: 'absolute', left: -90, right: -90, top: 46, height: 200, borderRadius: '50%', background: 'var(--darkCard)' }} />
        {pet && <div style={{ position: 'absolute', left: 0, right: 0, top: 0, display: 'flex', justifyContent: 'center' }}><PetSprite species={pet.species} stage={stageOf(pet.fed_days)} height={72} width={110} /></div>}
      </div>

      {confirmStop && (
        <Dialog onClose={() => setConfirmStop(false)}>
          <div className="h2" style={{ fontSize: 20 }}>{t('跳过这次起床？', 'Skip this wake-up?')}</div>
          <div className="sub" style={{ lineHeight: 1.6, color: 'var(--ink)' }}>{t('你会错过今天的打卡和食物奖励。', "You'll miss today's check-in and food reward.")}</div>
          <button className="btn primary" style={{ marginTop: 6 }} onClick={() => setConfirmStop(false)}>{t('继续摇', 'Keep shaking')}</button>
          <button className="btn ghost" onClick={skip}>{t('跳过闹钟', 'Skip alarm')}</button>
        </Dialog>
      )}
    </div>
  );
}

function shuffle<T>(a: T[]) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
