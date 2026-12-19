"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import ConfirmCard, { type CardOption, type CategoryOption } from "@/components/ConfirmCard";
import { useAction } from "@/components/DebtActions";
import { deleteCard } from "@/app/(app)/so-no/the/actions";
import { cardPhrase, type Card } from "@/lib/cards";
import CardSheet from "./CardSheet";
import PayCardSheet, { AddItemSheet } from "./PayCardSheet";

type Open = "pay" | "add" | "fee" | "edit" | null;

/** The card page's buttons: Trả thẻ, Ghi lãi / phí, Sửa thẻ, Xoá thẻ (only once nothing is owed). */
export default function CardActions({
  card,
  owed,
  today,
  categories,
  cards,
  feeCategoryName,
}: {
  card: Card;
  owed: number;
  today: string;
  categories: CategoryOption[];
  cards: CardOption[];
  /** name of the "Lãi đi vay" category, preselected for Ghi lãi / phí */
  feeCategoryName: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Open>(null);
  const [armed, setArmed] = useState(false);
  const done = () => {
    setOpen(null);
    router.refresh();
  };
  const del = useAction(() => router.replace("/so-no"));

  return (
    <div className="mx-6 mt-6">
      <div className="space-y-3">
        {owed > 0 && (
          <Button onClick={() => setOpen("pay")} fullWidth>
            Trả thẻ
          </Button>
        )}
        <Button variant="secondary" onClick={() => setOpen("add")} fullWidth>
          Thêm món nợ
        </Button>
        <Button variant="secondary" onClick={() => setOpen("fee")} fullWidth>
          Ghi lãi / phí
        </Button>
      </div>
      <div className="-ml-2 mt-4 flex flex-wrap gap-x-4">
        <button
          type="button"
          onClick={() => setOpen("edit")}
          className="label min-h-11 px-2 text-accent-text underline decoration-1 underline-offset-4"
        >
          Sửa thẻ
        </button>
        <button
          type="button"
          disabled={del.pending}
          onClick={() => (armed ? del.run(() => deleteCard(card.id)) : setArmed(true))}
          className="label min-h-11 px-2 text-accent-text underline decoration-1 underline-offset-4 disabled:opacity-60"
        >
          {armed ? "Bấm lần nữa để xoá thẻ" : "Xoá thẻ"}
        </button>
      </div>
      {del.error && (
        <p role="alert" className="mt-2 text-body text-accent-text">
          {del.error}
        </p>
      )}

      {open === "pay" && <PayCardSheet card={{ id: card.id, name: card.name, owed }} today={today} onClose={() => setOpen(null)} onDone={done} />}
      {open === "add" && <AddItemSheet card={{ id: card.id, name: card.name }} today={today} onClose={() => setOpen(null)} onDone={done} />}
      {open === "edit" && <CardSheet card={card} onClose={() => setOpen(null)} onDone={done} />}
      {open === "fee" && (
        <ConfirmCard
          request={{
            mode: "create",
            source: "manual",
            cardId: card.id,
            entry: {
              type: "transaction",
              kind: "expense",
              amount: null,
              categoryName: feeCategoryName,
              person: null,
              direction: null,
              monthlyRatePercent: null,
              date: today,
              note: `Lãi / phí ${cardPhrase(card.name)}`,
              merchant: null,
              question: null,
              uncertainFields: [],
            },
          }}
          categories={categories}
          cards={cards}
          today={today}
          onClose={(result) => {
            setOpen(null);
            if (result.saved) router.refresh();
          }}
        />
      )}
    </div>
  );
}
