import React from 'react';
import {
  Utensils,
  ShoppingBag,
  Car,
  Zap,
  HeartPulse,
  Film,
  GraduationCap,
  PenTool,
  Tag,
  Wallet,
  Home,
  Briefcase,
  Gift,
  RefreshCcw,
} from 'lucide-react';

const ICON_MAP = {
  utensils: Utensils,
  'shopping-bag': ShoppingBag,
  car: Car,
  zap: Zap,
  'heart-pulse': HeartPulse,
  film: Film,
  'graduation-cap': GraduationCap,
  'pen-tool': PenTool,
  tag: Tag,
  wallet: Wallet,
  home: Home,
  briefcase: Briefcase,
  gift: Gift,
  refresh: RefreshCcw,
};

export default function CategoryIcon({ name = 'tag', size = 18, color }) {
  const Icon = ICON_MAP[name] || Tag;
  return <Icon size={size} style={color ? { color } : undefined} />;
}
