/**
 * Iraqi vehicle plates — General Traffic Directorate references.
 * New unified format uses two-digit governorate codes.
 * Legacy format writes the governorate Arabic name.
 *
 * Najaf: issued plates use 28 (2022 table listed 30).
 * Wasit: use 29 (2022 table listed 31; secondary sources disagree).
 */

export type IraqiPlateStyle = "new" | "old";

export interface IraqGovernorate {
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface IraqiPlateParts {
  style: IraqiPlateStyle;
  governorateCode: string;
  governorateNameAr: string;
  letter: string;
  serial: string;
}

export const IRAQ_GOVERNORATES: readonly IraqGovernorate[] = [
  { code: "11", nameAr: "بغداد", nameEn: "Baghdad" },
  { code: "12", nameAr: "نينوى", nameEn: "Nineveh" },
  { code: "13", nameAr: "ميسان", nameEn: "Maysan" },
  { code: "14", nameAr: "البصرة", nameEn: "Basra" },
  { code: "15", nameAr: "الأنبار", nameEn: "Anbar" },
  { code: "16", nameAr: "القادسية", nameEn: "Qadisiyah" },
  { code: "17", nameAr: "المثنى", nameEn: "Muthanna" },
  { code: "18", nameAr: "بابل", nameEn: "Babil" },
  { code: "19", nameAr: "كربلاء", nameEn: "Karbala" },
  { code: "20", nameAr: "ديالى", nameEn: "Diyala" },
  { code: "21", nameAr: "السليمانية", nameEn: "Sulaymaniyah" },
  { code: "22", nameAr: "أربيل", nameEn: "Erbil" },
  { code: "23", nameAr: "حلبجة", nameEn: "Halabja" },
  { code: "24", nameAr: "دهوك", nameEn: "Duhok" },
  { code: "25", nameAr: "كركوك", nameEn: "Kirkuk" },
  { code: "26", nameAr: "صلاح الدين", nameEn: "Saladin" },
  { code: "27", nameAr: "ذي قار", nameEn: "Dhi Qar" },
  { code: "28", nameAr: "النجف", nameEn: "Najaf" },
  { code: "29", nameAr: "واسط", nameEn: "Wasit" },
] as const;

/** Latin series letters used on unified plates; I excluded per KRG guidance. */
export const IRAQ_PLATE_LETTERS = [
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
  "J",
  "K",
  "L",
  "M",
  "N",
  "O",
  "P",
  "Q",
  "R",
  "S",
  "T",
  "U",
  "V",
  "W",
  "X",
  "Y",
  "Z",
] as const;

const CODE_BY_NAME = new Map(
  IRAQ_GOVERNORATES.map((g) => [g.nameAr, g] as const),
);
const GOV_BY_CODE = new Map(
  IRAQ_GOVERNORATES.map((g) => [g.code, g] as const),
);

const LETTER_SET = new Set<string>(IRAQ_PLATE_LETTERS);

export function getGovernorateByCode(code: string): IraqGovernorate | undefined {
  return GOV_BY_CODE.get(code.trim());
}

export function getGovernorateByNameAr(
  nameAr: string,
): IraqGovernorate | undefined {
  return CODE_BY_NAME.get(nameAr.trim());
}

function normalizeLetter(raw: string): string | null {
  const letter = raw.trim().toUpperCase();
  if (!LETTER_SET.has(letter)) return null;
  return letter;
}

function normalizeSerial(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  const n = Number(digits);
  if (!Number.isInteger(n) || n < 1 || n > 99999) return null;
  return String(n);
}

export function buildIraqiPlate(parts: {
  style: IraqiPlateStyle;
  governorateCode?: string;
  governorateNameAr?: string;
  letter: string;
  serial: string;
}): string | null {
  const letter = normalizeLetter(parts.letter);
  const serial = normalizeSerial(parts.serial);
  if (!letter || !serial) return null;

  if (parts.style === "new") {
    const gov = getGovernorateByCode(parts.governorateCode || "");
    if (!gov) return null;
    return `${gov.code}-${letter}-${serial}`;
  }

  const byName = getGovernorateByNameAr(parts.governorateNameAr || "");
  const byCode = getGovernorateByCode(parts.governorateCode || "");
  const gov = byName || byCode;
  if (!gov) return null;
  return `${gov.nameAr}-${letter}-${serial}`;
}

/**
 * Normalize separators for matching while keeping spaces inside Arabic
 * governorate names (e.g. صلاح الدين, ذي قار).
 */
export function canonicalizePlateQuery(raw: string): string {
  return raw
    .trim()
    .replace(/[_\u0640]+/g, " ")
    .replace(/\s*-\s*/g, "-")
    .replace(/\s+/g, " ")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .replace(/[A-Za-z]/g, (ch) => ch.toUpperCase());
}

/**
 * Normalize free-form or structured Iraqi plate input into storage form.
 * Accepts already-stored values and loose user typing like "11 A 12345".
 */
export function normalizeIraqiPlate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const parsed = parseIraqiPlate(trimmed);
  if (parsed) {
    return buildIraqiPlate({
      style: parsed.style,
      governorateCode: parsed.governorateCode,
      governorateNameAr: parsed.governorateNameAr,
      letter: parsed.letter,
      serial: parsed.serial,
    });
  }

