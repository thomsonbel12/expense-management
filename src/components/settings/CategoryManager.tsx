"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus } from "lucide-react";
import Button from "@/components/ui/Button";
import CategoryIcon from "@/components/ui/CategoryIcon";
import Sheet from "@/components/ui/Sheet";
import { addCategory, deleteCategory, renameCategory } from "@/app/(app)/cai-dat/actions";
import { ErrorLine, Field, inputCls, useSettingsAction } from "./shared";

export type SettingsCategory = { id: string; name: string; kind: "expense" | "income"; systemKey: string | null };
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
      <div role="group" className="mx-4 flex gap-2" aria-label="Loại danh mục">
        {TABS.map((t) => (
          <button
            key={t.kind}
            type="button"
            aria-pressed={kind === t.kind}
            onClick={() => setKind(t.kind)}
            className={`press min-h-11 rounded-full px-4 text-body font-semibold ${
              kind === t.kind ? "bg-tim-soft text-tim-text" : "text-muted hover:bg-card"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <ul className="mt-3 border-t border-line">
        {list.map((c) => (
          <li key={c.id} className="border-b border-line">
            <button
              type="button"
              onClick={() => setEditing(c)}
              aria-label={c.systemKey ? `Đổi tên ${c.name}` : `Sửa ${c.name}`}
              className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-tim-soft"
            >
              <CategoryIcon systemKey={c.systemKey} name={c.name} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-row font-medium">{c.name}</span>
                {!c.systemKey && <span className="block text-caption text-muted">Bạn tự thêm</span>}
              </span>
              <Pencil aria-hidden size={18} className="shrink-0 text-muted" />
            </button>
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left font-semibold text-tim-text hover:bg-tim-soft"
          >
            <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full border border-dashed border-tim-text">
              <Plus size={20} strokeWidth={1.75} />
            </span>
            <span className="text-row">Thêm danh mục {kind === "expense" ? "chi" : "thu"}</span>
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
          run(() => addCategory(name, kind));
        }}
      >
        <Field label="Tên danh mục" htmlFor={id}>
          <input id={id} autoFocus maxLength={40} value={name} onChange={(e) => { setName(e.target.value); setError(null); }} placeholder="Ví dụ Thú cưng" className={inputCls} />
        </Field>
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
    <Sheet title={category.systemKey ? "Đổi tên danh mục" : "Sửa danh mục"} onClose={onClose} canDismiss={() => !pending}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          del.setError(null);
          if (!name.trim()) return save.setError("Nhập tên danh mục");
          save.run(() => renameCategory(category.id, name));
        }}
      >
        <Field
          label="Tên danh mục"
          htmlFor={id}
          hint={category.systemKey ? "Danh mục có sẵn chỉ đổi tên được." : undefined}
        >
          <input id={id} maxLength={40} value={name} onChange={(e) => { setName(e.target.value); save.setError(null); }} className={inputCls} />
        </Field>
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
            className="mt-3 min-h-11 w-full rounded-control bg-card px-3 text-body font-semibold text-ra-warn hover:bg-ra-warn/10 disabled:opacity-60"
          >
            {del.pending ? "Đang xoá…" : armed ? "Bấm lần nữa để xoá danh mục này" : "Xoá danh mục"}
          </button>
        )}
      </form>
    </Sheet>
  );
}
