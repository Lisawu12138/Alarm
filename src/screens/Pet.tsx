import { t } from '../i18n';
import { useEffect, useState } from 'react';
import { useApp } from '../store';
import { Avatar, Icon, PetSprite, STAGE_AT, STAGE_NAME, stageOf } from '../components/ui';
import { Adopt } from './Adopt';
import { fmtClock, mdLabel } from '../lib/time';
import type { Feeding } from '../types';

const SPECIES_CN: Record<string, string> = { frog: '青蛙', cat: '猫', dog: '狗', otter: '水獭', bear: '熊', bunny: '兔子', bird: '鸟' };
const SPECIES_EN: Record<string, string> = { frog: 'frog', cat: 'cat', dog: 'dog', otter: 'otter', bear: 'bear', bunny: 'bunny', bird: 'bird' };

export function PetTab() {
  const { api, data, board, reload, reloadBoard, toast, member, setTab } = useApp();
  const [log, setLog] = useState<Feeding[]>([]);
  const [busy, setBusy] = useState(false);
  const [again, setAgain] = useState(false);
  const pet = data.pet;
  const g = data.group!;
  useEffect(() => { api.feedings(7).then(setLog).catch(() => {}); }, [api, board?.fed_today, pet?.fed_days]);

  if (!pet) {
    const last = data.lastPet!;
    if (again) return <Adopt again />;
    return (
      <div className="screen with-tab" style={{ alignItems: 'center', textAlign: 'center', gap: 16 }}>
        <div style={{ position: 'relative', width: 240, height: 240, marginTop: 30 }}>
          <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'var(--canvas)' }} />
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 50, display: 'flex', justifyContent: 'center', opacity: 0.35, filter: 'grayscale(1)' }}>
            <PetSprite species={last.species} stage={stageOf(last.fed_days)} height={100} width={180} /></div>
        </div>
        <div className="h1">{t(`${last.name}离开了`, `${last.name} has left`)}</div>
        <div className="sub" style={{ lineHeight: 1.7 }}>{t('连续 3 天没吃到东西，它去找新的池塘了。', 'Three days without food — it went looking for a new pond.')}<br />{t(`你们一起把它喂到了第 ${last.fed_days} 天。`, `Together you fed it for ${last.fed_days} days.`)}</div>
        <div className="spacer" />
        <button className="btn mint" onClick={() => setAgain(true)}>{t('再领养一只', 'Adopt another')}</button>
      </div>
    );
  }

  const stage = stageOf(pet.fed_days);
  const hunger = pet.hunger_days;
  const weak = hunger >= 2;
  const fed = board?.fed_today;
  const nextStage = stage < 3 ? ((stage + 1) as 2 | 3) : null;
  const toNext = nextStage ? STAGE_AT[nextStage] - pet.fed_days : 0;
  const pct = Math.min(1, pet.fed_days / STAGE_AT[3]);

  const feed = async () => {
    setBusy(true);
    try { await api.feedPet(); await Promise.all([reload(), reloadBoard()]); toast(t(`${pet.name}吃饱了，成长 +1 天`, `${pet.name} is full · +1 growth day`)); } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };

  const badge = hunger === 0 ? (fed ? t('吃饱了', 'Well fed') : t('今天还没吃', 'Not fed yet today')) : hunger === 1 ? t('饿了 · 1 天没吃', 'Hungry · Unfed for 1 day') : t(`虚弱 · ${hunger} 天没吃`, `Weak · Unfed for ${hunger} days`);
  const lvl = Math.min(2, hunger);
  const feeder = fed ? member(fed.user_id) : undefined;

  return (
    <div className="screen with-tab" style={{ gap: 14 }}>
      <div className="col" style={{ gap: 2 }}>
        <div className="row" style={{ gap: 8 }}><span className="h1 bold">{pet.name}</span>
          <span className="chip" style={{ background: 'var(--mint)', border: '1px solid var(--olive)', color: 'var(--deep)', fontSize: 12, padding: '2px 8px' }}>{STAGE_NAME[stage]}</span></div>
        <div className="sub">{t(`${g.name}一起养的小${SPECIES_CN[pet.species]}`, `A little ${SPECIES_EN[pet.species]} raised by ${g.name}`)}</div>
      </div>

      <div style={{ position: 'relative', height: 220, borderRadius: 22, overflow: 'hidden', background: weak ? 'var(--canvas)' : 'var(--soft)', border: '1px solid var(--olive)', flex: 'none' }}>
        <div style={{ position: 'absolute', width: 130, height: 130, borderRadius: '50%', background: weak ? 'var(--darkMuted)' : 'var(--sun)', border: '1px solid var(--olive)', opacity: weak ? 0.45 : 1, right: -14, top: -44 }} />
        <div style={{ position: 'absolute', width: 560, height: 180, borderRadius: '50%', background: weak ? 'var(--darkMuted)' : 'var(--mint)', borderTop: '1px solid var(--olive)', left: -85, top: 156 }} />
        <div className={weak ? '' : 'bob'} style={{ position: 'absolute', left: 0, right: 0, bottom: 40, display: 'flex', justifyContent: 'center' }}>
          <div style={{ opacity: weak ? 0.6 : 1, filter: weak ? 'grayscale(.6)' : undefined }}>
            <PetSprite species={pet.species} stage={stage} height={weak ? 104 : 124} width={210} />
          </div>
        </div>
        <span className="pill" style={{ position: 'absolute', left: 12, top: 12, background: hunger ? 'var(--peach)' : 'var(--white)', border: '1px solid var(--olive)', color: hunger ? 'var(--danger)' : 'var(--deep)', fontSize: 12 }}>
          <Icon name="heart" size={13} color={hunger ? 'var(--danger)' : 'var(--orange)'} />{badge}</span>
      </div>

      {hunger > 0 && !fed && (
        <div className="row" style={{ background: 'var(--peach)', border: '1px solid var(--olive)', borderRadius: 14, padding: '10px 14px', gap: 8 }}>
          <Icon name="info" size={16} color="var(--danger)" /><span style={{ fontSize: 13, fontWeight: 500, color: 'var(--danger)' }}>
            {g.food_stock <= 0 ? (weak ? t(`没有食物了。明晚前不喂，${pet.name}就会离开。`, `No food. Feed by tomorrow or ${pet.name} leaves.`) : t('没有食物了。全组都起床才会发一份。', 'No food. Everyone needs to get up to earn some.'))
              : weak ? t(`明晚 22:00 前不喂，${pet.name}就会离开。`, `Feed by 10 PM tomorrow or ${pet.name} leaves.`) : t(`${pet.name}饿了。连续 3 天不喂就会离开。`, `${pet.name} is hungry. 3 days without food and it leaves.`)}</span>
        </div>
      )}

      <div className="row" style={{ gap: 10, alignItems: 'stretch' }}>
        <div className="card strong col grow" style={{ gap: 10, padding: '12px 14px' }}>
          <span className="cap" style={{ fontWeight: 500, color: 'var(--ink)' }}>{t('饥饿度', 'Hunger')}</span>
          <div className="row" style={{ gap: 4 }}>{[0, 1, 2].map((i) => <div key={i} style={{ flex: 1, height: 8, borderRadius: 4, border: '1px solid var(--olive)', background: i <= lvl ? (lvl ? 'var(--orange)' : 'var(--green)') : 'var(--white)' }} />)}</div>
          <div className="row" style={{ gap: 4 }}>{[t('饱足', 'Full'), t('饥饿', 'Hunger'), t('虚弱', 'Weak')].map((l, i) => <span key={l} style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: i === lvl ? 700 : 400, color: i === lvl ? (lvl ? 'var(--danger)' : 'var(--green)') : 'var(--muted)' }}>{l}</span>)}</div>
        </div>
        <div className="card strong col grow" style={{ gap: 2, padding: '12px 14px' }}>
          <span className="cap" style={{ fontWeight: 500, color: 'var(--ink)' }}>{t('小组库存', 'Group stash')}</span>
          <div className="row" style={{ gap: 6, alignItems: 'baseline' }}><span className="round" style={{ fontSize: 32, fontWeight: 600, color: 'var(--deep)', lineHeight: 1.1 }}>{g.food_stock}</span><span className="cap">{t('份', g.food_stock === 1 ? 'serving' : 'servings')}</span></div>
          <div className="row" style={{ gap: 3 }}>{Array.from({ length: Math.max(3, Math.min(6, g.food_stock)) }).map((_, i) => <Icon key={i} name="bowl" size={14} color={i < g.food_stock ? 'var(--green)' : 'var(--line)'} />)}</div>
        </div>
      </div>

      <div className="col" style={{ gap: 12, padding: '4px 2px' }}>
        <div className="row"><span className="h3 grow">{t('成长', 'Growth')}</span><span className="cap" style={{ fontWeight: 500 }}>{nextStage ? t(`再喂 ${toNext} 天${nextStage === 3 ? '长大' : '进入成长期'}`, `${toNext} more day${toNext === 1 ? '' : 's'} of feeding to ${nextStage === 3 ? 'grow up' : 'the growing stage'}`) : t('已经长大啦', 'All grown up!')}</span></div>
        <div className="row" style={{ gap: 0 }}>
          {([1, 2, 3] as const).map((s, i) => (
            <div key={s} className="row" style={{ flex: s === 1 ? 'none' : 1, gap: 0 }}>
              {i > 0 && <div style={{ flex: 1, height: 2, background: stage >= s ? 'var(--olive)' : 'var(--line)' }} />}
              <div className="col" style={{ alignItems: 'center', gap: 6 }}>
                <div className="center" style={{ width: 60, height: 60, borderRadius: 999, background: s === stage ? 'var(--sun)' : 'var(--white)', border: `1px solid ${s <= stage ? 'var(--olive)' : 'var(--line)'}`, opacity: s > stage ? 0.45 : 1 }}>
                  <PetSprite species={pet.species} stage={s} height={34} width={44} /></div>
                <span style={{ fontSize: 12, fontWeight: s === stage ? 700 : 500, color: s === stage ? 'var(--deep)' : 'var(--muted)' }}>{STAGE_NAME[s]}</span>
              </div>
            </div>
          ))}
        </div>
        <div style={{ height: 8, borderRadius: 4, background: 'var(--white)', border: '1px solid var(--olive)' }}><div style={{ width: `${pct * 100}%`, height: '100%', borderRadius: 4, background: 'var(--green)' }} /></div>
        <div className="row" style={{ justifyContent: 'space-between' }}><span className="cap" style={{ color: 'var(--green)', fontWeight: 500 }}>{t(`已喂养 ${pet.fed_days} 天`, `Fed for ${pet.fed_days} day${pet.fed_days === 1 ? '' : 's'}`)}</span><span className="cap">{t(`${STAGE_AT[3]} 天`, `${STAGE_AT[3]} days`)}</span></div>
      </div>

      {fed ? (
        <div className="row" style={{ background: 'var(--mint)', border: '1px solid var(--olive)', borderRadius: 14, padding: '12px 14px', gap: 12 }}>
          {feeder && <Avatar ch={feeder.avatar_char} color={feeder.avatar_color} size={38} />}
          <span className="grow"><div style={{ color: 'var(--deep)', fontWeight: 700, fontSize: 14 }}>{t(`${feeder?.nickname || '有人'} ${fmtClock(fed.fed_at)} 喂了${pet.name}`, `${feeder?.nickname || 'Someone'} fed ${pet.name} at ${fmtClock(fed.fed_at)}`)}</div>
            <div className="cap" style={{ color: 'var(--ink)' }}>{t('今天喂过了 · 成长 +1 天', 'Fed today · +1 growth day')}</div></span>
          <span className="center" style={{ background: 'var(--green)', borderRadius: 999, width: 28, height: 28 }}><Icon name="check" size={15} color="var(--paper)" /></span>
        </div>
      ) : g.food_stock > 0 ? (
        <button className={`btn ${hunger ? 'accent' : 'primary'}`} style={hunger ? { border: '1px solid var(--olive)' } : undefined} disabled={busy} onClick={feed}><Icon name="bowl" size={18} />{t(`喂${pet.name}一份`, `Feed ${pet.name}`)}</button>
      ) : (
        <>
          <button className="btn white" style={{ border: '1px solid var(--olive)' }} onClick={() => setTab('group')}>{t('回到小组', 'Back to group')}</button>
          <div className="cap tc" style={{ marginTop: -6 }}>{t('全组都完成起床挑战就会发一份食物', 'The group earns food when everyone finishes their wake-up challenge')}</div>
        </>
      )}

      {log.length > 0 && (
        <div className="col" style={{ gap: 4 }}>
          <div className="label" style={{ padding: '6px 2px 0' }}>{t('喂养记录', 'Feeding log')}</div>
          <div className="list">
            {log.map((f) => { const p = member(f.user_id); const d = new Date(f.fed_at); return (
              <div key={f.id} className="list-row" style={{ padding: '10px 2px' }}>
                {p ? <Avatar ch={p.avatar_char} color={p.avatar_color} size={28} /> : <span style={{ width: 28 }} />}
                <span className="grow" style={{ fontSize: 14 }}>{t(`${p?.nickname || '已退出的成员'} 喂了一份`, `${p?.nickname || 'A former member'} fed it`)}</span>
                <span className="cap">{mdLabel(d.getMonth() + 1, d.getDate())} {fmtClock(f.fed_at)}</span>
              </div>); })}
          </div>
        </div>
      )}
    </div>
  );
}
