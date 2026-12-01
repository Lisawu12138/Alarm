import { t } from '../i18n';
import { useEffect, useState } from 'react';
import { useApp } from '../store';
import { Avatar, Dialog, Icon, PetSprite, Sheet, stageOf } from '../components/ui';
import { Shaker } from '../components/Shaker';
import { TzSelect } from './Onboard';
import { fmtClock, localTz, minutesSince, tzLabel } from '../lib/time';
import type { BoardMember } from '../types';

export type MState = { kind: 'done' | 'skipped' | 'ringing' | 'late' | 'upcoming' | 'rest'; text: string; mins: number };

export function memberState(m: BoardMember, now = Date.now(), meId = ''): MState {
  if (!m.scheduled_at) return { kind: 'rest', text: t('今天休息', 'Day off'), mins: 0 };
  const mins = minutesSince(m.scheduled_at, now);
  const own = fmtClock(m.scheduled_at, m.timezone);
  const away = m.timezone !== localTz() ? ` (${tzLabel(m.timezone).split(' · ')[0]})` : '';
  if (m.status === 'done') return { kind: 'done', text: t(`${fmtClock(m.completed_at!, m.timezone)} 起床${m.shake_seconds ? ` · 摇了 ${m.shake_seconds} 秒` : ''}`, `Up at ${fmtClock(m.completed_at!, m.timezone)}${m.shake_seconds && m.user_id === meId ? ` · Shook for ${m.shake_seconds} sec` : ''}`), mins };
  if (m.status === 'skipped') return { kind: 'skipped', text: t(`${own} 的闹钟跳过了`, `Skipped the ${own} alarm`), mins };
  if (m.status === 'ringing') return { kind: 'ringing', text: t(`响铃中 · ${Math.max(0, mins)} 分钟`, `Ringing · ${Math.max(0, mins)}m`), mins };
  if (mins >= 0) return { kind: 'late', text: t(`${own}${away} 的闹钟 · 还没动静`, `${own}${away} alarm · no sign yet · ${mins}m`), mins };
  return { kind: 'upcoming', text: t(`${own}${away} 响铃`, `Alarm at ${own}${away}`), mins };
}

