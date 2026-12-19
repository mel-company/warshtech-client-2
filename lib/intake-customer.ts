import type { Invoice } from "@/types";
import { POS_WALK_IN_NAME, POS_WALK_IN_PHONE } from "@/lib/pos-checkout";

/** اسم مؤقت عندما يدخل الاستقبال السيارة بلا بيانات زبون */
export const INTAKE_PLACEHOLDER_NAME = "زبون بدون بيانات";

/** بادئة رقم مؤقت — ليست رقم عراقي حقيقي (الجوال يبدأ بـ 07) */
export const INTAKE_PHONE_PREFIX = "0900";

const POS_PLACEHOLDER_CAR_NUMBER = "POS";

export function newIntakePlaceholderPhone(): string {
  const stamp = `${Date.now()}`.slice(-6);
  const rand = `${Math.floor(Math.random() * 10)}`;
  return `${INTAKE_PHONE_PREFIX}${stamp}${rand}`.slice(0, 11);
}

export function isIntakePlaceholderPhone(phone?: string | null): boolean {
  const digits = (phone ?? "").replace(/\D/g, "");
  return (
    digits.startsWith(INTAKE_PHONE_PREFIX) ||
    digits.startsWith(`964${INTAKE_PHONE_PREFIX.slice(1)}`) ||
    digits.startsWith(INTAKE_PHONE_PREFIX.slice(1))
  );
}

export function isPlaceholderCustomerName(name?: string | null): boolean {
  const value = (name ?? "").trim();
  return (
    !value ||
    value === "—" ||
    value === "-" ||
    value === INTAKE_PLACEHOLDER_NAME ||
    value === "زبون بدون اسم"
  );
}

function isPosWalkIn(customer?: { name?: string; phone?: string } | null) {
  if (!customer) return false;
  if (customer.name === POS_WALK_IN_NAME) return true;
  const digits = (customer.phone ?? "").replace(/\D/g, "");
  const walkDigits = POS_WALK_IN_PHONE.replace(/\D/g, "");
  return digits.endsWith(walkDigits) || digits.includes("999999999");
}

/** فاتورة ورشة ينقصها اسم الزبون أو هاتفه — الكاشير يكملها */
export function invoiceNeedsCustomerInfo(
  invoice: Pick<Invoice, "customer" | "company" | "car">,
): boolean {
  if (invoice.company?.id || invoice.company?.name) return false;
  if (isPosWalkIn(invoice.customer)) return false;
  if (invoice.car?.number === POS_PLACEHOLDER_CAR_NUMBER) return false;
  if (!invoice.customer) return true;
  return (
    isIntakePlaceholderPhone(invoice.customer.phone) ||
    isPlaceholderCustomerName(invoice.customer.name)
  );
}
