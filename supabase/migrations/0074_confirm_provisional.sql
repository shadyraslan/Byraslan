-- «صنف مؤقت» (ملاحظات الجزء العاشر): الأصناف اللي اتضافت من ملف الأسعار والفار وسعودي متعلّمة provisional لحد ما نتأكد إنها عندنا فعلاً.
-- دلوقتي الصنف بيتأكد لوحده أول ما يحصله أي حركة حقيقية: استلام من مورد، بيع في الكاشير، جرد، أو رصيد من ملف الشريك.
create or replace function items_confirm_on_move() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.kind in ('receive', 'sale', 'count', 'adjust') then
    update items set provisional = false where id = new.item_id and provisional;
  end if;
  return null;
end $$;
drop trigger if exists items_confirm_on_move on stock_moves;
create trigger items_confirm_on_move after insert on stock_moves for each row execute function items_confirm_on_move();

-- اللي اتحرك قبل كده يتأكد مرة واحدة
update items i set provisional = false where provisional and exists (select 1 from stock_moves m where m.item_id = i.id and m.kind in ('receive', 'sale', 'count', 'adjust'));
