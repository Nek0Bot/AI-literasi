import { ICONS, preferredCover, useCovers } from '../lib/moduleIcons.js';

const SIZE = { sm: 26, md: 36, lg: 40, pop: 60 };

// Foto (cover_url) bila ada; jika tidak, ikon + warna yang unik untuk tiap modul.
export default function ModuleCover({ mod, size = 'md' }) {
  const covers = useCovers();
  if (mod.cover_url) {
    return <span className={`mcover ${size}`} role="img" aria-label={mod.title} style={{ backgroundImage: `url(${mod.cover_url})` }} />;
  }
  const { icon, tone } = covers?.get(mod.id) ?? preferredCover(mod);
  const Icon = ICONS[icon] || ICONS.Sparkles;
  return (
    <span className={`mcover ${size} t${tone}`} aria-hidden="true">
      <Icon size={SIZE[size] || 36} strokeWidth={1.7} />
    </span>
  );
}
