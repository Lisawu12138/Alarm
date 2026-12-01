import { t } from '../i18n';
import { useEffect, useState } from 'react';
import { useApp } from '../store';
import { BackHeader, Icon } from '../components/ui';
import { LockBadge, SKINS, Shaker } from '../components/Shaker';
import type { Achievements, Skin } from '../types';

const TILE_BG: Record<Skin, string> = { classic: '#f3e4c4', keeper: '#d9e6dc', frog: '#e3ebd3', bloom: '#f9e3e0' };

export function useAchievements() {
  const { api, data } = useApp();
  const [a, setA] = useState<Achievements | null>(null);
  useEffect(() => { api.achievements().then(setA).catch(() => {}); }, [api, data.profile.skin]);
  return [a, setA] as const;
}

export function Shakes() {
  const { api, data, back, reload, reloadBoard, toast } = useApp();
  const [a] = useAchievements();
  const stock = data.group?.food_stock ?? 0;
  const equipped = data.profile.skin;
  const unlocked = new Set(a?.unlocked || ['classic']);

  const equip = async (s: Skin) => {
    if (!unlocked.has(s)) { const k = SKINS.find((x) => x.id === s)!; toast(t(`完成「${k.ach}」解锁：${k.how}`, `Unlock with ${k.ach}: ${k.how}`)); return; }
    if (s === equipped) return;
    try { await api.equipSkin(s); await Promise.all([reload(), reloadBoard()]); } catch (e) { toast((e as Error).message); }
  };

  const achs: { skin: Skin; have: number; need: number }[] = [
    { skin: 'keeper', have: a?.group_full_days ?? 0, need: 5 },
    { skin: 'bloom', have: a ? (unlocked.has('bloom') ? 3 : a.current_streak) : 0, need: 3 },
    { skin: 'frog', have: a?.total_done ?? 0, need: 10 },
  ];

  return (
    <div className="screen" style={{ gap: 14 }}>
      <BackHeader title={t('蛋白奶昔', 'Protein Shakes')} onBack={back} />

      <div className="soft row" style={{ padding: '14px 16px', gap: 12 }}>
        <div className="col grow" style={{ gap: 2 }}>
          <span style={{ fontWeight: 500, color: 'var(--deep)' }}>{t('小组库存', 'Group stash')}</span>
          <span className="row" style={{ gap: 10, alignItems: 'baseline' }}><span style={{ fontSize: 38, fontWeight: 500, color: 'var(--deep)', lineHeight: 1.1 }}>{stock}</span><span style={{ color: 'var(--deep)' }}>{t('杯蛋白奶昔', stock === 1 ? 'protein shake' : 'protein shakes')}</span></span>
          <span className="cap" style={{ color: 'var(--ink)' }}>{t('每完成 3 天起床验证，赚 1 杯蛋白奶昔。', 'Every 3 wake-up days earns 1 protein shake.')}</span>
        </div>
        <Shaker skin={equipped} height={84} />
      </div>

      <div className="col" style={{ gap: 2, marginTop: 6 }}>
        <div className="h2" style={{ fontSize: 22, fontWeight: 600 }}>{t('摇摇杯皮肤', 'Shaker skins')}</div>
        <div className="sub" style={{ color: 'var(--ink)' }}>{t('成就解锁的个人设计。', 'Personal designs unlocked by achievements.')}</div>
      </div>
      <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
        {SKINS.map((s) => {
          const on = equipped === s.id; const locked = !unlocked.has(s.id);
          return (
            <div key={s.id} className="col" style={{ flex: 1, gap: 6, alignItems: 'flex-start' }}>
              <button onClick={() => equip(s.id)} aria-label={s.name} className="center" style={{ position: 'relative', width: '100%', aspectRatio: '1', borderRadius: 12, background: TILE_BG[s.id], border: on ? '1px solid var(--olive)' : '1px solid transparent' }}>
                <Shaker skin={s.id} height={58} faded={locked} />
                {locked && <span style={{ position: 'absolute', left: '50%', top: '46%', transform: 'translate(-50%,-50%)' }}><LockBadge size={26} /></span>}
              </button>
              {on ? <span className="chip" style={{ background: 'var(--soft)', color: 'var(--deep)', fontSize: 11 }}><Icon name="check" size={11} color="var(--deep)" />{t('已装备', 'Equipped')}</span>
                : <span className="cap" style={{ fontSize: 11 }}>{locked ? t('未解锁', 'Locked') : t('已解锁', 'Unlocked')}</span>}
            </div>
          );
        })}
      </div>

      <div className="h2" style={{ fontSize: 22, fontWeight: 600, marginTop: 8 }}>{t('成就', 'Achievements')}</div>
      {achs.map(({ skin, have, need }) => {
        const k = SKINS.find((x) => x.id === skin)!; const done = unlocked.has(skin); const v = Math.min(have, need);
        return (
          <div key={skin} className="card row" style={{ padding: '12px 14px', gap: 12, alignItems: 'flex-start' }}>
            <span className="center" style={{ width: 38, height: 38, borderRadius: 10, background: TILE_BG[skin], flex: 'none' }}><Shaker skin={skin} height={28} /></span>
            <span className="col grow" style={{ gap: 4 }}>
              <span className="row"><span className="grow" style={{ fontWeight: 600, fontSize: 16, color: 'var(--deep)' }}>{k.ach}</span><span style={{ fontWeight: 600, color: 'var(--deep)' }}>{done ? need : v}/{need}</span></span>
              <span className="cap" style={{ color: 'var(--ink)' }}>{k.how}</span>
              <span style={{ height: 4, borderRadius: 2, background: 'var(--line)', overflow: 'hidden' }}><span style={{ display: 'block', width: `${(done ? 1 : v / need) * 100}%`, height: '100%', background: done ? 'var(--green)' : 'var(--sun)' }} /></span>
              <span className="cap" style={{ fontSize: 11, color: 'var(--ink)' }}>{done ? t(`已获得：${k.name}摇摇杯`, `Earned: ${k.name} shaker`) : t(`奖励：${k.name}摇摇杯`, `Reward: ${k.name} shaker`)}</span>
            </span>
          </div>
        );
      })}
      <div className="cap tc" style={{ padding: '8px 0' }}>{t('皮肤只改变杯子的样子，不消耗小组库存。', "Skins change the cup's look without using your stash.")}</div>
    </div>
  );
}
