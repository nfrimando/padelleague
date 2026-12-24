"use client";

import { useId, useState } from "react";
import { DEFAULT_COUNTRY_CODE, normalizePhone } from "@/lib/membership/apply";
import { HINT, INPUT, LABEL } from "./ui";

/**
 * A phone number with a +63 prefix that accepts "0917…", "917…" or "+63…". Tap the prefix to
 * use another country code.
 */
export default function PhoneField({
  label,
  hint = "The league messages new members on WhatsApp, so use the number you have WhatsApp on.",
  phone,
  countryCode,
  onChange,
}: {
  label: string;
  hint?: string;
  phone: string;
  countryCode: string;
  onChange: (next: { phone: string; countryCode: string }) => void;
}) {
  const id = useId();
  const [editingCode, setEditingCode] = useState(countryCode !== DEFAULT_COUNTRY_CODE);
  const [touched, setTouched] = useState(false);
  const invalid = touched && phone.trim() !== "" && !normalizePhone(phone, countryCode);

  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="flex gap-2">
        {editingCode ? (
          <input
            aria-label="Country code"
            value={countryCode}
            onChange={(e) => {
              const v = e.target.value.replace(/[^\d+]/g, "");
              onChange({ phone, countryCode: v.startsWith("+") ? v : `+${v}` });
            }}
            inputMode="tel"
            className={`${INPUT} w-20 shrink-0 px-3 text-center`}
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditingCode(true)}
            title="Change country code"
            className="shrink-0 rounded-xl border border-[#687FA3]/25 bg-[#0E1523] px-3 text-base text-white transition-colors hover:border-[#687FA3]/60 sm:text-sm cursor-pointer"
          >
            🇵🇭 +63
          </button>
        )}
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={phone}
          onChange={(e) => onChange({ phone: e.target.value, countryCode })}
          onBlur={() => setTouched(true)}
          placeholder="0917 123 4567"
          aria-invalid={invalid}
          className={`${INPUT} flex-1 ${invalid ? "border-red-400/60" : ""}`}
        />
      </div>
      <p className={invalid ? "mt-1.5 text-xs text-red-300" : HINT}>
        {invalid
          ? "That doesn't look like a full number. Example: 0917 123 4567."
          : hint}
      </p>
    </div>
  );
}
