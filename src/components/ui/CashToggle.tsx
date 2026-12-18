"use client";

/** The "Tiền đi qua tài khoản" box: on, the entry's principal moves the account balance. */
export default function CashToggle({ checked, onChange, id }: { checked: boolean; onChange: (v: boolean) => void; id: string }) {
  return (
    <label htmlFor={id} className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 text-body text-ink">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-5 shrink-0 accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
      />
      Tiền đi qua tài khoản
    </label>
  );
}