  // Loose: "11 A 12345" / "بغداد A 12345" / "11A12345"
  const compact = canonicalizePlateQuery(trimmed);
  const spaced = compact.replace(/\s+/g, " ");
  const codeSpaced = spaced.match(/^(\d{2})\s+([A-Za-z])\s+(\d{1,5})$/);
  if (codeSpaced) {
    return buildIraqiPlate({
      style: "new",
      governorateCode: codeSpaced[1],
      letter: codeSpaced[2],
      serial: codeSpaced[3],
    });
  }

  const codeMatch = compact.match(/^(\d{2})-?([A-Za-z])-?(\d{1,5})$/);
  if (codeMatch) {
    return buildIraqiPlate({
      style: "new",
      governorateCode: codeMatch[1],
      letter: codeMatch[2],
      serial: codeMatch[3],
    });
  }

  const nameSpaced = spaced.match(/^(.+?)\s+([A-Za-z])\s+(\d{1,5})$/);
  if (nameSpaced && getGovernorateByNameAr(nameSpaced[1].trim())) {
    return buildIraqiPlate({
      style: "old",
      governorateNameAr: nameSpaced[1].trim(),
      letter: nameSpaced[2],
      serial: nameSpaced[3],
    });
  }

  const nameMatch = compact.match(/^(.+?)-([A-Za-z])-(\d{1,5})$/);
  if (nameMatch && getGovernorateByNameAr(nameMatch[1].trim())) {
    return buildIraqiPlate({
      style: "old",
      governorateNameAr: nameMatch[1].trim(),
      letter: nameMatch[2],
      serial: nameMatch[3],
    });
  }

  return null;
}

export function parseIraqiPlate(stored: string): IraqiPlateParts | null {
  const value = canonicalizePlateQuery(stored);
  if (!value) return null;

  // Prefer end-anchored parse so names with spaces stay intact.
  const dashed = value.match(/^(.+)-([A-Za-z])-(\d{1,5})$/);
  if (dashed) {
    const letter = normalizeLetter(dashed[2]);
    const serial = normalizeSerial(dashed[3]);
    const region = dashed[1].trim();
    if (letter && serial) {
      const byCode = getGovernorateByCode(region);
      if (byCode) {
        return {
          style: "new",
          governorateCode: byCode.code,
          governorateNameAr: byCode.nameAr,
          letter,
          serial,
        };
      }
      const byName = getGovernorateByNameAr(region);
      if (byName) {
        return {
          style: "old",
          governorateCode: byName.code,
          governorateNameAr: byName.nameAr,
          letter,
          serial,
        };
      }
    }
  }

  const spaced = value.match(/^(.+)\s+([A-Za-z])\s+(\d{1,5})$/);
  if (spaced) {
    const letter = normalizeLetter(spaced[2]);
    const serial = normalizeSerial(spaced[3]);
    const region = spaced[1].trim();
    if (letter && serial) {
      const byCode = getGovernorateByCode(region);
      if (byCode) {
        return {
          style: "new",
          governorateCode: byCode.code,
          governorateNameAr: byCode.nameAr,
          letter,
          serial,
        };
      }
      const byName = getGovernorateByNameAr(region);
      if (byName) {
        return {
          style: "old",
          governorateCode: byName.code,
          governorateNameAr: byName.nameAr,
          letter,
          serial,
        };
      }
    }
  }

  const glued = value.replace(/\s+/g, "").match(/^(\d{2})([A-Za-z])(\d{1,5})$/);
  if (glued) {
    const gov = getGovernorateByCode(glued[1]);
    const letter = normalizeLetter(glued[2]);
    const serial = normalizeSerial(glued[3]);
    if (!gov || !letter || !serial) return null;
    return {
      style: "new",
      governorateCode: gov.code,
      governorateNameAr: gov.nameAr,
      letter,
      serial,
    };
  }

  return null;
}

export function isValidIraqiPlate(stored: string): boolean {
  return normalizeIraqiPlate(stored) !== null;
}

export function formatIraqiPlateDisplay(
  stored: string,
  locale: "ar" | "en" = "ar",
): string {
  const parsed = parseIraqiPlate(stored);
  if (!parsed) return stored.trim();

  const gov =
    locale === "en"
      ? getGovernorateByCode(parsed.governorateCode)?.nameEn ||
        parsed.governorateNameAr
      : parsed.governorateNameAr;

  if (parsed.style === "new") {
    return `${parsed.governorateCode} ${parsed.letter} ${parsed.serial} — ${gov}`;
  }

  return `${parsed.governorateNameAr} ${parsed.letter} ${parsed.serial}`;
}

/** Compare two plate strings after Iraqi normalization when possible. */
export function platesMatch(a: string, b: string): boolean {
  const na = normalizeIraqiPlate(a) || canonicalizePlateQuery(a);
  const nb = normalizeIraqiPlate(b) || canonicalizePlateQuery(b);
  return na.toLowerCase() === nb.toLowerCase();
}

export function isIraqCountry(countryCode?: string | null): boolean {
  return (countryCode || "IQ").toUpperCase() === "IQ";
}
