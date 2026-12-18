import {
  Droplet,
  Heart,
  Leaf,
  Pill,
  Shield,
  Sparkles,
  Sun,
  Tablets,
} from 'lucide-react';
import type { MedicationIconId } from '@/lib/types';

export const MEDICATION_ICON_OPTIONS: ReadonlyArray<{
  id: MedicationIconId;
  label: string;
}> = [
  { id: 'pill', label: 'Pill' },
  { id: 'capsule', label: 'Capsule' },
  { id: 'droplet', label: 'Softgel / Drops' },
  { id: 'sun', label: 'Vitamin / Sun' },
  { id: 'shield', label: 'Mineral / Shield' },
  { id: 'heart', label: 'Heart' },
  { id: 'leaf', label: 'Allergy / Relief' },
  { id: 'sparkles', label: 'Sleep / Night' },
];

export function renderMedicationIcon(icon: MedicationIconId, className = 'h-4 w-4') {
  switch (icon) {
    case 'capsule':
      return <Tablets className={className} aria-hidden="true" />;
    case 'droplet':
      return <Droplet className={className} aria-hidden="true" />;
    case 'sun':
      return <Sun className={className} aria-hidden="true" />;
    case 'shield':
      return <Shield className={className} aria-hidden="true" />;
    case 'heart':
      return <Heart className={className} aria-hidden="true" />;
    case 'leaf':
      return <Leaf className={className} aria-hidden="true" />;
    case 'sparkles':
      return <Sparkles className={className} aria-hidden="true" />;
    case 'pill':
    default:
      return <Pill className={className} aria-hidden="true" />;
  }
}

interface MedicationBadgeProps {
  color: string;
  icon: MedicationIconId;
  size?: 'sm' | 'md' | 'lg';
}

export function MedicationBadge({
  color,
  icon,
  size = 'md',
}: MedicationBadgeProps) {
  const boxClass =
    size === 'sm'
      ? 'h-8 w-8 rounded-lg'
      : size === 'lg'
        ? 'h-11 w-11 rounded-2xl'
        : 'h-10 w-10 rounded-xl';
  const iconClass =
    size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-5 w-5' : 'h-5 w-5';

  return (
    <div
      className={`flex shrink-0 items-center justify-center text-white shadow-xs ${boxClass}`}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      {renderMedicationIcon(icon, iconClass)}
    </div>
  );
}
