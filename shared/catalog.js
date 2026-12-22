export function getCatalogProducts(catalog) {
  if (Array.isArray(catalog)) return catalog
  if (Array.isArray(catalog?.products)) return catalog.products
  if (Array.isArray(catalog?.parts)) return catalog.parts
  throw new TypeError('Catalog data must be an array or contain a products array.')
}

export function formatPartSpecs(part) {
  if (typeof part?.specs === 'string') return part.specs
  if (part?.specs && typeof part.specs === 'object' && !Array.isArray(part.specs)) {
    if (typeof part.specs.sourceDescription === 'string') return part.specs.sourceDescription
    return Object.entries(part.specs)
      .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : value}`)
      .join(' / ')
  }
  return ''
}
