/**
 * "Approved · pay the organizer": payments are settled off-site and an admin
 * records them in Admin › Events. No online checkout.
 */
export default function PaymentNote({
  registrationFee,
  paymentInstructions,
}: {
  registrationFee?: number | null;
  paymentInstructions?: string | null;
}) {
  const fee =
    registrationFee != null && registrationFee > 0
      ? `₱${Number(registrationFee).toLocaleString()}`
      : null;
  return (
    <div className="rounded-xl border border-[#687FA3]/20 bg-[#0E1523]/60 px-4 py-3 space-y-1.5">
      <p className="text-[10px] font-black uppercase tracking-widest text-[#687FA3]">
        Approved · pay the organizer
      </p>
      <p className="text-xs text-white/70 leading-relaxed">
        {fee ? `Send ${fee} to the organizer.` : "Settle the entry fee with the organizer."}{" "}
        They&apos;ll mark you as paid.
      </p>
      {paymentInstructions && (
        <p className="text-xs text-white/60 whitespace-pre-wrap leading-relaxed">
          {paymentInstructions}
        </p>
      )}
    </div>
  );
}
