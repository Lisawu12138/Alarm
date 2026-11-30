import { t } from '../i18n';
import { useState } from 'react';
import { useApp } from '../store';
import { PET_COLORS, PetSprite, PetStage, SPECIES, cssVar } from '../components/ui';
import type { ColorName, Species } from '../types';

export function Adopt({ again }: { again?: boolean }) {
  const { api, reload, toast } = useApp();
  const [sp, setSp] = useState<Species>('frog');
  const [name, setName] = useState('');
  const [color, setColor] = useState<ColorName>('mint');
  const [busy, setBusy] = useState(false);

  const adopt = async () => {
    setBusy(true);
    try { await api.adoptPet(sp, name.trim(), color, 'none'); await reload(); toast(t(`欢迎 ${name.trim()}！`, `Welcome, ${name.trim()}!`)); } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };

  return (
    <div className={`screen ${again ? 'with-tab' : ''}`} style={{ gap: 16 }}>
      <div className="col" style={{ gap: 4 }}>
        <div className="h1">{again ? t('再领养一只伙伴', 'Adopt another companion') : t('领养一只伙伴', 'Adopt a companion')}</div>
        <div className="cap">{t('全组一起养这一只伙伴。', 'Your group will raise this companion together.')}</div>
      </div>
      <div className="center" style={{ padding: '6px 0' }}><PetStage species={sp} stage={1} color={color} accessory="none" size={186} petHeight={72} /></div>
      <div className="species">
        {SPECIES.map((s) => (
          <button key={s.id} className={sp === s.id ? 'on' : ''} onClick={() => setSp(s.id)} aria-label={s.name} title={s.name}>
            <PetSprite species={s.id} stage={1} height={30} width={36} />
          </button>
        ))}
      </div>
      <div className="col" style={{ gap: 8 }}><div className="cap">{t('名字', 'Name')}</div>
        <label className="field"><input value={name} maxLength={12} placeholder={t('比如：豆豆', 'e.g. Doudou')} onChange={(e) => setName(e.target.value)} /></label></div>
      <div className="row"><div className="cap grow">{t('颜色', 'Color')}</div>
        {PET_COLORS.map((c) => <button key={c} className={`swatch ${color === c ? 'on' : ''}`} style={{ background: cssVar(c) }} onClick={() => setColor(c)} aria-label={c} />)}</div>
      <div className="spacer" />
      <button className="btn mint" disabled={!name.trim() || busy} onClick={adopt}>{t(`一起领养${name.trim()}`, name.trim() ? `Adopt ${name.trim()} together` : 'Adopt together')}</button>
    </div>
  );
}
