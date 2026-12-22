const PRODUCT_SELECT = `
  SELECT
    p.id,
    c.product_category AS category,
    c.slug AS "categorySlug",
    p.mark,
    p.name,
    p.manufacturer,
    p.model_number AS "modelNumber",
    p.price,
    p.currency,
    p.specs,
    p.verification,
    p.price_estimate_only AS "priceEstimateOnly",
    p.compatibility_coverage AS "compatibilityCoverage",
    c.sort_order AS "categoryOrder",
    p.sort_order AS "productOrder"
  FROM parts p
  JOIN categories c ON c.id = p.category_id
`

function mapProduct(row) {
  return {
    id: row.id,
    category: row.category,
    categorySlug: row.categorySlug,
    mark: row.mark,
    name: row.name,
    manufacturer: row.manufacturer,
    modelNumber: row.modelNumber,
    price: Number(row.price),
    currency: row.currency,
    specs: row.specs,
    verification: row.verification,
    priceEstimateOnly: row.priceEstimateOnly,
    compatibilityCoverage: row.compatibilityCoverage,
  }
}

export async function listCategories(pool) {
  const { rows } = await pool.query(`
    SELECT c.id, c.name, c.slug, c.product_category AS "productCategory",
           c.sort_order AS "sortOrder", count(p.id)::integer AS "productCount"
    FROM categories c
    LEFT JOIN parts p ON p.category_id = c.id
    GROUP BY c.id
    ORDER BY c.sort_order, c.id
  `)
  return rows.map(({ id, name, slug, productCategory, sortOrder, productCount }) => ({
    id,
    name,
    slug,
    productCategory,
    sortOrder,
    productCount,
  }))
}

export async function findCategoryBySlug(pool, slug) {
  const { rows } = await pool.query(
    'SELECT id, name, slug FROM categories WHERE slug = $1',
    [slug],
  )
  return rows[0] ?? null
}

export async function listProducts(pool, { categorySlug = null } = {}) {
  const { rows } = await pool.query(
    `${PRODUCT_SELECT}
     WHERE ($1::text IS NULL OR c.slug = $1)
     ORDER BY c.sort_order, p.sort_order, p.id`,
    [categorySlug],
  )
  return rows.map(mapProduct)
}

export async function findProductById(pool, id) {
  const { rows } = await pool.query(
    `${PRODUCT_SELECT}
     WHERE p.id = $1`,
    [id],
  )
  return rows[0] ? mapProduct(rows[0]) : null
}

export async function getCatalog(pool) {
  const { rows } = await pool.query(
    'SELECT metadata FROM catalog_metadata WHERE id = 1',
  )
  if (!rows[0]) throw new Error('The FORGE catalog metadata has not been seeded.')
  const products = await listProducts(pool)
  return { ...rows[0].metadata, products }
}
