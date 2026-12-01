import { t } from '../i18n';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../store';
import { Avatar, Dialog, Icon, PetSprite, Wave, stageOf } from '../components/ui';
import { Shaker } from '../components/Shaker';
import { audio } from '../lib/audio';
import { listenShake, requestMotionPermission, vibrate } from '../lib/device';
import { fmtClock, mdLabel, nextAlarm, wkName, zonedParts } from '../lib/time';
import { alarmChoice, morningVoicesFor } from './Alarm';
import type { FinishResult, Voice } from '../types';

type Phase = 'tap' | 'ringing' | 'success';

export function Ringing({ at, test, previewLive, liveIn, clearLive, onClose }: { at: string; test?: boolean; previewLive?: boolean; liveIn: Voice | null; clearLive: () => void; onClose: () => void }) {
  const { api, data, uid, voices, setTab, board, go } = useApp();
  const me = data.profile;
  const secs = me.challenge_seconds;
  const [phase, setPhase] = useState<Phase>(audio.unlocked ? 'ringing' : 'tap');
  const [progress, setProgress] = useState(0);
  const [shaking, setShaking] = useState(false);
  const [showReward, setShowReward] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [nowPlaying, setNowPlaying] = useState<Voice | null>(null);
  const [liveNow, setLiveNow] = useState<Voice | null>(null);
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
  const liveActive = useRef(false);
  const atMs = Date.parse(at);

  // start the alarm (after audio unlocked)
  useEffect(() => {
    if (phase !== 'ringing') return;
    audio.setVolume(me.volume);
    audio.setDuck(1);
    if (!test) api.startWake(at).catch(() => {});
    let cancelled = false;
    (async () => {
      // preview plays what the next real alarm would play (without using the message up)
      const forAt = test ? nextAlarm(data.alarms.filter((a) => a.user_id === uid), me.timezone) : atMs;
      const pick = alarmChoice(voices, uid, me, forAt);
      const queue: Voice[] = pick ? [pick] : [];
      usedIds.current = morningVoicesFor(voices, uid, forAt).map((v) => v.id);
      // download + decode once
      const clips: { v: Voice; buf: AudioBuffer }[] = [];
      for (const v of queue) {
        try { clips.push({ v, buf: await audio.decode(await api.voiceAudio(v.storage_path)) }); } catch { /* skip unplayable voice */ }
        if (cancelled || queueStop.current) return;
      }
      // no playable voice → default tone
      if (!clips.length) { if (!finished.current) audio.startRing(); return; }
      // loop the voices until the challenge is done; reshuffle each round when it's "random"
      const stopped = () => cancelled || queueStop.current || finished.current;
      while (!stopped()) {
        const round = clips;
        for (const c of round) {
          while (liveActive.current && !stopped()) await sleep(200); // let a live wake-up finish first
          if (stopped()) break;
          setNowPlaying(c.v);
          await audio.playBuffer(c.buf, 1.6, true);
          if (!stopped()) await sleep(900);
        }
      }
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
      // shaking mixes; stopping just pauses the mix
      let p = progRef.current;
      if (isShaking) p += 0.1;
      progRef.current = p; setProgress(p);
      setShaking(isShaking);
      audio.setDuck(liveActive.current ? 0.15 : isShaking ? 0.2 : 1);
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
    liveActive.current = true;
    try {
      if (v.storage_path === 'preview') { audio.stopVoice(); audio.setDuck(0.15); setLiveNow(v); await sleep(5000); }
      else {
        const buf = await audio.decode(await api.voiceAudio(v.storage_path));
        audio.setDuck(0.15); setLiveNow(v);
        await audio.playBuffer(buf, 1.8);
      }
    } catch { /* */ }
    setLiveNow(null); audio.setDuck(1);
    liveActive.current = false;
  }

  async function markUsed() {
    for (const id of usedIds.current) api.updateVoice(id, { used_at: new Date().toISOString() }).catch(() => {});
  }

  async function complete() {
    if (finished.current) return;
    finished.current = true; queueStop.current = true;
    audio.stopAll(); vibrate([80, 60, 80]);
    setPhase('success');
    if (test) { setResult({ group_day: '', done: 0, total: 0, reward_granted: false, reward_today: false, personal_reward: false, wake_days: 0, food_stock: data.group?.food_stock ?? 0 }); return; }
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
  const pct = Math.min(1, progress / secs);
  const pet = data.pet;
  const person = (id?: string) => (id ? data.members.find((m) => m.id === id) : undefined);
  const mmss = (ms: number | null) => { const s = Math.round((ms || 0) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const participants = (board?.members || []).filter((m) => m.scheduled_at);
  const timeStyle: React.CSSProperties = { fontWeight: 300, letterSpacing: '-.02em', lineHeight: 1 };

  if (phase === 'tap') {
    return (
      <div className="full night center" style={{ flexDirection: 'column', gap: 20, padding: 30 }} onClick={async () => { await audio.unlock(); await requestMotionPermission(); setPhase('ringing'); }}>
        <div style={{ ...timeStyle, fontSize: 88 }}>{fmtClock(atMs, me.timezone)}</div>
        <Shaker skin={me.skin} height={110} />
        <div style={{ fontWeight: 500, fontSize: 18 }}>{t('闹钟时间到了', "It's time to get up")}</div>
        <div className="btn" style={{ background: 'var(--sun)', color: 'var(--deep)', maxWidth: 280, borderRadius: 999, fontWeight: 500 }}>{t('点一下开始摇摇杯挑战', 'Tap to start the shake challenge')}</div>
      </div>
    );
  }

  if (phase === 'success') {
    const r = result;
    const all = !!r && r.total > 0 && r.done >= r.total;
    const n = (r?.reward_granted ? 1 : 0) + (r?.personal_reward ? 1 : 0);
    const prog = r?.personal_reward ? 3 : (r?.wake_days ?? 0) % 3;
    const toShakes = () => { onClose(); go({ name: 'shakes' }); };

    if (showReward) return (
      <div className="full" style={{ background: 'var(--paper)', padding: 'calc(16px + var(--safe-t)) 24px calc(24px + var(--safe-b))', alignItems: 'center', gap: 10 }}>
        <div style={{ alignSelf: 'flex-start' }}><button className="icon-btn" aria-label="back" onClick={() => setShowReward(false)}><Icon name="chevLeft" size={18} /></button></div>
        <div className="center" style={{ width: 230, height: 230, borderRadius: '50%', background: 'var(--sun)', marginTop: 20, flex: 'none' }}><Shaker skin={me.skin} height={150} /></div>
        <div style={{ fontSize: 34, fontWeight: 500, color: 'var(--deep)', marginTop: 18 }}>{t('+1 杯蛋白奶昔', '+1 protein shake')}</div>
        <div style={{ fontSize: 17, color: 'var(--deep)' }}>{t('完成了 3 天起床验证', '3 wake-up days completed')}</div>
        <div className="sub" style={{ color: 'var(--ink)' }}>{t('你的 3 天奖励已放进小组库存。', 'Your 3-day reward went to the group stash.')}</div>
        <div className="spacer" />
        <button className="btn primary" style={{ width: '100%' }} onClick={toShakes}>{t('查看蛋白奶昔', 'View Protein Shakes')}</button>
      </div>
    );

    return (
      <div className="full" style={{ background: 'var(--paper)', padding: 'calc(16px + var(--safe-t)) 22px calc(22px + var(--safe-b))', alignItems: 'center', gap: 10, overflowY: 'auto' }}>
        <div style={{ position: 'relative', width: 270, height: 290, flex: 'none', marginTop: 10 }}>
          <div style={{ position: 'absolute', left: 0, top: 0, width: 270, height: 270, borderRadius: '50%', background: 'var(--sun)' }} />
          {pet && <div className="bob" style={{ position: 'absolute', left: 0, right: 0, top: 90, display: 'flex', justifyContent: 'center' }}><PetSprite species={pet.species} stage={stageOf(pet.fed_days)} height={100} width={160} /></div>}
          <div style={{ ...timeStyle, position: 'absolute', left: 0, right: 0, bottom: 0, textAlign: 'center', fontSize: 58, color: 'var(--deep)' }}>{fmtClock(Date.now(), me.timezone)}</div>
        </div>
        <div style={{ fontSize: 15, color: 'var(--deep)' }}>{test ? t('预览结束 · 不计入小组', "Preview finished · doesn't count") : t(`起床成功 · 摇了 ${secs} 秒`, `You're up · Shook for ${secs} sec`)}</div>
        {!test && r && r.total > 0 && (
          <div className="row" style={{ gap: 10, width: '100%', padding: '4px 6px' }}>
            <div className="row" style={{ gap: 0 }}>{participants.map((m, i) => <div key={m.user_id} style={{ marginLeft: i ? -6 : 0 }}><Avatar ch={m.avatar_char} color={m.avatar_color} size={28} /></div>)}</div>
            <span className="grow" style={{ fontSize: 14, fontWeight: 500, color: 'var(--deep)' }}>{all ? t(`${r.total} 人都起来了`, `All ${r.total} members are up`) : t(`${r.done}/${r.total} 人起床 · 等其他人`, `${r.done}/${r.total} up · waiting for the others`)}</span>
            {all && <Icon name="check" size={16} color="var(--deep)" />}
          </div>
        )}
        {!test && r && n > 0 && (
          <div className="row" style={{ width: '100%', background: 'var(--soft)', borderRadius: 14, padding: '12px 14px', gap: 12 }}>
            <span className="center" style={{ background: 'var(--sun)', borderRadius: 999, width: 40, height: 40, flex: 'none' }}><Shaker skin={me.skin} height={26} /></span>
            <span className="grow"><div style={{ color: 'var(--deep)', fontWeight: 700, fontSize: 16 }}>{n === 2 ? t('+2 杯蛋白奶昔', '+2 protein shakes') : t('+1 杯蛋白奶昔', '+1 protein shake')}</div>
              <div className="cap" style={{ color: 'var(--ink)' }}>{n === 2 ? t('全组达标 + 你的 3 天奖励', 'Group goal + your 3-day reward') : r.reward_granted ? t(`全员起床 · 库存 ${r.food_stock}`, `Everyone woke up · ${r.food_stock} in stash`) : t(`你的 3 天奖励 · 库存 ${r.food_stock}`, `Your 3-day reward · ${r.food_stock} in stash`)}</div></span>
          </div>
        )}
        {!test && r && (
          <button className="card" style={{ width: '100%', padding: '10px 12px', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10 }} onClick={() => (prog === 3 ? setShowReward(true) : toShakes())}>
            <span className="col grow" style={{ gap: 6 }}>
              <span className="row"><span className="grow" style={{ fontSize: 13, fontWeight: 500, color: 'var(--deep)' }}>{prog === 3 ? t('3 天奖励', '3-day reward') : t('奶昔进度', 'Protein shake progress')}</span><span className="cap" style={{ color: 'var(--ink)' }}>{t(`${prog}/3 天`, `${prog}/3 days`)}</span></span>
              <span className="row" style={{ gap: 4 }}>{[0, 1, 2].map((i) => <span key={i} style={{ flex: 1, height: 4, borderRadius: 2, background: i < prog ? 'var(--sun)' : 'var(--line)' }} />)}</span>
              <span className="cap" style={{ fontSize: 11 }}>{prog === 3 ? t('查看奶昔奖励', 'View protein shake reward') : t(`再起床 ${3 - prog} 天就能赚一杯`, `${3 - prog === 1 ? 'One more wake-up day' : `${3 - prog} more wake-up days`} to earn a shake.`)}</span>
            </span>
            <Icon name="chevRight" size={18} color="var(--deep)" />
          </button>
        )}
        <div className="spacer" />
        {pet && !test && (r?.food_stock ?? 0) > 0 && <button className="btn primary" style={{ width: '100%' }} onClick={() => { setTab('pet'); onClose(); }}>{t(`去喂${pet.name}`, `Feed ${pet.name}`)}</button>}
        <button className="btn white" style={{ width: '100%', border: '1px solid var(--oliveSoft)' }} onClick={() => { setTab('group'); onClose(); }}>{t('回到小组', 'Back to group')}</button>
      </div>
    );
  }

  const live = pendingLive || liveNow;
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
      <div style={{ ...timeStyle, fontSize: 84 }}>{fmtClock(atMs, me.timezone)}</div>

      {live ? (
        // LIVE: a friend is talking right now — warm, loud, interactive
        <div className="col" style={{ width: '100%', background: 'var(--orange)', border: '1px solid var(--olive)', borderRadius: 16, padding: '12px 14px', gap: 8, color: 'var(--deep)' }}>
          <div className="row" style={{ gap: 12 }}>
            {lp && <Avatar ch={lp.avatar_char} color={lp.avatar_color} size={40} ring={2} ringColor="deep" />}
            <span className="grow col" style={{ gap: 2 }}>
              <span className="row" style={{ gap: 6 }}><span className="chip" style={{ background: 'var(--danger)', color: 'var(--white)', fontWeight: 700, letterSpacing: '.06em' }}>● LIVE</span>
                <span className="cap" style={{ color: 'var(--deep)' }}>{pendingLive ? t('正在呼叫', 'Calling now') : t('正在说话', 'Speaking now')}</span></span>
              <span style={{ fontWeight: 700, fontSize: 15 }}>{t(`${lp?.nickname || '朋友'}在叫你起床`, `${lp?.nickname || 'A friend'} is waking you up`)}</span>
            </span>
            {pendingLive && <button className="pill" style={{ background: 'var(--deep)', color: 'var(--paper)', fontWeight: 700, padding: '10px 14px' }} onClick={() => playLive(pendingLive)}><Icon name="phone" size={15} />{t('接听', 'Answer')}</button>}
          </div>
          <Wave bars={28} height={24} color="var(--deep)" seed={Math.floor(now / 150) % 40} level={pendingLive ? 0.35 : 1} />
        </div>
      ) : (
        // RECORDED message (or the default tone) — calm, tape-like
        <div className="row" style={{ width: '100%', background: 'var(--darkCard)', borderRadius: 14, padding: '12px 14px 12px 12px', gap: 12 }}>
          <span className="center" style={{ width: 38, height: 38, borderRadius: 999, background: rec ? 'var(--peach)' : 'var(--darkLine)', flex: 'none' }}><Icon name={rec ? 'volume' : 'sun'} size={18} color={rec ? 'var(--deep)' : 'var(--sun)'} /></span>
          <div className="grow col" style={{ gap: 5 }}>
            <span style={{ fontWeight: 500, fontSize: 14 }}>{rec ? t(`明早留言 · ${rp?.nickname || '朋友'}`, `Morning message · ${rp?.nickname || 'a friend'}`) : t('默认铃声 · 晨露', 'Default tone · Morning Dew')}</span>
            <Wave bars={22} height={18} color="var(--sun)" seed={Math.floor(now / 220) % 40} level={shaking ? 0.25 : 0.85} />
          </div>
          {rec && <span className="num" style={{ fontSize: 13, color: 'var(--darkMuted)' }}>{mmss(rec.duration_ms)}</span>}
        </div>
      )}

      <div className="col" style={{ width: '100%', gap: 8, marginTop: 6 }}>
        <div className="row"><span className="grow" style={{ fontSize: 13, fontWeight: 700, letterSpacing: '.14em', color: 'var(--sun)' }}>MIX</span><span style={{ fontSize: 15, fontWeight: 500 }}>{Math.floor(pct * 100)}%</span></div>
        <div style={{ height: 10, borderRadius: 5, background: 'var(--darkLine)', overflow: 'hidden' }}><div style={{ width: `${pct * 100}%`, height: '100%', borderRadius: 5, background: 'var(--sun)', transition: 'width .1s linear' }} /></div>
      </div>

      <div className="center" style={{ width: 176, height: 176, borderRadius: '50%', background: 'var(--darkCard)', flex: 'none', marginTop: 8 }}>
        <Shaker skin={me.skin} height={128} className={shaking ? 'sway' : ''} />
      </div>
      <div className="row" style={{ gap: 8, color: 'var(--sun)', fontWeight: 500, fontSize: 18 }}><Icon name="vibrate" size={20} color="var(--sun)" />{t('摇动手机', 'Shake your phone')}</div>
      <div className="cap" style={{ color: 'var(--darkMuted)', marginTop: -6 }}>{shaking ? t('继续摇 · 闹钟音量已调低', 'Keep shaking · Alarm volume lowered') : progress > 0 ? t('已暂停 · 继续摇就接着混合', 'Paused · shake to keep mixing') : t('摇到 100% 就关掉闹钟', 'Mix to 100% to turn the alarm off')}</div>
      {noMotion && (
        <button className="pill" style={{ background: 'var(--darkLine)', color: 'var(--paper)', padding: '10px 16px', touchAction: 'none', userSelect: 'none' }}
          onPointerDown={() => { simHold.current = true; }} onPointerUp={() => { simHold.current = false; }} onPointerLeave={() => { simHold.current = false; }}>
          {t('这台设备没有运动传感器 · 按住模拟摇动', 'No motion sensor · hold to simulate shaking')}</button>
      )}
      {test && <button className="pill" style={{ background: 'var(--white)', color: 'var(--deep)', padding: '10px 20px', fontSize: 15 }} onClick={skip}>{t('结束预览', 'Finish preview')}</button>}
      <div className="spacer" />
      <div style={{ position: 'relative', width: '100%', height: 100, flex: 'none' }}>
        <div style={{ position: 'absolute', left: -90, right: -90, top: 46, height: 200, borderRadius: '50%', background: 'var(--darkCard)' }} />
        {pet && <div style={{ position: 'absolute', left: 0, right: 0, top: 0, display: 'flex', justifyContent: 'center' }}><PetSprite species={pet.species} stage={stageOf(pet.fed_days)} height={66} width={100} /></div>}
      </div>

      {confirmStop && (
        <Dialog onClose={() => setConfirmStop(false)}>
          <div className="h2" style={{ fontSize: 20 }}>{t('跳过这次起床？', 'Skip this wake-up?')}</div>
          <div className="sub" style={{ lineHeight: 1.6, color: 'var(--ink)' }}>{t('跳过的话，今天的起床验证不计入。', "Skipping means today's wake-up will not count.")}</div>
          <button className="btn primary" style={{ marginTop: 6 }} onClick={() => setConfirmStop(false)}>{t('继续摇', 'Keep shaking')}</button>
          <button className="btn ghost" onClick={skip}>{t('跳过闹钟', 'Skip alarm')}</button>
        </Dialog>
      )}
    </div>
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function shuffle<T>(a: T[]) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
