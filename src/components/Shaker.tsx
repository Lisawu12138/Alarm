import { t } from '../i18n';
import type { Skin } from '../types';

const PAL: Record<Skin, { lid: string; band: string; cup: string }> = {
  classic: { lid: '#9fd6c9', band: '#e9677a', cup: '#ebc66f' },
  keeper: { lid: '#3e5a44', band: '#f1cf6b', cup: '#9db8a5' },
  bloom: { lid: '#f2c1c4', band: '#e88b9a', cup: '#f7d9d6' },
  frog: { lid: '#7e9d63', band: '#c8d98e', cup: '#acc48b' },
};

export const SKINS: { id: Skin; get name(): string; get how(): string; get ach(): string }[] = [
  { id: 'classic', get name() { return t('经典', 'Classic'); }, get how() { return ''; }, get ach() { return ''; } },
  { id: 'keeper', get name() { return t('饲养员', 'Keeper'); }, get how() { return t('小组累计 5 天全员达标', 'Whole group up on 5 days'); }, get ach() { return t('王牌饲养员', 'Ace Keeper'); } },
  { id: 'frog', get name() { return t('青蛙', 'Frog'); }, get how() { return t('累计完成 10 次起床验证', 'Complete 10 wake-ups'); }, get ach() { return t('摇摇杯大王', 'Shaker King'); } },
  { id: 'bloom', get name() { return t('花朵', 'Bloom'); }, get how() { return t('连续 3 天完成起床验证', 'Wake up 3 days in a row'); }, get ach() { return t('早起鸟', 'Early Bird'); } },
];

/** Protein shaker bottle. `empty` draws a dashed outline (a member who isn't up yet). */
export function Shaker({ skin = 'classic', height = 80, empty, faded, className, style }: { skin?: Skin; height?: number; empty?: boolean; faded?: boolean; className?: string; style?: React.CSSProperties }) {
  const p = PAL[skin];
  const stroke = empty ? 'var(--olive)' : '#2f3a2a';
  const dash = empty ? '3 3' : undefined;
  const f = (c: string) => (empty ? 'transparent' : c);
  return (
    <svg className={className} style={{ display: 'block', opacity: faded ? 0.45 : 1, overflow: 'visible', ...style }} width={height * 0.78} height={height} viewBox="0 0 62 80" aria-hidden>
      {/* handle loop */}
      <path d="M38 12 C44 4 55 6 54 14 C53 20 46 21 41 18" fill="none" stroke={stroke} strokeWidth="2.2" strokeDasharray={dash} strokeLinecap="round" />
      <path d="M40 13 C45 7 52 9 51 14 C50 18 45 18 42 16" fill="none" stroke={f(p.lid)} strokeWidth="2.6" strokeLinecap="round" />
      {/* spout + lid */}
      <rect x="22" y="3" width="12" height="7" rx="2" fill={f(p.lid)} stroke={stroke} strokeWidth="2" strokeDasharray={dash} />
      <path d="M13 22 C13 13 19 9 28 9 C37 9 43 13 43 22 Z" fill={f(p.lid)} stroke={stroke} strokeWidth="2" strokeDasharray={dash} strokeLinejoin="round" />
      {/* band */}
      <rect x="11" y="21" width="34" height="9" rx="2.5" fill={f(p.band)} stroke={stroke} strokeWidth="2" strokeDasharray={dash} />
      {/* cup */}
      <path d="M12.5 30 L43.5 30 L40 73 C39.7 76 38 77.5 35 77.5 L21 77.5 C18 77.5 16.3 76 16 73 Z" fill={f(p.cup)} stroke={stroke} strokeWidth="2" strokeDasharray={dash} strokeLinejoin="round" />
      {!empty && skin === 'keeper' && <g transform="translate(28 54)"><path d="M-6 6 C-6 -3 2 -7 7 -7 C7 1 2 7 -6 6 Z" fill="none" stroke="#2f3a2a" strokeWidth="1.8" strokeLinejoin="round" /><path d="M-6 6 L3 -3" stroke="#2f3a2a" strokeWidth="1.6" strokeLinecap="round" /></g>}
      {!empty && skin === 'bloom' && <g fill="#fff" stroke="#e88b9a" strokeWidth="1">{[[22, 42], [34, 50], [24, 62], [35, 67]].map(([x, y], i) => <g key={i} transform={`translate(${x} ${y})`}>{[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={2.6 * Math.cos((a * Math.PI) / 180)} cy={2.6 * Math.sin((a * Math.PI) / 180)} r="1.8" />)}<circle r="1.3" fill="#f1cf6b" stroke="none" /></g>)}</g>}
      {!empty && skin === 'frog' && <g stroke="#2f3a2a" strokeWidth="1.7" fill="#fff"><circle cx="22" cy="45" r="4.2" /><circle cx="34" cy="45" r="4.2" /><circle cx="22.5" cy="45.5" r="1.4" fill="#2f3a2a" /><circle cx="33.5" cy="45.5" r="1.4" fill="#2f3a2a" /><path d="M21 56 Q28 61 35 56" fill="none" strokeLinecap="round" /></g>}
    </svg>
  );
}

export function LockBadge({ size = 24 }: { size?: number }) {
  return (
    <span className="center" style={{ width: size, height: size, borderRadius: 999, background: 'var(--white)', border: '1px solid var(--olive)' }}>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" stroke="var(--deep)" strokeWidth="2.2" strokeLinecap="round"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
    </span>
  );
}
