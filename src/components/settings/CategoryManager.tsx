"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus } from "lucide-react";
import Button from "@/components/ui/Button";
import CategoryIcon from "@/components/ui/CategoryIcon";
import Sheet from "@/components/ui/Sheet";
import MoneyInput from "@/components/ui/MoneyInput";
import { formatVnd, formatVndShort } from "@/lib/money";
import { addCategory, deleteCategory, renameCategory } from "@/app/(app)/cai-dat/actions";
import { ErrorLine, Field, inputCls, useSettingsAction } from "./shared";
import LookPicker from "./LookPicker";
import { categoryLook, formatLook, parseLook, type Glyph, type Pigment } from "@/lib/category-look";

export type SettingsCategory = { id: string; name: string; kind: "expense" | "income"; systemKey: string | null; icon?: string; budget?: number | null };
type Kind = SettingsCategory["kind"];

const TABS: { kind: Kind; label: string }[] = [
  { kind: "expense", label: "Khoản chi" },
  { kind: "income", label: "Khoản thu" },
];

export default function CategoryManager({ categories }: { categories: SettingsCategory[] }) {
  const [kind, setKind] = useState<Kind>("expense");
  const [editing, setEditing] = useState<SettingsCategory | "new" | null>(null);
  const list = categories.filter((c) => c.kind === kind);

  return (
    <div>
      <div role="group" className="mx-6 flex gap-6" aria-label="Loại danh mục">
        {TABS.map((t) => (
          <button
            key={t.kind}
            type="button"
            aria-pressed={kind === t.kind}
            onClick={() => setKind(t.kind)}
            className={`min-h-11 border-b-2 text-[1.0625rem] focus-visible:-outline-offset-2 ${
              kind === t.kind ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <ul className="mx-6 mt-2 border-t border-rule">
        {list.map((c) => (
          <li key={c.id} className="border-b border-rule">
            <button
              type="button"
              onClick={() => setEditing(c)}
              aria-label={`Sửa ${c.name}`}
              className="flex min-h-14 w-full items-center gap-3.5 py-2 text-left hover:bg-accent-wash/50 focus-visible:-outline-offset-2"
            >
              <CategoryIcon id={c.id} systemKey={c.systemKey} icon={c.icon} name={c.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-row">{c.name}</span>
                {(!c.systemKey || c.budget) && (
                  <span className="label block">{[!c.systemKey ? "bạn tự thêm" : null, c.budget ? `ngân sách ${formatVndShort(c.budget)}/tháng` : null].filter(Boolean).join(" · ")}</span>
                )}
              </span>
              <Pencil aria-hidden size={15} strokeWidth={1.25} className="shrink-0 text-muted" />
            </button>
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="flex min-h-14 w-full items-center gap-3.5 py-2 text-left font-mono text-[0.8125rem] font-medium text-accent-text hover:underline focus-visible:-outline-offset-2"
          >
            <Plus aria-hidden size={18} strokeWidth={1.25} className="shrink-0" />
            Thêm danh mục {kind === "expense" ? "chi" : "thu"}
          </button>
        </li>
      </ul>

      {editing === "new" && <AddSheet kind={kind} onClose={() => setEditing(null)} />}
      {editing && editing !== "new" && <EditSheet category={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function AddSheet({ kind, onClose }: { kind: Kind; onClose: () => void }) {
  const id = useId();
  const router = useRouter();
  const [name, setName] = useState("");
  const [look, setLook] = useState<{ glyph: Glyph | null; pigment: Pigment | null }>({ glyph: null, pigment: null });
  const { error, setError, pending, run } = useSettingsAction(() => {
    onClose();
    router.refresh();
  });
  return (
    <Sheet title={kind === "expense" ? "Thêm danh mục chi" : "Thêm danh mục thu"} onClose={onClose} canDismiss={() => !pending}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return setError("Nhập tên danh mục");
          run(() => addCategory(name, kind, formatLook(look.glyph, look.pigment)));
        }}
      >
        <Field label="Tên danh mục" htmlFor={id}>
          <input id={id} autoFocus maxLength={40} value={name} onChange={(e) => { setName(e.target.value); setError(null); }} placeholder="Ví dụ Thú cưng" className={inputCls} />
        </Field>
        <LookPicker glyph={look.glyph} pigment={look.pigment} shown="slate" onChange={(glyph, pigment) => setLook({ glyph, pigment })} />
        <ErrorLine error={error} />
        <div className="mt-2 flex gap-3">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" disabled={pending} className="flex-1">
            {pending ? "Đang lưu…" : "Thêm"}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function EditSheet({ category, onClose }: { category: SettingsCategory; onClose: () => void }) {
  const id = useId();
  const router = useRouter();
  const [name, setName] = useState(category.name);
  const [budget, setBudget] = useState(category.budget ? formatVnd(category.budget).slice(0, -1) : "");
  const [look, setLook] = useState(() => parseLook(category.icon));
  const [armed, setArmed] = useState(false);
  const finish = () => {
    onClose();
    router.refresh();
  };
  const save = useSettingsAction(finish);
  const del = useSettingsAction(finish);
  const error = save.error ?? del.error;
  const pending = save.pending || del.pending;

  return (
    <Sheet title="Sửa danh mục" onClose={onClose} canDismiss={() => !pending}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          del.setError(null);
          if (!name.trim()) return save.setError("Nhập tên danh mục");
          save.run(() => renameCategory(category.id, name, category.kind === "expense" ? budget : undefined, formatLook(look.glyph, look.pigment)));
        }}
      >
        <Field
          label="Tên danh mục"
          htmlFor={id}
          hint={category.systemKey ? "Danh mục có sẵn không xoá được." : undefined}
        >
          <input id={id} maxLength={40} value={name} onChange={(e) => { setName(e.target.value); save.setError(null); }} className={inputCls} />
        </Field>
        <LookPicker
          glyph={look.glyph}
          pigment={look.pigment}
          shown={categoryLook({ id: category.id, systemKey: category.systemKey }).pigment}
          fallbackGlyph={categoryLook({ systemKey: category.systemKey }).glyph}
          onChange={(glyph, pigment) => setLook({ glyph, pigment })}
        />
        {category.kind === "expense" && (
          <Field label="Ngân sách/tháng" htmlFor={`${id}-b`} hint="Để trống nếu không cần. Gần chạm hoặc vượt thì Trang chính nhắc.">
            <MoneyInput id={`${id}-b`} placeholder="Không có" value={budget} onValueChange={(v) => { setBudget(v); save.setError(null); }} className={`${inputCls} num`} />
          </Field>
        )}
        <ErrorLine error={error} />
        <div className="mt-2 flex gap-3">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Huỷ
          </Button>
          <Button type="submit" disabled={pending} className="flex-1">
            {save.pending ? "Đang lưu…" : "Lưu"}
          </Button>
        </div>
        {!category.systemKey && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              save.setError(null);
              if (!armed) return setArmed(true);
              del.run(async () => {
                const res = await deleteCategory(category.id);
                if (!res.ok) setArmed(false);
                return res;
              });
            }}
            className="press mt-3 min-h-12 w-full rounded-tag border border-accent font-mono text-[0.875rem] font-medium text-accent-text hover:bg-accent-wash disabled:opacity-60"
          >
            {del.pending ? "Đang xoá…" : armed ? "Bấm lần nữa để xoá danh mục này" : "Xoá danh mục"}
          </button>
        )}
      </form>
    </Sheet>
  );
}
