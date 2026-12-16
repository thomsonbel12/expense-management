"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import { saveBudget } from "@/app/(app)/cai-dat/actions";
import { formatVnd, parseVndAmount } from "@/lib/money";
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
    <form onSubmit={submit} noValidate className="mx-4 rounded-card bg-card px-4 pb-3 pt-4">
      <label htmlFor={id} className="mb-1.5 block text-caption font-medium text-muted">
        Số tiền tối đa muốn chi mỗi tháng
      </label>
      <div className="flex gap-3">
        <input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          placeholder="Ví dụ 8tr"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
            setSaved(false);
          }}
          className={`${inputCls} text-row font-semibold tabular-nums`}
        />
        <Button type="submit" disabled={pending} className="shrink-0">
          {pending ? "Đang lưu…" : "Lưu"}
        </Button>
      </div>
      <p className="mt-1.5 text-caption text-muted" aria-live="polite">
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