export function GroupHome() {
  const { data, board, uid, go } = useApp();
  const [info, setInfo] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick((x) => x + 1), 30000); return () => clearInterval(i); }, []);
  const g = data.group!;
  const pet = data.pet;
  const me = data.profile;
  const members = board?.members || [];
  const states = members.map((m) => ({ m, s: memberState(m, Date.now(), uid) }));
  const parts = states.filter((x) => x.s.kind !== 'rest');
  const done = parts.filter((x) => x.s.kind === 'done').length;
  const waiting = parts.filter((x) => x.s.kind !== 'done' && x.s.kind !== 'skipped').map((x) => x.m.nickname);
  const petName = pet?.name || t('伙伴', 'your companion');

  const caption = parts.length === 0 ? t('今天没有人设闹钟', 'No alarms today.')
    : board?.reward_today ? t(`全组达标，库存 +1 杯蛋白奶昔`, `Everyone's up · +1 protein shake for ${petName}.`)
    : parts.some((x) => x.s.kind === 'skipped') ? t('今天有人跳过了，没有全员奖励', 'Someone skipped — no group reward today.')
    : waiting.length ? t(`等${waiting.slice(0, 2).join('、')}起床，${petName}就有饭吃`, `When ${waiting.slice(0, 2).join(' & ')}${waiting.length > 2 ? ' & co.' : ''} ${waiting.length > 1 ? 'get' : 'gets'} up, ${petName} can eat.`) : '';

  return (
    <div className="screen with-tab" style={{ gap: 12 }}>
      <div className="row" style={{ gap: 12 }}>
        <button className="grow" style={{ textAlign: 'left' }} onClick={() => setInfo(true)}>
          <div className="row" style={{ gap: 6 }}><span className="h1">{g.name}</span><Icon name="chevDown" size={18} color="var(--deep)" /></div>
          <div className="sub">{t(`${data.members.length} 位成员 · ${tzLabel(g.timezone).split(' · ')[0]}时间`, `${data.members.length} members · ${tzLabel(g.timezone).split(' · ')[0]} time`)}</div>
        </button>
        <button onClick={() => go({ name: 'settings' })} aria-label={t('设置', 'Settings')}><Avatar ch={me.avatar_char} color={me.avatar_color} size={38} /></button>
      </div>

      <div className="soft row" style={{ padding: '14px 14px 10px', gap: 8, alignItems: 'flex-end' }}>
        <div className="col" style={{ alignItems: 'center', gap: 0, flex: 'none', width: 170 }}>
          {/* thought bubble: one shaker per member who needs to get up today */}
          <div className="row" style={{ gap: 8, padding: '10px 14px', borderRadius: 22, border: '1px solid var(--olive)', background: 'var(--paper)', justifyContent: 'center', flexWrap: 'wrap', maxWidth: 170 }}>
            {parts.length ? parts.map((x) => <Shaker key={x.m.user_id} skin={x.m.skin || 'classic'} height={parts.length > 4 ? 30 : 40} empty={x.s.kind !== 'done'} />)
              : <span className="cap">{t('今天休息', 'Day off')}</span>}
          </div>
          <span style={{ width: 12, height: 9, borderRadius: '50%', border: '1px solid var(--olive)', background: 'var(--paper)', margin: '5px 0 0 -6px' }} />
          <span style={{ width: 7, height: 6, borderRadius: '50%', border: '1px solid var(--olive)', background: 'var(--paper)', margin: '3px 0 0 -14px' }} />
          <div style={{ position: 'relative', width: 120, height: 74 }}>
            <div style={{ position: 'absolute', left: 10, right: 10, bottom: 0, height: 16, borderRadius: '50%', background: 'var(--mint)' }} />
            {pet && <div className="bob" style={{ position: 'absolute', left: 0, right: 0, bottom: 6, display: 'flex', justifyContent: 'center' }}><PetSprite species={pet.species} stage={stageOf(pet.fed_days)} height={60} width={80} /></div>}
          </div>
        </div>
        <div className="col grow" style={{ gap: 4, alignItems: 'center', paddingBottom: 26 }}>
          <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--ink)' }}>{t('已起床', 'Awake')}</div>
          <div className="row" style={{ gap: 2, alignItems: 'baseline' }}>
            <span style={{ fontSize: 58, fontWeight: 500, color: 'var(--deep)', lineHeight: 1 }}>{done}</span>
            <span style={{ fontSize: 24, fontWeight: 400, color: 'var(--deep)' }}>/{parts.length}</span>
          </div>
          <button className="pill ghost" style={{ fontSize: 12, padding: '3px 10px', background: 'var(--white)' }} onClick={() => go({ name: 'shakes' })}>
            <Shaker skin={me.skin} height={14} />{t(`${g.food_stock} 杯蛋白奶昔`, `${g.food_stock} protein shake${g.food_stock === 1 ? '' : 's'}`)}</button>
        </div>
      </div>
      {caption && <div className="cap" style={{ marginTop: -4, padding: '0 4px', color: 'var(--ink)' }}>{caption}</div>}

      <div className="row" style={{ marginTop: 2 }}><span className="h3 grow">{t('起床状态', 'Wake-up status')}</span>
        <button className="pill line" onClick={() => setInfo(true)}><Icon name="plus" size={14} />{t('邀请', 'Invite')}</button></div>

      <div className="col" style={{ gap: 0 }}>
        {states.map(({ m, s }) => {
          const isMe = m.user_id === uid;
          const canWake = !isMe && (s.kind === 'ringing' || s.kind === 'late') && s.mins >= 3;
          return (
            <div key={m.user_id} className={`member-row ${canWake ? 'hot' : ''}`} style={{ opacity: s.kind === 'rest' ? 0.5 : 1 }}>
              <Avatar ch={m.avatar_char} color={m.avatar_color} size={40} />
              <div className="grow col" style={{ gap: 2 }}>
                <div className="row" style={{ gap: 8 }}><span style={{ fontWeight: 500, fontSize: 16 }}>{m.nickname}</span>{isMe && <span className="chip" style={{ background: 'var(--soft)', color: 'var(--green)' }}>{t('我', 'Me')}</span>}</div>
                <div className="row" style={{ gap: 5, fontSize: 13, color: s.kind === 'ringing' || s.kind === 'late' ? 'var(--danger)' : 'var(--muted)' }}>
                  {s.kind === 'done' && <Icon name="check" size={14} color="var(--green)" />}
                  {s.kind === 'rest' && <Icon name="moon" size={14} />}
                  {s.kind === 'upcoming' && <Icon name="alarm" size={14} />}
                  {(s.kind === 'ringing' || s.kind === 'late') && <span style={{ width: 7, height: 7, borderRadius: 4, background: 'var(--orange)' }} />}
                  {s.kind === 'skipped' && <Icon name="x" size={14} />}
                  <span style={{ color: s.kind === 'done' ? 'var(--ink)' : undefined }}>{s.text}</span>
                </div>
              </div>
              {canWake ? (
                <button className="pill" style={{ background: 'var(--orange)', border: '1px solid var(--olive)', borderRadius: 10, color: 'var(--deep)', padding: '8px 12px', fontSize: 14 }} onClick={() => go({ name: 'live', to: m.user_id })}>
                  <Icon name="mic" size={15} />{t('实时叫醒', 'Live wake')}</button>
              ) : !isMe && s.kind !== 'rest' ? (
                <button className="pill" style={{ borderRadius: 10, padding: '6px 12px', background: 'var(--soft)', color: 'var(--deep)' }} onClick={() => go({ name: 'record', to: m.user_id })}><Icon name="mic" size={14} />{t('明早留言', 'Morning message')}</button>
              ) : null}
            </div>
          );
        })}
      </div>
      {members.length === 0 && <div className="cap tc">{t('载入中…', 'Loading…')}</div>}
      {info && <GroupInfo onClose={() => setInfo(false)} />}
    </div>
  );
}

