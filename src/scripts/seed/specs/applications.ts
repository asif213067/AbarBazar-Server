import type { SeedSellerApplicationSpec } from "../types.js";

export const APPROVED_APPLICATION_SPECS: SeedSellerApplicationSpec[] = [
  {
    key: "seller_rahim:approved",
    userKey: "seller_rahim",
    businessName: "Dhaka Gadget Hub",
    businessDescription:
      "Verified pre-owned laptops, smartphones, and electronics in Mirpur, Dhaka.",
    nidOrDocument: "NID-DHAKA-199412301",
    status: "approved",
    submittedDaysAgo: 46,
    reviewedDaysAgo: 45,
  },
  {
    key: "seller_farhana:approved",
    userKey: "seller_farhana",
    businessName: "Chattogram Home & Craft",
    businessDescription:
      "Quality second-hand furniture, books, and home essentials from Chattogram.",
    nidOrDocument: "NID-CTG-199645202",
    status: "approved",
    submittedDaysAgo: 41,
    reviewedDaysAgo: 40,
  },
  {
    key: "seller_nabila:approved",
    userKey: "seller_nabila",
    businessName: "Gulshan Tech & Lifestyle",
    businessDescription:
      "Approved seller offering smartphones, laptops, wearables, apparel, and lifestyle essentials in Gulshan, Dhaka.",
    nidOrDocument: "NID-DHAKA-199203104",
    status: "approved",
    submittedDaysAgo: 25,
    reviewedDaysAgo: 24,
  },
  {
    key: "seller_sajid:approved",
    userKey: "seller_sajid",
    businessName: "Chattogram Sports & Cycle House",
    businessDescription:
      "Approved seller for cricket, badminton, fitness gear, outdoor equipment, and bicycles in Chattogram.",
    nidOrDocument: "NID-CTG-199107205",
    status: "approved",
    submittedDaysAgo: 30,
    reviewedDaysAgo: 29,
  },
];

export const PENDING_APPLICATION_SPECS: Record<
  string,
  SeedSellerApplicationSpec
> = {
  seller_pending: {
    key: "seller_pending:pending",
    userKey: "seller_pending",
    businessName: "Sylhet Everyday Goods",
    businessDescription:
      "Community seller specializing in kitchen appliances and home tools in Sylhet.",
    nidOrDocument: "NID-SYL-199878303",
    status: "pending",
    submittedDaysAgo: 2,
    reviewedDaysAgo: null,
  },
  seller_fallback_pending: {
    key: "seller_fallback_pending:pending",
    userKey: "seller_fallback_pending",
    businessName: "Sylhet Handloom & Home",
    businessDescription:
      "Small-batch handloom, home decor, and pre-loved home essentials from Sylhet.",
    nidOrDocument: "NID-SYL-199903104",
    status: "pending",
    submittedDaysAgo: 2,
    reviewedDaysAgo: null,
  },
};

export function getApplicationSpecs(
  pendingApplicantKey: string
): SeedSellerApplicationSpec[] {
  const pendingSpec = PENDING_APPLICATION_SPECS[pendingApplicantKey];
  if (!pendingSpec) {
    throw new Error(`Missing pending application spec for ${pendingApplicantKey}`);
  }
  return [...APPROVED_APPLICATION_SPECS, pendingSpec];
}
