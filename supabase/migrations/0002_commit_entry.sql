-- Ví Hiểu Ý: commit one confirmed entry atomically.
--
-- Takes the JSON produced by planCommit (src/lib/entries/commit.ts):
--   { "debts":       [{direction, person, principal, rate_bp, start_date, note}],
--     "debtEvents":  [{debt_id, kind, on_date, amount, interest_part, principal_part, note,
--                      interest_transaction: null | {kind, category_id, amount, occurred_on, note}}],
--     "transactions":[{kind, category_id, amount, occurred_on, note, receipt_path, source, recurring_item_id}] }
-- and inserts everything in one transaction. security invoker: RLS and the composite
-- foreign keys still apply, so a user can only write rows that point at their own parents.
-- user_id is always auth.uid(); the plan never carries one.
-- Returns the ids of the transactions it inserted (plain and interest), in insert order.

create function public.commit_entry(p_plan jsonb)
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
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_plan is null or jsonb_typeof(p_plan) <> 'object' then
    raise exception 'plan must be a JSON object' using errcode = '22023';
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_plan -> 'debts', '[]'::jsonb))
  loop
    insert into public.debts (user_id, direction, person, principal, rate_bp, start_date, note)
    values (
      v_uid,
      v_item ->> 'direction',
      btrim(v_item ->> 'person'),
      (v_item ->> 'principal')::bigint,
      coalesce((v_item ->> 'rate_bp')::int, 0),
      (v_item ->> 'start_date')::date,
      coalesce(v_item ->> 'note', '')
    );
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(p_plan -> 'debtEvents', '[]'::jsonb))
  loop
    insert into public.debt_events
      (user_id, debt_id, kind, on_date, amount, interest_part, principal_part, note)
    values (
      v_uid,
      (v_item ->> 'debt_id')::uuid,
      v_item ->> 'kind',
      (v_item ->> 'on_date')::date,
      (v_item ->> 'amount')::bigint,
      (v_item ->> 'interest_part')::bigint,
      (v_item ->> 'principal_part')::bigint,
      coalesce(v_item ->> 'note', '')
    )
    returning id into v_event_id;

    v_txn := v_item -> 'interest_transaction';
    if v_txn is not null and jsonb_typeof(v_txn) = 'object' then
      insert into public.transactions
        (user_id, kind, category_id, amount, occurred_on, note, source, debt_event_id)
      values (
        v_uid,
        v_txn ->> 'kind',
        (v_txn ->> 'category_id')::uuid,
        (v_txn ->> 'amount')::bigint,
        (v_txn ->> 'occurred_on')::date,
        coalesce(v_txn ->> 'note', ''),
        'debt',
        v_event_id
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
  end loop;

  return v_txn_ids;
end;
$$;

revoke execute on function public.commit_entry(jsonb) from public, anon;
grant execute on function public.commit_entry(jsonb) to authenticated;
