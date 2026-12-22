"use client";

import * as React from "react";

import { Input } from "@/components/ui/input";
import { sanitizePhoneInput } from "@/lib/phone-digits";

type PhoneInputProps = Omit<
  React.ComponentProps<typeof Input>,
  "type" | "inputMode" | "onChange"
> & {
  onValueChange?: (value: string) => void;
  onChange?: React.ChangeEventHandler<HTMLInputElement>;
};

export function PhoneInput({
  onValueChange,
  onChange,
  value,
  ...props
}: PhoneInputProps) {
  return (
    <Input
      {...props}
      type="tel"
      inputMode="numeric"
      autoComplete={props.autoComplete ?? "tel"}
      dir="ltr"
      value={typeof value === "string" ? sanitizePhoneInput(value) : value}
      onChange={(event) => {
        const next = sanitizePhoneInput(event.target.value);
        event.target.value = next;
        onValueChange?.(next);
        onChange?.(event);
      }}
    />
  );
}
