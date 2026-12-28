import type { SeedNotificationSpec } from "../types.js";
import { NOTIFICATION_SPECS_PART_1 } from "./notifications-part1.js";
import { NOTIFICATION_SPECS_PART_2 } from "./notifications-part2.js";

export const NOTIFICATION_SPECS: SeedNotificationSpec[] = [
  ...NOTIFICATION_SPECS_PART_1,
  ...NOTIFICATION_SPECS_PART_2,
];
