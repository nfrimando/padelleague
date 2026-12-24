"use client";

import { Mail, MessageCircle, Phone } from "lucide-react";

/** "+63" + "9171234567" → "+63 9171234567"; null when either part is missing. */
export function phoneOf(code: string | null | undefined, number: string | null | undefined): string | null {
  const n = number?.trim();
  if (!n) return null;
  const c = code?.trim();
  return c ? `${c} ${n}` : n;
}

/** Digits for wa.me / tel: links. A number without a country code is assumed PH. */
function dialDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (phone.trim().startsWith("+")) return digits;
  return digits.startsWith("0") ? `63${digits.slice(1)}` : digits;
}

/** Looks like a phone number (vs. a free-text contact such as an email or handle). */
function isPhoneLike(value: string): boolean {
  return /^\+?[\d\s()-]{7,}$/.test(value.trim());
}

const linkCls = "inline-flex items-center gap-1 text-slate-300 hover:text-[#00C8DC] focus-visible:text-[#00C8DC] focus-visible:outline-none";

/**
 * Admin-only contact links: phone (Call + WhatsApp) and email.
 * Free text that isn't a phone number (e.g. an applicant's typed contact) is shown as is.
 */
export function ContactLinks({ phone, email, className = "" }: { phone?: string | null; email?: string | null; className?: string }) {
  const p = phone?.trim() || null;
  if (!p && !email) return <span className={`text-[11px] text-slate-500 ${className}`}>No contact details on file</span>;
  const dial = p && isPhoneLike(p) ? dialDigits(p) : null;
  return (
    <span className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${className}`}>
      {p &&
        (dial ? (
          <>
            <a href={`tel:+${dial}`} className={`${linkCls} font-mono`}>
              <Phone className="h-3 w-3" /> {p}
            </a>
            <a href={`https://wa.me/${dial}`} target="_blank" rel="noreferrer" className={linkCls}>
              <MessageCircle className="h-3 w-3" /> WhatsApp
            </a>
          </>
        ) : (
          <span className="text-slate-300">{p}</span>
        ))}
      {email && (
        <a href={`mailto:${email}`} className={`${linkCls} min-w-0 break-all`}>
          <Mail className="h-3 w-3 shrink-0" /> {email}
        </a>
      )}
    </span>
  );
}
