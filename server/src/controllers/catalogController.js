import { HttpError, sendJson } from '../middleware/http.js'
import {
  findCategoryBySlug,
  findProductById,
  getCatalog,
  listCategories,
  listProducts,
} from '../services/catalogRepository.js'

function requireDatabase(dbPool) {
  if (!dbPool) throw new HttpError(503, 'catalog_unavailable', 'The FORGE catalog is unavailable right now.')
  return dbPool
}

export async function handleGetCatalog(_req, res, { dbPool }) {
  const catalog = await getCatalog(requireDatabase(dbPool))
  sendJson(res, 200, catalog)
}

export async function handleListCategories(_req, res, { dbPool }) {
  const categories = await listCategories(requireDatabase(dbPool))
  sendJson(res, 200, { categories })
}

export async function handleListProducts(req, res, { dbPool }) {
  const pool = requireDatabase(dbPool)
  const url = new URL(req.url || '/', 'http://localhost')
  const categorySlug = url.searchParams.get('category')?.trim() || null
  if (categorySlug && !(await findCategoryBySlug(pool, categorySlug))) {
    throw new HttpError(404, 'category_not_found', 'The requested catalog category was not found.')
  }
  const products = await listProducts(pool, { categorySlug })
  sendJson(res, 200, { products })
}

export async function handleListCategoryProducts(_req, res, { dbPool, params }) {
  const pool = requireDatabase(dbPool)
  const category = await findCategoryBySlug(pool, params.categorySlug)
  if (!category) throw new HttpError(404, 'category_not_found', 'The requested catalog category was not found.')
  const products = await listProducts(pool, { categorySlug: category.slug })
  sendJson(res, 200, { products })
}

export async function handleGetProduct(_req, res, { dbPool, params }) {
  const product = await findProductById(requireDatabase(dbPool), params.productId)
  if (!product) throw new HttpError(404, 'product_not_found', 'The requested catalog product was not found.')
  sendJson(res, 200, { product })
}
