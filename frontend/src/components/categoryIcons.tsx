import { Building2, HandHeart, HeartHandshake, HeartPulse, Home, Scale, Siren, Users } from 'lucide-react';
import type { ServiceCategory } from '../types';

export const CATEGORY_ICONS: Record<ServiceCategory, React.ReactNode> = {
  HEALTHCARE: <HeartPulse />, LEGAL: <Scale />, COUNSELLING: <HandHeart />, SHELTER: <Home />, CRISIS_CENTRE: <Building2 />,
  SOCIAL_SUPPORT: <Users />, EMERGENCY: <Siren />, GBV_ORGANIZATION: <HeartHandshake />,
};
