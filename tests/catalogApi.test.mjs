import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createForgeServer } from '../server/src/server.js'
import { createCatalogPool } from './helpers/catalogPool.mjs'

const CATALOG = JSON.parse(readFileSync(new URL('../client/src/data/parts.json', import.meta.url), 'utf8'))
const tempDirs = []

after(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true })
})

async function startServer(dbPool = createCatalogPool(CATALOG)) {
  const dataDir = mkdtempSync(join(tmpdir(), 'forge-catalog-api-'))
  tempDirs.push(dataDir)
  const server = createForgeServer({ env: { FORGE_DATA_DIR: dataDir }, dbPool })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const { port } = server.address()
  return {
    server,
    base: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  }
}

test('catalog endpoints return database-backed products and retain catalog metadata', async () => {
  const dbPool = createCatalogPool(CATALOG)
  const { base, close } = await startServer(dbPool)
  try {
    const catalogResponse = await fetch(`${base}/api/catalog`)
    assert.equal(catalogResponse.status, 200)
    const catalog = await catalogResponse.json()
    assert.equal(catalog.products.length, 80)
    assert.equal(catalog.catalogVersion, CATALOG.catalogVersion)
    assert.deepEqual(catalog.categories, CATALOG.categories)
    assert.equal(catalog.compatibilityPairs.length, CATALOG.compatibilityPairs.length)
    assert.deepEqual(catalog.products[0].specs, CATALOG.products[0].specs)
    assert.deepEqual(catalog.products[0].verification, CATALOG.products[0].verification)
    assert.deepEqual(catalog.products[0].compatibilityCoverage, CATALOG.products[0].compatibilityCoverage)

    const categoryResponse = await fetch(`${base}/api/catalog/categories`)
    const { categories } = await categoryResponse.json()
    assert.equal(categories.length, 8)
    assert.ok(categories.every((category) => category.productCount === 10))

    const filteredResponse = await fetch(`${base}/api/catalog/products?category=processors`)
    const { products } = await filteredResponse.json()
    assert.equal(products.length, 10)
    assert.ok(products.every((product) => product.category === 'Processor'))
    const categoryQuery = dbPool.queries.find(({ values }) => values[0] === 'processors')
    assert.deepEqual(categoryQuery.values, ['processors'])

    const detailResponse = await fetch(`${base}/api/catalog/products/cpu-09`)
    const detail = await detailResponse.json()
    assert.equal(detail.product.id, 'cpu-09')
    assert.equal(detail.product.modelNumber, 'i5-12400F')

    const unknownResponse = await fetch(`${base}/api/catalog/products/not-a-product`)
    assert.equal(unknownResponse.status, 404)
    assert.equal((await unknownResponse.json()).error.code, 'product_not_found')

    const invalidCategory = await fetch(`${base}/api/catalog/products?category=processors%27%3Bdrop%20table%20parts`)
    assert.equal(invalidCategory.status, 404)
    const unsafeCategoryQuery = dbPool.queries.find(({ values }) => values[0] === "processors';drop table parts")
    assert.ok(unsafeCategoryQuery)
    assert.equal(unsafeCategoryQuery.statement.includes("processors';drop table parts"), false)
  } finally {
    await close()
  }
})

test('catalog API reports unavailable instead of falling back when no database pool exists', async () => {
  const { base, close } = await startServer(null)
  try {
    const response = await fetch(`${base}/api/catalog`)
    assert.equal(response.status, 503)
    assert.equal((await response.json()).error.code, 'catalog_unavailable')
  } finally {
    await close()
  }
})
