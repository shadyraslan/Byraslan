-- 0135 (ملاحظات الجزء ١٣): الموقع يتاخد بس في الحضور والانصراف وتأكيد التواجد.
-- المتابعة في الخلفية كانت بتقف على موبايلات كتير، فاتسجّل انصراف غلط بعد ٣٠ دقيقة لموظفين ما اتحركوش.
-- ١) قفل الانصراف الأوتوماتيك كله (التطبيق بيوقف المتابعة لوحده لما my_track_needed ترجع false).
update settings set value = value || '{"on": false}'::jsonb where key = 'hr.auto_out';
-- ٢) إلغاء الانصرافات الأوتوماتيك الغلط (من غير مسح): الحالة rejected + سبب
update attendance set status = 'rejected', flags = flags || array['اتلغى: انصراف أوتوماتيك غلط (الموبايل ما بعتش المكان)']
 where kind = 'out' and status <> 'rejected' and at > now() - interval '3 days'
   and array_to_string(flags, ',') like '%انصراف أوتوماتيك%';
update att_away set back_at = coalesce(back_at, left_at) where back_at is null;
