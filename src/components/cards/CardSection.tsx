"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import Money from "@/components/ui/Money";
import CardSheet from "./CardSheet";
import type { CardSummary } from "@/lib/cards";

const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** "Thẻ & trả sau" in Sổ nợ: one ruled row per card, what is owed and the next due date. */
export default function CardSection({ cards }: { cards: CardSummary[] }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);

  return (
    <section aria-labelledby="cards-title" className="mt-6">
      <div className="mx-6 flex items-center justify-between border-b border-rule pb-1">
        <h2 id="cards-title" className="text-section">
          Thẻ & trả sau
        </h2>
        {cards.length > 0 && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="label -mr-2 min-h-11 px-2 text-accent-text underline decoration-1 underline-offset-4"
          >
            Thêm thẻ
          </button>
        )}
      </div>
      {cards.length === 0 ? (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="label mx-4 mt-1 min-h-11 px-2 text-accent-text underline decoration-1 underline-offset-4"
        >
          Thêm thẻ tín dụng hoặc ví trả sau
        </button>
      ) : (
        <ul>
          {cards.map((c) => (
            <li
              key={c.id}
              className="relative after:absolute after:bottom-0 after:left-6 after:right-6 after:h-px after:bg-rule last:after:hidden"
            >
              <Link
                href={`/so-no/the/${c.id}`}
                className="press-soft flex min-h-16 items-center gap-3 px-6 py-3 hover:bg-accent-wash/60 focus-visible:-outline-offset-2"
              >
                <span className="min-w-0 flex-1 truncate text-row text-ink">{c.name}</span>
                {c.owed > 0 ? <Money amount={c.owed} kind="debt" /> : <span className="label">hết nợ</span>}
                {c.nextDue && <span className="label min-w-[4.5rem] shrink-0 whitespace-nowrap text-right">hạn {dm(c.nextDue)}</span>}
                <ChevronRight aria-hidden size={16} strokeWidth={1.25} className="-mr-1 shrink-0 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <CardSheet
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            router.refresh();
          }}
        />
      )}
    </section>
  );
}
