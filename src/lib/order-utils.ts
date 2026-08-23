// Shared order utilities for item category extraction and formatting

/**
 * Returns the exact snapshot category name saved with an order item.
 * Does NOT guess or fall back to hardcoded strings like "Fresh Chicken".
 */
export function getItemCategory(item: any): string | null {
  if (!item) return null;
  const categoryName = item.category_name || item.category;
  if (typeof categoryName === "string" && categoryName.trim().length > 0) {
    return categoryName.trim();
  }
  return null;
}