function GroupInfo({ onClose }: { onClose: () => void }) {
  const { api, data, reload, toast, uid } = useApp();
  const g = data.group!;
  const [name, setName] = useState(g.name);
  const [editing, setEditing] = useState(false);
  const [tz, setTz] = useState(g.timezone);
  const [open, setOpen] = useState<null | 'tz' | 'members'>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const link = `${location.origin}/?code=${g.invite_code}`;

  const save = async (patch: { name?: string; timezone?: string }) => {
    try { await api.updateGroup(patch); await reload(); toast(t('已保存', 'Saved')); } catch (e) { toast((e as Error).message); }
  };
  const share = async () => {
    const text = t(`一起早起养${data.pet?.name || '伙伴'}吧！加入「${g.name}」：${link}  邀请码 ${g.invite_code}`, `Wake up with us and raise ${data.pet?.name || 'a companion'}! Join "${g.name}": ${link}  Invite code ${g.invite_code}`);
    try {
      if (navigator.share) await navigator.share({ title: 'Project Alarm', text, url: link });
      else { await navigator.clipboard.writeText(text); toast(t('邀请链接已复制', 'Invite link copied')); }
    } catch { /* cancelled */ }
  };

  return (
    <Sheet onClose={onClose}>
      {editing ? (
        <label className="field" style={{ height: 46 }}><input autoFocus value={name} maxLength={20} onChange={(e) => setName(e.target.value)}
          onBlur={() => { setEditing(false); if (name.trim() && name !== g.name) save({ name: name.trim() }); }} /></label>
      ) : (
        <button className="row" style={{ gap: 8 }} onClick={() => setEditing(true)}><span className="h1">{g.name}</span><Icon name="pencil" size={18} color="var(--muted)" /></button>
      )}
      <div className="col" style={{ gap: 8 }}>
        <div className="cap" style={{ fontSize: 13 }}>{t('邀请码', 'Invite code')}</div>
        <div className="row" style={{ gap: 7 }}>{g.invite_code.split('').map((c, i) => <div key={i} className="code-box">{c}</div>)}</div>
        <button className="btn mint sm" onClick={share}>{t('复制邀请链接', 'Copy invite link')}</button>
      </div>
      <div className="col" style={{ gap: 0 }}>
        <button className="list-row" style={{ padding: '14px 16px', borderBottom: '1px solid var(--olive)' }} onClick={() => setOpen(open === 'tz' ? null : 'tz')}>
          <Icon name="globe" size={20} color="var(--green)" /><span className="grow" style={{ fontWeight: 500 }}>{t('时区', 'Time zone')}</span><span className="sub">{tzLabel(g.timezone)}</span>
          <Icon name={open === 'tz' ? 'chevDown' : 'chevRight'} size={16} color="var(--muted)" /></button>
        {open === 'tz' && <div className="col" style={{ gap: 6, padding: '12px 0' }}><TzSelect value={tz} onChange={(v) => { setTz(v); save({ timezone: v }); }} />
          <div className="cap">{t('每晚 22:00（这个时区）结算一天。', 'The day closes at 10 PM in this time zone.')}</div></div>}
        <button className="list-row" style={{ padding: '14px 16px' }} onClick={() => setOpen(open === 'members' ? null : 'members')}>
          <Icon name="users" size={20} color="var(--green)" /><span className="grow" style={{ fontWeight: 500 }}>{t('成员', 'Members')}</span><span className="sub">{t(`${data.members.length} 人`, `${data.members.length} people`)}</span>
          <Icon name={open === 'members' ? 'chevDown' : 'chevRight'} size={16} color="var(--muted)" /></button>
        {open === 'members' && data.members.map((m) => (
          <div key={m.id} className="row" style={{ padding: '8px 16px', gap: 12 }}>
            <Avatar ch={m.avatar_char} color={m.avatar_color} size={30} />
            <span className="grow" style={{ fontSize: 14 }}>{m.nickname}{m.id === uid ? t('（我）', ' (me)') : ''}{m.id === g.created_by && <span className="chip" style={{ background: 'var(--sun)', marginLeft: 6 }}>{t('创建者', 'creator')}</span>}</span>
            <span className="cap">{tzLabel(m.timezone)}</span>
          </div>
        ))}
      </div>
      <button className="btn primary square" style={{ background: 'var(--green)', height: 46, fontSize: 16, fontWeight: 500 }} onClick={() => setConfirmLeave(true)}>{t('退出小组', 'Leave group')}</button>
      {confirmLeave && (
        <Dialog onClose={() => setConfirmLeave(false)}>
          <div className="h2">{t(`退出「${g.name}」？`, `Leave "${g.name}"?`)}</div>
          <div className="sub">{t('你的闹钟还在，但不再计入这个小组，也看不到伙伴了。', "Your alarms stay, but they won't count for this group and you won't see the companion anymore.")}</div>
          <button className="btn primary" style={{ marginTop: 8 }} onClick={() => setConfirmLeave(false)}>{t('再想想', 'Never mind')}</button>
          <button className="btn ghost" onClick={async () => { await api.leaveGroup(); await reload(); }}>{t('退出', 'Leave')}</button>
        </Dialog>
      )}
    </Sheet>
  );
}
