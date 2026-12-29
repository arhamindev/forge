import { HttpError, readJsonBody, sendJson } from '../middleware/http.js'
import { requireUser } from './authController.js'
import { BUILD_SLOTS, getSlotForPart } from '../../../shared/buildEngine.js'
import { listProducts } from '../services/catalogRepository.js'

const BUILD_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SLOT_KEYS = new Set(BUILD_SLOTS.map(({ key }) => key))
const PAYLOAD_KEYS = new Set(['name', 'selectedParts'])

function getSavedBuildRepository(savedBuildRepository) {
  if (!savedBuildRepository) {
    throw new HttpError(503, 'saved_builds_unavailable', 'The saved builds service is unavailable right now.')
  }
  return savedBuildRepository
}

function invalidPayload(message, fields = null) {
  return new HttpError(400, 'invalid_saved_build', message, fields)
}

function validateName(value) {
  if (typeof value !== 'string') {
    throw invalidPayload('Enter a build name between 1 and 60 characters.', {
      name: 'Enter a build name between 1 and 60 characters.',
    })
  }
  const name = value.trim()
  if (!name || [...name].length > 60) {
    throw invalidPayload('Enter a build name between 1 and 60 characters.', {
      name: 'Enter a build name between 1 and 60 characters.',
    })
  }
  return name
}

function validateBuildId(buildId) {
  if (typeof buildId !== 'string' || !BUILD_ID_PATTERN.test(buildId)) {
    throw new HttpError(400, 'invalid_build_id', 'The saved build ID is invalid.')
  }
  return buildId
}

function validatePayload(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw invalidPayload('The saved build request must be a JSON object.')
  }
  const unknownKey = Object.keys(body).find((key) => !PAYLOAD_KEYS.has(key))
  if (unknownKey) {
    throw invalidPayload('Only name and selectedParts can be saved.')
  }

  const hasName = Object.hasOwn(body, 'name')
  const hasSelectedParts = Object.hasOwn(body, 'selectedParts')
  if ((!partial && (!hasName || !hasSelectedParts)) || (partial && !hasName && !hasSelectedParts)) {
    throw invalidPayload(partial
      ? 'Provide a name, selectedParts, or both to update the saved build.'
      : 'A build name and selectedParts are required.')
  }

  const values = {}
  if (hasName) values.name = validateName(body.name)
  if (hasSelectedParts) {
    if (!body.selectedParts || typeof body.selectedParts !== 'object' || Array.isArray(body.selectedParts)) {
      throw invalidPayload('selectedParts must be an object keyed by build slot.', {
        selectedParts: 'Use an object containing recognized build slots and product IDs.',
      })
    }
    values.selectedParts = body.selectedParts
  }
  return values
}

async function validateSelectedParts(selectedParts, dbPool) {
  if (!dbPool) {
    throw new HttpError(503, 'catalog_unavailable', 'The FORGE catalog is unavailable right now.')
  }

  const products = await listProducts(dbPool)
  const productsById = new Map(products.map((product) => [product.id, product]))
  const result = {}

  for (const [slotKey, rawProductId] of Object.entries(selectedParts)) {
    if (!SLOT_KEYS.has(slotKey)) {
      throw invalidPayload(`"${slotKey}" is not a recognized build slot.`, {
        selectedParts: `Use only these build slots: ${BUILD_SLOTS.map(({ key }) => key).join(', ')}.`,
      })
    }
    if (typeof rawProductId !== 'string' || !rawProductId.trim()) {
      throw invalidPayload(`Choose a valid product for the ${slotKey} slot.`, {
        selectedParts: `The ${slotKey} slot must contain a product ID.`,
      })
    }
    const productId = rawProductId.trim()
    const product = productsById.get(productId)
    if (!product) {
      throw invalidPayload(`The selected product for the ${slotKey} slot is not in the current catalog.`, {
        selectedParts: `Choose a current catalog product for the ${slotKey} slot.`,
      })
    }
    if (getSlotForPart(product) !== slotKey) {
      throw invalidPayload(`The selected product does not belong in the ${slotKey} slot.`, {
        selectedParts: `Choose a product that belongs in the ${slotKey} slot.`,
      })
    }
    result[slotKey] = product.id
  }
  return result
}

function publicSavedBuild(build) {
  return {
    id: build.id,
    name: build.name,
    selectedParts: build.selectedParts,
    createdAt: build.createdAt,
    updatedAt: build.updatedAt,
  }
}

export async function handleListSavedBuilds(req, res, { savedBuildRepository, authRepository }) {
  const { user } = await requireUser(req, authRepository)
  const repository = getSavedBuildRepository(savedBuildRepository)
  const builds = await repository.listSavedBuildsByAccount(user.id)
  sendJson(res, 200, { builds: builds.map(publicSavedBuild) })
}

export async function handleCreateSavedBuild(req, res, { savedBuildRepository, dbPool, authRepository }) {
  const { user } = await requireUser(req, authRepository)
  const repository = getSavedBuildRepository(savedBuildRepository)
  const values = validatePayload(await readJsonBody(req))
  const selectedParts = await validateSelectedParts(values.selectedParts, dbPool)
  const build = await repository.createSavedBuild({
    accountId: user.id,
    name: values.name,
    selectedParts,
  })
  sendJson(res, 201, { build: publicSavedBuild(build) })
}

export async function handleUpdateSavedBuild(req, res, { savedBuildRepository, dbPool, authRepository, params }) {
  const { user } = await requireUser(req, authRepository)
  const repository = getSavedBuildRepository(savedBuildRepository)
  const buildId = validateBuildId(params?.buildId)
  const values = validatePayload(await readJsonBody(req), { partial: true })
  if (Object.hasOwn(values, 'selectedParts')) {
    values.selectedParts = await validateSelectedParts(values.selectedParts, dbPool)
  }
  const build = await repository.updateSavedBuildById(user.id, buildId, values)
  if (!build) throw new HttpError(404, 'saved_build_not_found', 'Saved build not found.')
  sendJson(res, 200, { build: publicSavedBuild(build) })
}

export async function handleDeleteSavedBuild(req, res, { savedBuildRepository, authRepository, params }) {
  const { user } = await requireUser(req, authRepository)
  const repository = getSavedBuildRepository(savedBuildRepository)
  const buildId = validateBuildId(params?.buildId)
  const deleted = await repository.deleteSavedBuildById(user.id, buildId)
  if (!deleted) throw new HttpError(404, 'saved_build_not_found', 'Saved build not found.')
  sendJson(res, 200, { ok: true })
}
