-- Interest on a savings wallet (e.g. a MoMo pocket that pays daily). Interest goes straight into the
-- savings wallet: it is not income and never touches the account balance.
--   interest: + savings (auto-accrued from rate_bp, or the gap when the person types the real balance)
--   adjust:   − savings (the real balance came in lower than the app thought)
-- `auto` marks the one running interest row per wallet per month that the app keeps topping up.

alter table public.savings_moves drop constraint savings_moves_direction_check;
alter table public.savings_moves
  add constraint savings_moves_direction_check check (direction in ('deposit', 'withdraw', 'interest', 'adjust')),
  add column auto boolean not null default false,
  add constraint savings_moves_auto_interest check (not auto or direction = 'interest');

-- annual rate in basis points (400 = 4%/năm), savings only; accrued_on = interest counted up to this day
alter table public.wallets
  add column rate_bp integer null check (rate_bp between 1 and 10000),
  add column accrued_on date null,
  add constraint wallets_rate_savings_only check (kind = 'savings' or rate_bp is null);
grant update (rate_bp, accrued_on) on public.wallets to authenticated;

create or replace function public.check_savings_wallet(p_wallet uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.wallets;
  v_day date;
begin
  select * into w from public.wallets where id = p_wallet for update;
  if not found then
    return;
  end if;
  if w.kind <> 'savings' then
    raise exception 'savings moves belong to a savings wallet' using errcode = '23514';
  end if;
  if exists (select 1 from public.savings_moves where wallet_id = p_wallet and occurred_on < w.opened_on) then
    raise exception 'savings move dated before the wallet was opened' using errcode = '23514';
  end if;
  select d into v_day
    from (
      select d, w.opening_balance + sum(net) over (order by d) as balance
        from (
          select occurred_on as d,
                 sum(case when direction in ('deposit', 'interest') then amount else -amount end) as net
            from public.savings_moves
           where wallet_id = p_wallet
           group by occurred_on
        ) days
    ) running
   where balance < 0
   order by d
   limit 1;
  if found then
    raise exception 'savings balance would go below zero on %', v_day using errcode = '23514';
  end if;
end;
$$;
