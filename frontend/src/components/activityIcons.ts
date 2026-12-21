/* Icons for My Farm records. Kept apart from FarmPage so Home and the calendar can show them without
   downloading the whole farm page. */
import { Bug, Camera, Droplets, FlaskConical, NotebookPen, Sprout, Wheat, type LucideIcon } from "lucide-react";

import type { ActivityType } from "../lib/farmStore";

export const ACTIVITY_ICONS: Record<ActivityType, LucideIcon> = {
  planting: Sprout,
  irrigation: Droplets,
  fertilizer: FlaskConical,
  disease: Bug,
  photo: Camera,
  harvest: Wheat,
  note: NotebookPen,
};
