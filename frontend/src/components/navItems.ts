/* Navigation entries shared by the phone bottom bar ("More" sheet) and the desktop top bar. */
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CloudSun,
  FlaskConical,
  History,
  Info,
  Lightbulb,
  ScanLine,
  Sprout,
  Store,
  UserCheck,
  type LucideIcon,
} from "lucide-react";

export interface NavEntry {
  to: string;
  key: string;
  icon: LucideIcon;
}

/** Everything that is not in the bottom bar (Home, My Farm, Scan, Assistant). */
export const MORE_ITEMS: NavEntry[] = [
  { to: "/weather", key: "nav.weather", icon: CloudSun },
  { to: "/guide", key: "nav.guide", icon: Sprout },
  { to: "/calendar", key: "nav.calendar", icon: CalendarDays },
  { to: "/market", key: "nav.market", icon: Store },
  { to: "/experts", key: "nav.experts", icon: UserCheck },
  { to: "/tips", key: "nav.tips", icon: Lightbulb },
  { to: "/history", key: "nav.history", icon: History },
  { to: "/scanner", key: "nav.scanner", icon: ScanLine },
  { to: "/library", key: "nav.library", icon: BookOpen },
  { to: "/dashboard", key: "nav.dashboard", icon: BarChart3 },
  { to: "/field-intelligence", key: "nav.field", icon: FlaskConical },
  { to: "/about", key: "nav.about", icon: Info },
];
