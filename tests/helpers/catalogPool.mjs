export function createCatalogPool(catalog) {
  const categories = [
    { category: 'Processor', id: 'processors', name: 'Processors', slug: 'processors', sortOrder: 1 },
    { category: 'Graphics card', id: 'graphics-cards', name: 'Graphics Cards', slug: 'graphics-cards', sortOrder: 2 },
    { category: 'Motherboard', id: 'motherboards', name: 'Motherboards', slug: 'motherboards', sortOrder: 3 },
    { category: 'Memory', id: 'memory', name: 'Memory', slug: 'memory', sortOrder: 4 },
    { category: 'Storage', id: 'storage', name: 'Storage', slug: 'storage', sortOrder: 5 },
    { category: 'Power supply', id: 'power-supplies', name: 'Power Supplies', slug: 'power-supplies', sortOrder: 6 },
    { category: 'Computer case', id: 'cases', name: 'Cases', slug: 'cases', sortOrder: 7 },
    { category: 'CPU Cooler', id: 'cpu-coolers', name: 'CPU Coolers', slug: 'cpu-coolers', sortOrder: 8 },
  ]
  const categoryByName = new Map(categories.map((category) => [category.category, category]))
  const rows = catalog.products.map((part, index) => {
    const category = categoryByName.get(part.category)
    return {
      id: part.id,
      category: part.category,
      categorySlug: category.slug,
      mark: part.mark,
      name: part.name,
      manufacturer: part.manufacturer,
      modelNumber: part.modelNumber,
      price: String(part.price),
      currency: part.currency,
      specs: part.specs,
      verification: part.verification,
      priceEstimateOnly: part.priceEstimateOnly,
      compatibilityCoverage: part.compatibilityCoverage,
      categoryOrder: category.sortOrder,
      productOrder: index + 1,
    }
  })
  const metadata = { ...catalog }
  delete metadata.products

  const queries = []
  return {
    queries,
    async query(sql, values = []) {
      const statement = sql.trim()
      queries.push({ statement, values })
      if (statement.startsWith('SELECT metadata FROM catalog_metadata')) {
        return { rows: [{ metadata }] }
      }
      if (statement.startsWith('SELECT c.id, c.name, c.slug, c.product_category')) {
        return {
          rows: categories.map((category) => ({
            id: category.id,
            name: category.name,
            slug: category.slug,
            productCategory: category.category,
            sortOrder: category.sortOrder,
            productCount: rows.filter((part) => part.categorySlug === category.slug).length,
          })),
        }
      }
      if (statement.startsWith('SELECT id, name, slug FROM categories WHERE slug = $1')) {
        const category = categories.find((item) => item.slug === values[0])
        return { rows: category ? [{ id: category.id, name: category.name, slug: category.slug }] : [] }
      }
      if (statement.includes('FROM parts p') && statement.includes('WHERE p.id = $1')) {
        return { rows: rows.filter((part) => part.id === values[0]) }
      }
      if (statement.includes('FROM parts p')) {
        return { rows: rows.filter((part) => !values[0] || part.categorySlug === values[0]) }
      }
      throw new Error(`Unexpected catalog test query: ${statement}`)
    },
  }
}
