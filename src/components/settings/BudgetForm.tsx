"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import { saveBudget } from "@/app/(app)/cai-dat/actions";
import { formatVnd, parseVndAmount } from "@/lib/money";
import MoneyInput from "@/components/ui/MoneyInput";
import { ErrorLine, inputCls, useSettingsAction } from "./shared";

/** Ngân sách tháng: one amount; an empty box means no budget. */
export default function BudgetForm({ budget }: { budget: number | null }) {
  const id = useId();
  const router = useRouter();
  const shown = (b: number | null) => (b === null ? "" : formatVnd(b).replace("đ", ""));
  const [value, setValue] = useState(shown(budget));
  const [saved, setSaved] = useState(false);
  // a restore (or another tab) can change the stored budget: show the new one
  const [lastBudget, setLastBudget] = useState(budget);
  if (budget !== lastBudget) {
    setLastBudget(budget);
    setValue(shown(budget));
  }
  const { error, setError, pending, run } = useSettingsAction(() => {
    setSaved(true);
    router.refresh();
  });

  const preview = value.trim() === "" ? null : parseVndAmount(value);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaved(false);
    if (value.trim() !== "" && preview === null) return setError("Nhập số tiền, ví dụ 8tr hoặc 8.000.000");
    run(() => saveBudget(value));
  }

  return (
    <form onSubmit={submit} noValidate className="px-6">
      <label htmlFor={id} className="label block">
        Số tiền tối đa muốn chi mỗi tháng
      </label>
      <div className="flex items-end gap-3">
        <MoneyInput
          id={id}
          placeholder="Ví dụ 8tr"
          value={value}
          onValueChange={(v) => {
            setValue(v);
            setError(null);
            setSaved(false);
          }}
          className={`${inputCls} num`}
        />
        <Button type="submit" disabled={pending} className="shrink-0">
          {pending ? "Đang lưu…" : "Lưu"}
        </Button>
      </div>
      <p className="mt-1.5 text-caption italic text-muted" aria-live="polite">
        {saved
          ? "Đã lưu"
          : value.trim() === ""
            ? "Để trống nếu không muốn đặt ngân sách"
            : preview !== null
              ? `Là ${formatVnd(preview)} mỗi tháng`
              : " "}
      </p>
      {error && <ErrorLine error={error} />}
    </form>
  );
}
