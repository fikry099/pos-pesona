export const mergeCartItem = (items, newItem) => {
  const index = items.findIndex(
    (item) => item.productId === newItem.productId && item.variantPiece === newItem.variantPiece,
  );

  if (index === -1) return [...items, newItem];

  return items.map((item, itemIndex) => (
    itemIndex === index ? { ...item, qty: item.qty + newItem.qty } : item
  ));
};

export const changeCartVariant = (items, productId, currentVariant, newVariant) => {
  const currentIndex = items.findIndex(
    (item) => item.productId === productId && item.variantPiece === currentVariant,
  );
  if (currentIndex === -1 || currentVariant === newVariant) return items;

  const existingIndex = items.findIndex(
    (item) => item.productId === productId && item.variantPiece === newVariant,
  );

  if (existingIndex === -1) {
    return items.map((item, index) => (
      index === currentIndex ? { ...item, variantPiece: newVariant } : item
    ));
  }

  return items
    .map((item, index) => (
      index === existingIndex ? { ...item, qty: item.qty + items[currentIndex].qty } : item
    ))
    .filter((_, index) => index !== currentIndex);
};
