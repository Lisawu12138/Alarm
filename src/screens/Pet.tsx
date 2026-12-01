import { t } from '../i18n';
import { useEffect, useState } from 'react';
import { useApp } from '../store';
import { Avatar, Icon, PetSprite, STAGE_AT, STAGE_NAME, stageOf } from '../components/ui';
import { Adopt } from './Adopt';
import { Shaker } from '../components/Shaker';
import { fmtClock, mdLabel } from '../lib/time';
import type { Feeding } from '../types';

const SPECIES_CN: Record<string, string> = { frog: '青蛙', cat: '猫', dog: '狗', otter: '水獭', bear: '熊', bunny: '兔子', bird: '鸟' };
const SPECIES_EN: Record<string, string> = { frog: 'frog', cat: 'cat', dog: 'dog', otter: 'otter', bear: 'bear', bunny: 'bunny', bird: 'bird' };

export function PetTab() {
  const { api, data, board, reload, reloadBoard, toast, member, setTab, go } = useApp();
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
    try { await api.feedPet(); await Promise.all([reload(), reloadBoard()]); toast(t(`${pet.name}喝了一杯蛋白奶昔，成长 +1 天`, `${pet.name} had a protein shake · +1 growth day`)); } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };

  const badge = hunger === 0 ? (fed ? t('吃饱了', 'Well fed') : t('今天还没吃', 'Not fed yet today')) : hunger === 1 ? t('饿了 · 1 天没吃', 'Hungry · Unfed for 1 day') : t(`虚弱 · ${hunger} 天没吃`, `Weak · Unfed for ${hunger} days`);
  const feeder = fed ? member(fed.user_id) : undefined;
  const fullness = fed ? 100 : hunger === 0 ? 70 : hunger === 1 ? 45 : 20;
  const top = member(board?.top_feeder);
  const thought = hunger > 0 && !fed
    ? (g.food_stock > 0 ? t('好饿呀！快喂我一杯蛋白奶昔吧。', "I'm so hungry! Can I have a protein shake?") : t('我快饿扁了！还有蛋白奶昔吗？', "I'm starving! Any protein shakes left?"))
    : top ? t(`${top.nickname}是我的最爱，TA 喂我最多！`, `${top.nickname} is my favorite. They feed me the most!`)
    : fed ? t('吃饱啦，今天也要早起哦。', "I'm full! Let's all wake up early again.")
    : t('今天谁来喂我呀？', 'Who is feeding me today?');

  return (
    <div className="screen with-tab" style={{ gap: 12 }}>
      <div className="col" style={{ gap: 2 }}>
        <div className="row" style={{ gap: 8 }}><span className="h1 bold">{pet.name}</span>
          <span className="chip" style={{ background: 'var(--soft)', color: 'var(--deep)', fontSize: 12, padding: '2px 8px', borderRadius: 999 }}>{STAGE_NAME[stage]}</span></div>
        <div className="sub" style={{ color: 'var(--ink)' }}>{t(`${g.name}一起养的小${SPECIES_CN[pet.species]}`, `A little ${SPECIES_EN[pet.species]} raised by ${g.name}`)}</div>
      </div>

      <div style={{ position: 'relative', height: 206, borderRadius: 18, overflow: 'hidden', background: weak ? '#dfe6dc' : 'var(--soft)', flex: 'none' }}>
        <div style={{ position: 'absolute', width: 150, height: 150, borderRadius: '50%', background: weak ? '#c9d5c9' : 'var(--sun)', right: -30, top: -30 }} />
        <div style={{ position: 'absolute', width: 600, height: 200, borderRadius: '50%', background: weak ? '#c3d1c5' : 'var(--mint)', left: -105, top: 136 }} />
        <span className="pill" style={{ position: 'absolute', left: 12, top: 14, background: hunger ? 'var(--danger)' : 'var(--white)', color: hunger ? 'var(--white)' : 'var(--deep)', fontSize: 12, fontWeight: 700 }}>
          <Icon name="heart" size={13} color={hunger ? 'var(--white)' : 'var(--danger)'} />{badge}</span>
        <div style={{ position: 'absolute', right: 14, top: 48, maxWidth: 190, background: 'var(--white)', border: '1px solid var(--oliveSoft)', borderRadius: 14, padding: '8px 12px', fontSize: 12.5, lineHeight: 1.45, color: 'var(--deep)' }}>{thought}</div>
        <span style={{ position: 'absolute', right: 172, top: 104, width: 9, height: 7, borderRadius: '50%', background: 'var(--white)', border: '1px solid var(--oliveSoft)' }} />
        <div className={weak ? '' : 'bob'} style={{ position: 'absolute', left: weak ? 40 : 30, bottom: 16 }}>
          <div style={{ opacity: weak ? 0.75 : 1, filter: weak ? 'grayscale(.4)' : undefined }}><PetSprite species={pet.species} stage={stage} height={weak ? 90 : 104} width={150} /></div>
        </div>
      </div>

      <div className="row" style={{ gap: 10, alignItems: 'stretch' }}>
        <div className="card col grow" style={{ gap: 12, padding: '12px 14px', flexBasis: 0 }}>
          <span className="row"><span className="grow" style={{ fontWeight: 500, color: 'var(--deep)' }}>{t('饱腹值', 'Fullness')}</span><span style={{ fontWeight: 700, color: fullness <= 20 ? 'var(--danger)' : 'var(--deep)' }}>{fullness}%</span></span>
          <div style={{ height: 10, borderRadius: 5, background: 'var(--line)', overflow: 'hidden' }}><div style={{ width: `${fullness}%`, height: '100%', borderRadius: 5, background: fullness <= 20 ? 'var(--danger)' : 'var(--deep)' }} /></div>
        </div>
        <button className="card col grow" style={{ gap: 2, padding: '12px 14px', textAlign: 'left', flexBasis: 0 }} onClick={() => go({ name: 'shakes' })}>
          <span className="cap" style={{ color: 'var(--ink)' }}>{t('小组库存', 'Group stash')}</span>
          <span className="row" style={{ gap: 8, alignItems: 'baseline' }}><span style={{ fontSize: 32, fontWeight: 500, color: 'var(--deep)', lineHeight: 1.1 }}>{g.food_stock}</span><span className="cap" style={{ color: 'var(--ink)', fontSize: 13 }}>{t('杯蛋白奶昔', g.food_stock === 1 ? 'protein shake' : 'protein shakes')}</span></span>
        </button>
      </div>

      <div className="card col" style={{ gap: 10, padding: '12px 16px' }}>
        <div className="row"><span className="grow" style={{ fontWeight: 600, color: 'var(--deep)' }}>{t('成长', 'Growth')}</span><span className="cap" style={{ color: 'var(--ink)' }}>{t(`已喂 ${Math.min(pet.fed_days, STAGE_AT[3])} / ${STAGE_AT[3]} 天`, `${Math.min(pet.fed_days, STAGE_AT[3])} / ${STAGE_AT[3]} days fed`)}</span></div>
        <div className="row" style={{ gap: 0 }}>
          {([1, 2, 3] as const).map((s, i) => (
            <div key={s} className="row" style={{ flex: s === 1 ? 'none' : 1, gap: 0 }}>
              {i > 0 && <div style={{ flex: 1, height: 1.5, background: stage >= s ? 'var(--green)' : 'var(--line)' }} />}
              <div className="col" style={{ alignItems: 'center', gap: 6 }}>
                <div className="center" style={{ width: 62, height: 62, borderRadius: 999, background: 'var(--soft)', border: s === stage ? '1.5px solid var(--green)' : '1.5px solid transparent', opacity: s > stage ? 0.5 : 1 }}>
                  <PetSprite species={pet.species} stage={s} height={34} width={46} /></div>
                <span style={{ fontSize: 12, fontWeight: s === stage ? 700 : 400, color: s === stage ? 'var(--deep)' : 'var(--ink)' }}>{STAGE_NAME[s]}</span>
              </div>
            </div>
          ))}
        </div>
        <div style={{ height: 5, borderRadius: 3, background: 'var(--line)' }}><div style={{ width: `${pct * 100}%`, height: '100%', borderRadius: 3, background: 'var(--green)' }} /></div>
        {nextStage && <div className="cap">{t(`再喂 ${toNext} 天${nextStage === 3 ? '长大' : '进入成长期'}`, `${toNext} more day${toNext === 1 ? '' : 's'} of feeding to ${nextStage === 3 ? 'grow up' : 'the growing stage'}`)}</div>}
      </div>

      {fed ? (
        <div className="row" style={{ background: 'var(--deep)', borderRadius: 18, padding: '12px 14px', gap: 12 }}>
          {feeder && <Avatar ch={feeder.avatar_char} color={feeder.avatar_color} size={38} />}
          <span className="grow"><div style={{ color: 'var(--paper)', fontWeight: 700, fontSize: 15 }}>{t(`${feeder?.nickname || '有人'} ${fmtClock(fed.fed_at)} 喂了${pet.name}`, `${feeder?.nickname || 'Someone'} fed ${pet.name} at ${fmtClock(fed.fed_at)}`)}</div>
            <div className="cap" style={{ color: 'var(--darkMuted)' }}>{t('今天喂过了 · 成长 +1 天', 'Fed today · +1 growth day')}</div></span>
          <span className="center" style={{ background: 'var(--darkCard)', borderRadius: 999, width: 28, height: 28 }}><Icon name="check" size={15} color="var(--paper)" /></span>
        </div>
      ) : g.food_stock > 0 ? (
        <button className={`btn ${hunger ? 'accent' : 'primary'}`} disabled={busy} onClick={feed}><Shaker skin={data.profile.skin} height={22} />{t(`喂${pet.name}一杯蛋白奶昔`, `Feed ${pet.name} a protein shake`)}</button>
      ) : (
        <>
          {hunger > 0 && <div className="row" style={{ background: 'var(--peach)', borderRadius: 14, padding: '10px 14px', gap: 8 }}>
            <Icon name="info" size={16} color="var(--danger)" /><span style={{ fontSize: 13, fontWeight: 700, color: 'var(--danger)' }}>{weak ? t(`没有蛋白奶昔了。明天之前得喂${pet.name}。`, `No protein shakes left. Feed ${pet.name} by tomorrow.`) : t('没有蛋白奶昔了。全组起床或个人满 3 天都能赚。', 'No protein shakes left. Earn them by waking up together.')}</span></div>}
          <button className="btn white" style={{ border: '1px solid var(--oliveSoft)' }} onClick={() => setTab('group')}>{t('回到小组', 'Back to group')}</button>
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
