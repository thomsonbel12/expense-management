-- 0016: Giữ hộ. Money someone left with you (a friend's card payment, a group fund): you owe it back,
-- but it is not a loan and never earns interest. A held debt is a borrowed one flagged `held`; Sổ nợ
-- lists it under its own tab and leaves it out of "Mình đang nợ".
alter table public.debts
  add column held boolean not null default false,
  add constraint debts_held_plain check (not held or (direction = 'borrowed' and rate_bp = 0 and card_id is null and purchase_transaction_id is null));

-- ============================================================ commit_entry (0010) with held
create or replace function public.commit_entry(p_plan jsonb)
returns uuid[]
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_item jsonb;
  v_event_id uuid;
  v_txn jsonb;
  v_txn_id uuid;
  v_txn_ids uuid[] := '{}';
  v_plain_ids uuid[] := '{}';
  v_ref int;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_plan is null or jsonb_typeof(p_plan) <> 'object' then
    raise exception 'plan must be a JSON object' using errcode = '22023';
  end if;

  -- debts that are a card purchase (purchase_ref) wait until their expense exists, below
  for v_item in select * from jsonb_array_elements(coalesce(p_plan -> 'debts', '[]'::jsonb))
  loop
    continue when v_item ? 'purchase_ref';
    insert into public.debts (user_id, direction, person, principal, rate_bp, start_date, note, card_id, cash, held)
    values (
      v_uid,
      v_item ->> 'direction',
      btrim(v_item ->> 'person'),
      (v_item ->> 'principal')::bigint,
      coalesce((v_item ->> 'rate_bp')::int, 0),
      (v_item ->> 'start_date')::date,
      coalesce(v_item ->> 'note', ''),
      (v_item ->> 'card_id')::uuid,
      coalesce((v_item ->> 'cash')::boolean, false),
      coalesce((v_item ->> 'held')::boolean, false)
    );
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(p_plan -> 'debtEvents', '[]'::jsonb))
  loop
    insert into public.debt_events
      (user_id, debt_id, kind, on_date, amount, interest_part, principal_part, note, cash)
    values (
      v_uid,
      (v_item ->> 'debt_id')::uuid,
      v_item ->> 'kind',
      (v_item ->> 'on_date')::date,
      (v_item ->> 'amount')::bigint,
      (v_item ->> 'interest_part')::bigint,
      (v_item ->> 'principal_part')::bigint,
      coalesce(v_item ->> 'note', ''),
      coalesce((v_item ->> 'cash')::boolean, false)
    )
    returning id into v_event_id;

    v_txn := v_item -> 'interest_transaction';
    if v_txn is not null and jsonb_typeof(v_txn) = 'object' then
      insert into public.transactions
        (user_id, kind, category_id, amount, occurred_on, note, source, debt_event_id, off_balance)
      values (
        v_uid,
        v_txn ->> 'kind',
        (v_txn ->> 'category_id')::uuid,
        (v_txn ->> 'amount')::bigint,
        (v_txn ->> 'occurred_on')::date,
        coalesce(v_txn ->> 'note', ''),
        'debt',
        v_event_id,
        coalesce((v_txn ->> 'off_balance')::boolean, false)
      )
      returning id into v_txn_id;
      v_txn_ids := v_txn_ids || v_txn_id;
    end if;
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(p_plan -> 'transactions', '[]'::jsonb))
  loop
    if v_item ->> 'source' = 'debt' then
      raise exception 'debt transactions come only from debt events' using errcode = '22023';
    end if;
    insert into public.transactions
      (user_id, kind, category_id, amount, occurred_on, note, receipt_path, source, recurring_item_id)
    values (
      v_uid,
      v_item ->> 'kind',
      (v_item ->> 'category_id')::uuid,
      (v_item ->> 'amount')::bigint,
      (v_item ->> 'occurred_on')::date,
      coalesce(v_item ->> 'note', ''),
      v_item ->> 'receipt_path',
      v_item ->> 'source',
      (v_item ->> 'recurring_item_id')::uuid
    )
    returning id into v_txn_id;
    v_txn_ids := v_txn_ids || v_txn_id;
    v_plain_ids := v_plain_ids || v_txn_id;
  end loop;

  -- card purchases: purchase_ref is the 0-based index of their expense in "transactions"
  for v_item in select * from jsonb_array_elements(coalesce(p_plan -> 'debts', '[]'::jsonb))
  loop
    continue when not (v_item ? 'purchase_ref');
    v_ref := (v_item ->> 'purchase_ref')::int;
    if v_ref is null or v_ref < 0 or v_ref >= coalesce(array_length(v_plain_ids, 1), 0) then
      raise exception 'purchase_ref % has no transaction', v_item ->> 'purchase_ref' using errcode = '22023';
    end if;
    insert into public.debts
      (user_id, direction, person, principal, rate_bp, start_date, note, card_id, purchase_transaction_id)
    values (
      v_uid,
      v_item ->> 'direction',
      btrim(v_item ->> 'person'),
      (v_item ->> 'principal')::bigint,
      coalesce((v_item ->> 'rate_bp')::int, 0),
      (v_item ->> 'start_date')::date,
      coalesce(v_item ->> 'note', ''),
      (v_item ->> 'card_id')::uuid,
      v_plain_ids[v_ref + 1]
    );
  end loop;

  return v_txn_ids;
end;
$$;
