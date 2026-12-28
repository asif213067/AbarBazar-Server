import type { SeedListingSpec } from "../types.js";
import { pexelsImage } from "./pexels.js";

export const NEW_REJECTED_LISTINGS: SeedListingSpec[] = [
  {
    key: "rejected_exercise_bike",
    title: "Commercial Spin Exercise Bike (Belt Drive)",
    description:
      "Heavy-duty indoor spin bike with adjustable saddle, handlebar and resistance knob. Smooth belt drive and stable steel frame, suitable for home or small studio use.",
    imageUrl: pexelsImage(35567443),
    price: 18500,
    categorySlug: "sports-fitness",
    condition: "used",
    location: "CDA Avenue, Chattogram",
    sellerKey: "seller_sajid",
    status: "rejected",
    isFeatured: false,
    views: 0,
    listedDaysAgo: 4,
    rejectionReason:
      "The photo shows several gym bikes and does not clearly identify the actual unit being sold. Please upload close-up photos of your bike's frame, flywheel, and serial badge.",
  },
  {
    key: "rejected_racket",
    title: "Carbon-Frame Badminton Racket (4U, Strung)",
    description:
      "Lightweight 4U carbon-frame badminton racket strung at 26 lbs with a fresh overgrip. Used for a few club sessions and stored in a full-length cover.",
    imageUrl: pexelsImage(12887090),
    price: 3200,
    categorySlug: "sports-fitness",
    condition: "like-new",
    location: "CDA Avenue, Chattogram",
    sellerKey: "seller_sajid",
    status: "rejected",
    isFeatured: false,
    views: 0,
    listedDaysAgo: 3,
    rejectionReason:
      "The listing does not show a close-up of the frame or shaft code. Please re-upload clear photos of the actual racket and any paint chips.",
  },
];
