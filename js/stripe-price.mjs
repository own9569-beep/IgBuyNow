export function amount(item) {
  if (!item?.active || item.sold !== false || item.supply_mode !== 'stock' ||
      item.price_min != null || item.price_max != null || Number(item.discount_percent || 0) !== 0 ||
      !/^\d+(\.\d{1,2})?$/.test(String(item.price))) return null;
  const cents = Math.round(Number(item.price) * 100);
  return cents >= 50 && cents <= 99999999 ? cents : null;
}
