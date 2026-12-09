"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTranslation } from "@/lib/i18n";
import {
  IRAQ_GOVERNORATES,
  IRAQ_PLATE_LETTERS,
  buildIraqiPlate,
  formatIraqiPlateDisplay,
  parseIraqiPlate,
  type IraqiPlateStyle,
} from "@/lib/iraqi-plates";
import { cn } from "@/lib/utils";

type IraqiPlateInputProps = {
  value: string;
  onChange: (next: string) => void;
  /** When false, renders a plain text input (non-Iraq tenants). */
  enabled?: boolean;
  id?: string;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
};

function emitPlate(
  style: IraqiPlateStyle,
  governorateCode: string,
  letter: string,
  serial: string,
): string {
  if (!governorateCode || !letter || !serial.trim()) {
    const bits = [
      style === "new" ? governorateCode : undefined,
      style === "old"
        ? IRAQ_GOVERNORATES.find((g) => g.code === governorateCode)?.nameAr
        : undefined,
      letter || undefined,
      serial.replace(/\D/g, "") || undefined,
    ].filter(Boolean);
    return bits.join("-");
  }

  return (
    buildIraqiPlate({
      style,
      governorateCode,
      letter,
      serial,
    }) || ""
  );
}

export function IraqiPlateInput({
  value,
  onChange,
  enabled = true,
  id,
  className,
  placeholder,
  disabled,
}: IraqiPlateInputProps) {
  const { t, locale } = useTranslation();
  const plateT = t.plate;

  const parsed = React.useMemo(() => parseIraqiPlate(value), [value]);

  const [style, setStyle] = React.useState<IraqiPlateStyle>(
    parsed?.style ?? "new",
  );
  const [governorateCode, setGovernorateCode] = React.useState(
    parsed?.governorateCode ?? "",
  );
  const [letter, setLetter] = React.useState(parsed?.letter ?? "");
  const [serial, setSerial] = React.useState(parsed?.serial ?? "");
  const lastEmitted = React.useRef(value);

  React.useEffect(() => {
    if (value === lastEmitted.current) return;
    const next = parseIraqiPlate(value);
    if (next) {
      setStyle(next.style);
      setGovernorateCode(next.governorateCode);
      setLetter(next.letter);
      setSerial(next.serial);
    } else if (!value.trim()) {
      setGovernorateCode("");
      setLetter("");
      setSerial("");
    }
  }, [value]);

  const push = React.useCallback(
    (
      nextStyle: IraqiPlateStyle,
      nextGov: string,
      nextLetter: string,
      nextSerial: string,
    ) => {
      const composed = emitPlate(nextStyle, nextGov, nextLetter, nextSerial);
      lastEmitted.current = composed;
      onChange(composed);
    },
    [onChange],
  );

  if (!enabled) {
    return (
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        dir="ltr"
        className={className}
      />
    );
  }

  const unparsedLegacy = Boolean(value.trim()) && !parsed;

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex gap-1 rounded-md border p-1">
        <Button
          type="button"
          size="sm"
          variant={style === "new" ? "default" : "ghost"}
          className="flex-1"
          disabled={disabled}
          onClick={() => {
            setStyle("new");
            push("new", governorateCode, letter, serial);
          }}
        >
          {plateT.styleNew}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={style === "old" ? "default" : "ghost"}
          className="flex-1"
          disabled={disabled}
          onClick={() => {
            setStyle("old");
            push("old", governorateCode, letter, serial);
          }}
        >
          {plateT.styleOld}
        </Button>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-1">
          <Label className="text-xs text-muted-foreground">
            {plateT.governorate}
          </Label>
          <Select
            value={governorateCode || undefined}
            disabled={disabled}
            onValueChange={(code) => {
              setGovernorateCode(code);
              push(style, code, letter, serial);
            }}
          >
            <SelectTrigger className="w-full" size="default">
              <SelectValue placeholder={plateT.selectGovernorate} />
            </SelectTrigger>
            <SelectContent>
              {IRAQ_GOVERNORATES.map((g) => (
                <SelectItem key={g.code} value={g.code}>
                  {style === "new"
                    ? `${g.code} — ${locale === "ar" ? g.nameAr : g.nameEn}`
                    : locale === "ar"
                      ? g.nameAr
                      : `${g.nameEn} (${g.code})`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">
            {plateT.letter}
          </Label>
          <Select
            value={letter || undefined}
            disabled={disabled}
            onValueChange={(nextLetter) => {
              setLetter(nextLetter);
              push(style, governorateCode, nextLetter, serial);
            }}
          >
            <SelectTrigger className="w-full" dir="ltr">
              <SelectValue placeholder="A" />
            </SelectTrigger>
            <SelectContent>
              {IRAQ_PLATE_LETTERS.map((l) => (
                <SelectItem key={l} value={l} dir="ltr">
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">
            {plateT.serial}
          </Label>
          <Input
            id={id}
            dir="ltr"
            inputMode="numeric"
            maxLength={5}
            disabled={disabled}
            value={serial}
            placeholder="12345"
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, "").slice(0, 5);
              setSerial(digits);
              push(style, governorateCode, letter, digits);
            }}
          />
        </div>
      </div>

      {unparsedLegacy ? (
        <p className="text-xs text-muted-foreground">
          {plateT.legacyHint}: <span dir="ltr">{value}</span>
        </p>
      ) : null}
    </div>
  );
}

/** Compact read-only display helper for lists. */
export function IraqiPlateText({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const { locale } = useTranslation();
  const parsed = parseIraqiPlate(value);
  const text = parsed
    ? formatIraqiPlateDisplay(value, locale === "ar" ? "ar" : "en")
    : value;

  return (
    <span dir="ltr" className={className}>
      {text}
    </span>
  );
}
