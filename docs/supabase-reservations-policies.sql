-- reservations INSERT/UPDATE (한 번 실행)
drop policy if exists "Buyers can insert own reservations" on public.reservations;
create policy "Buyers can insert own reservations"
on public.reservations
for insert
to authenticated
with check (buyer_id = auth.uid());

drop policy if exists "Buyers can update own reservations" on public.reservations;
create policy "Buyers can update own reservations"
on public.reservations
for update
to authenticated
using (buyer_id = auth.uid())
with check (buyer_id = auth.uid());