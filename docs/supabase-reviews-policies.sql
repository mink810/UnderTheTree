-- reviews INSERT (한 번 실행)
drop policy if exists "Buyers can insert own reviews" on public.reviews;
create policy "Buyers can insert own reviews"
on public.reviews
for insert
to authenticated
with check (
    buyer_id = auth.uid()
    and exists (
        select 1
        from public.reservations r
        where r.reservation_id = reservation_id
          and r.buyer_id = auth.uid()
          and r.seller_id = seller_id
    )
);