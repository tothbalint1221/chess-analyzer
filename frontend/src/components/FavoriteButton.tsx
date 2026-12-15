import { Star } from 'lucide-react'
import type { PickerProfile } from '../training/Favorites'

interface Props { profile: PickerProfile; item: string; label: string }

export function FavoriteButton({ profile, item, label }: Props) {
  const active = profile.favorites.has(item)
  const title = active ? 'Remove ' + label + ' from favorites' : 'Add ' + label + ' to favorites'
  return <button type="button" className="favorite" title={title} aria-label={title}
    aria-pressed={active} disabled={profile.saving} onClick={() => profile.toggle(item)}>
    <Star size={16} fill={active ? 'currentColor' : 'none'}/>
  </button>
}
