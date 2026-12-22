import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { getCatalogProducts } from '../shared/catalog.js'
import {
  BUILD_SLOTS,
  RECOMMENDATION_USE_CASES,
  checkBuild,
  evaluateSuitability,
  extractFormFactor,
  extractSockets,
  formatCapacity,
  formatUSD,
  generateRecommendations,
  getRelatedGroups,
  isSocketMatch,
  parsePart,
  parsePrice,
  socketsMatch,
} from '../shared/buildEngine.js'
import { formatPartSpecs } from '../shared/catalog.js'

const CATALOG = JSON.parse(readFileSync(new URL('../client/src/data/parts.json', import.meta.url), 'utf8'))
const PARTS = getCatalogProducts(CATALOG)
const PROFILES = JSON.parse(readFileSync(new URL('../client/src/data/games.json', import.meta.url), 'utf8'))
const byId = new Map(PARTS.map((part) => [part.id, part]))
const part = (id) => byId.get(id)

function compatibleBuild(overrides = {}) {
  return {
    cpu: part('cpu-02'),
    motherboard: part('motherboard-02'),
    cooler: part('cooler-02'),
    memory: part('memory-01'),
    gpu: part('gpu-02'),
    storage: part('storage-02'),
    psu: part('psu-02'),
    case: part('case-02'),
    ...overrides,
  }
}

test('catalog contains 8 categories with 10 parts each and 10 demo profiles', () => {
  const counts = {}
  for (const item of PARTS) counts[item.category] = (counts[item.category] ?? 0) + 1
  assert.equal(getCatalogProducts(CATALOG), CATALOG.products)
  assert.equal(getCatalogProducts(PARTS), PARTS)
  assert.equal(PARTS.length, 80)
  assert.equal(Object.keys(counts).length, 8)
  assert.ok(Object.values(counts).every((count) => count === 10))
  assert.equal(PROFILES.length, 10)
  const linked = PARTS.filter((item) => item.verification.status === 'manufacturer_source_linked'
    && item.verification.sourceType === 'manufacturer'
    && typeof item.verification.sourceUrl === 'string')
  assert.equal(linked.length, 14)
  assert.ok(PARTS.every((item) => item.verification && typeof item.verification.status === 'string'))
  assert.ok(Array.isArray(CATALOG.categories))
  assert.ok(Array.isArray(CATALOG.compatibilityPairs))
  assert.equal(CATALOG.validation.pairCount, CATALOG.compatibilityPairs.length)
  const requiredStringFields = ['id', 'category', 'mark', 'name', 'manufacturer', 'currency']
  for (const item of PARTS) {
    for (const field of requiredStringFields) {
      assert.equal(typeof item[field], 'string', `${item.id} must have a string ${field}`)
      assert.ok(item[field].trim(), `${item.id} must have a non-empty ${field}`)
    }
    assert.ok(Number.isFinite(item.price) && item.price > 0, `${item.id} must have a positive numeric price`)
    assert.ok(item.specs && typeof item.specs === 'object' && !Array.isArray(item.specs), `${item.id} must have object specs`)
    assert.ok(item.verification && typeof item.verification === 'object' && !Array.isArray(item.verification), `${item.id} must have object verification`)
    assert.ok(Object.hasOwn(item, 'modelNumber'), `${item.id} must declare modelNumber`)
    assert.ok(item.modelNumber === null || (typeof item.modelNumber === 'string' && item.modelNumber.trim()), `${item.id} modelNumber must be null or a non-empty string`)
  }
  assert.deepEqual(BUILD_SLOTS.map((slot) => slot.key), ['cpu', 'motherboard', 'cooler', 'memory', 'gpu', 'storage', 'psu', 'case'])
})

test('parser and low-level helpers extract demo attributes', () => {
  const cpu = parsePart(part('cpu-04'))
  assert.equal(cpu.slot, 'cpu')
  assert.equal(cpu.socket, 'AM5')
  assert.equal(cpu.cpuCores, 8)

  const board = parsePart(part('motherboard-08'))
  assert.equal(board.formFactor, 'ATX')
  assert.equal(board.memoryType, 'DDR5')

  const pcCase = parsePart(part('case-09'))
  assert.equal(pcCase.formFactor, 'E-ATX')
  assert.deepEqual(pcCase.supportedFormFactors, part('case-09').specs.supportedMotherboardFormFactors.map((value) => value === 'mATX' ? 'Micro-ATX' : value))
  assert.equal(pcCase.radiatorMaxMM, Math.max(...part('case-09').specs.radiatorSupportMm))

  const cooler = parsePart(part('cooler-07'))
  assert.equal(cooler.radiatorMM, 240)
  assert.ok(cooler.sockets.includes('AM5'))
  assert.ok(cooler.sockets.includes('LGA1700'))

  const storage = parsePart(part('storage-02'))
  assert.equal(storage.storageGB, part('storage-02').specs.capacityGB)
  assert.equal(formatPartSpecs(part('cpu-04')), part('cpu-04').specs.sourceDescription)
  assert.equal(parsePrice('$1,299'), 1299)
  assert.equal(parsePrice('$1,299.50'), 1299.5)
  assert.equal(formatUSD(1299), '$1,299')
  assert.equal(formatCapacity(1024), '1 TB')
  assert.equal(formatCapacity(512), '512 GB')
  assert.equal(extractFormFactor('Micro-ATX tower'), 'Micro-ATX')
  assert.deepEqual(extractSockets('AM4 & AM5 & LGA1700 demo mounting'), ['AM4', 'AM5', 'LGA1700'])
  assert.equal(isSocketMatch('LGA', 'LGA1700'), true)
  assert.equal(isSocketMatch('AM5', 'LGA'), false)
  assert.equal(socketsMatch('AM5', ['AM5', 'LGA']), true)
  assert.equal(socketsMatch('LGA1700', ['AM5']), false)
})

test('checkBuild reports empty, complete compatible, and totals', () => {
  const empty = checkBuild({})
  assert.equal(empty.complete, false)
  assert.equal(empty.compatible, false)
  assert.equal(empty.noKnownConflicts, true)
  assert.equal(empty.usable, false)
  assert.equal(empty.missingSlots.length, 8)
  assert.equal(empty.warnings[0].code, 'missing-parts')
  assert.equal(empty.total, 0)

  const build = checkBuild(compatibleBuild())
  assert.equal(build.complete, true)
  assert.equal(build.noKnownConflicts, true)
  assert.equal(build.compatible, false)
  assert.equal(build.usable, true)
  assert.equal(build.compatibilityStatus, 'needs-review')
  assert.equal(build.skuVerificationComplete, false)
  assert.deepEqual(build.errors, [])
  assert.ok(build.ruleResults.every((rule) => ['compatible', 'incompatible', 'warning', 'unknown'].includes(rule.status)))
  assert.ok(build.ruleResults.every((rule) => rule.componentIds.length >= 1))
  assert.ok(build.ruleResults.every((rule) => typeof rule.ruleId === 'string'))
  assert.ok(build.ruleResults.every((rule) => typeof rule.explanation === 'string'))
  assert.ok(build.ruleResults.every((rule) => typeof rule.technicalReason === 'string'))
  assert.ok(build.ruleResults.every((rule) => Array.isArray(rule.missingInformation)))
  assert.ok(build.ruleResults.every((rule) => rule.specsUsed && typeof rule.specsUsed === 'object'))
  assert.ok(build.ruleResults.every((rule) => typeof rule.confidence === 'string'))
  assert.equal(build.infos[0].code, 'data-limits')
  assert.equal(build.total, Object.values(compatibleBuild()).reduce((sum, item) => sum + parsePrice(item.price), 0))
  assert.equal(formatUSD(build.total), formatUSD(Object.values(compatibleBuild()).reduce((sum, item) => sum + parsePrice(item.price), 0)))
  assert.deepEqual(build.metrics, {
    cpuCores: compatibleBuild().cpu.specs.cores,
    gpuVramGB: compatibleBuild().gpu.specs.vramGB,
    ramGB: compatibleBuild().memory.specs.capacityGB,
    storageGB: compatibleBuild().storage.specs.capacityGB,
    psuWatts: compatibleBuild().psu.specs.wattageW,
  })
})

test('checkBuild catches socket, cooler, form-factor, and memory errors', () => {
  const socketMismatch = checkBuild(compatibleBuild({ cpu: part('cpu-03'), motherboard: part('motherboard-02') }))
  assert.equal(socketMismatch.complete, true)
  assert.equal(socketMismatch.compatible, false)
  assert.ok(socketMismatch.errors.some((issue) => issue.code === 'cpu-motherboard-socket'))

  const unsupportedCooler = {
    ...part('cooler-02'),
    specs: { ...part('cooler-02').specs, socketSupport: ['LGA1700'] },
  }
  const coolerMismatch = checkBuild(compatibleBuild({ cpu: part('cpu-03'), motherboard: part('motherboard-03'), cooler: unsupportedCooler }))
  assert.equal(coolerMismatch.compatible, false)
  assert.ok(coolerMismatch.errors.some((issue) => issue.code === 'cooler-socket'))

  const formFactor = checkBuild(compatibleBuild({ motherboard: part('motherboard-02'), case: part('case-08') }))
  assert.equal(formFactor.compatible, false)
  assert.ok(formFactor.errors.some((issue) => issue.code === 'motherboard-case-form-factor'))

  const ddr4Memory = { id: 'synthetic-ddr4', name: 'Synthetic DDR4 Kit', category: 'Memory', price: '$50', specs: '16 GB kit / DDR4-3200 demo' }
  const memoryMismatch = checkBuild(compatibleBuild({ motherboard: part('motherboard-02'), memory: ddr4Memory }))
  assert.equal(memoryMismatch.complete, true)
  assert.equal(memoryMismatch.noKnownConflicts, true)
  assert.ok(memoryMismatch.ruleResults.find((rule) => rule.ruleId === 'memory-type')?.status === 'unknown')

  const unknownBoard = { id: 'synthetic-board', name: 'Unknown Board', category: 'Motherboard', price: '$90', specs: 'ATX / four DIMM slots' }
  const unknownMemory = checkBuild(compatibleBuild({ motherboard: unknownBoard, memory: ddr4Memory }))
  assert.ok(unknownMemory.warnings.some((issue) => issue.code === 'memory-type-unknown'))
})

test('checkBuild returns cautious power, clearance, and connector rule results', () => {
  const lowPsu = {
    ...part('psu-01'),
    specs: { ...part('psu-01').specs, wattageW: 200 },
  }
  const powerConflict = checkBuild(compatibleBuild({ psu: lowPsu }))
  assert.ok(powerConflict.ruleResults.find((rule) => rule.ruleId === 'power-estimate')?.status === 'incompatible')
  assert.equal(powerConflict.noKnownConflicts, false)
  assert.equal(powerConflict.compatible, false)
  assert.equal(powerConflict.compatibilityStatus, 'incompatible')

  const gpuNoClearance = {
    ...part('gpu-02'),
    specs: { ...part('gpu-02').specs, lengthMm: null },
  }
  const unknownClearance = checkBuild(compatibleBuild({ gpu: gpuNoClearance }))
  assert.equal(unknownClearance.ruleResults.find((rule) => rule.ruleId === 'gpu-length-clearance')?.status, 'unknown')
  assert.equal(unknownClearance.compatible, false)

  const psuWithoutConnectorFields = compatibleBuild()
  const connectorUnknown = checkBuild(psuWithoutConnectorFields)
  assert.equal(connectorUnknown.ruleResults.find((rule) => rule.ruleId === 'gpu-psu-connectors')?.status, 'unknown')
  assert.ok(connectorUnknown.ruleResults.find((rule) => rule.ruleId === 'gpu-psu-connectors')?.missingInformation.includes('PSU power connector outputs'))

  const gpuTooLong = {
    ...part('gpu-02'),
    specs: { ...part('gpu-02').specs, lengthMm: 500 },
  }
  const clearanceConflict = checkBuild(compatibleBuild({ gpu: gpuTooLong }))
  assert.equal(clearanceConflict.ruleResults.find((rule) => rule.ruleId === 'gpu-length-clearance')?.status, 'incompatible')
})

test('checkBuild warns on unlisted radiator clearance and discloses unchecked factors', () => {
  const caseWithoutRadiatorData = {
    id: 'synthetic-case',
    name: 'Case without radiator data',
    category: 'Computer case',
    price: 90,
    specs: { sourceDescription: 'ATX mid tower', supportedMotherboardFormFactors: ['ATX'] },
  }
  const liquidInSmallCase = checkBuild(compatibleBuild({ cooler: part('cooler-07'), case: caseWithoutRadiatorData }))
  assert.equal(liquidInSmallCase.noKnownConflicts, true)
  assert.equal(liquidInSmallCase.compatible, false)
  assert.ok(liquidInSmallCase.warnings.some((issue) => issue.code === 'radiator-clearance'))
  assert.ok(liquidInSmallCase.infos.some((issue) => issue.code === 'data-limits' && /GPU length/i.test(issue.detail)))

  const liquidInListedCase = checkBuild(compatibleBuild({ cooler: part('cooler-07'), case: part('case-09') }))
  assert.equal(liquidInListedCase.warnings.some((issue) => issue.code === 'radiator-clearance'), false)

  const issueOrder = liquidInSmallCase.issues.map((issue) => issue.severity)
  const sorted = [...issueOrder].sort((left, right) => ({ error: 0, warning: 1, info: 2 })[left] - ({ error: 0, warning: 1, info: 2 })[right])
  assert.deepEqual(issueOrder, sorted)
})

test('recommendations respect budget, compatibility, uniqueness, and minimums', () => {
  const tooSmall = generateRecommendations(PARTS, { budget: 0, useCase: 'gaming' })
  const minimumBudget = tooSmall.minimumBudget
  assert.ok(minimumBudget > 0)
  assert.deepEqual(tooSmall.builds, [])
  assert.match(tooSmall.message, new RegExp(`\\$${minimumBudget}`))

  const underMinimum = generateRecommendations(PARTS, { budget: minimumBudget - 1, useCase: 'gaming' })
  assert.equal(underMinimum.builds.length, 0)
  assert.equal(underMinimum.minimumBudget, minimumBudget)
  assert.match(underMinimum.message, new RegExp(`starts at about \\$${minimumBudget}`))

  for (const useCase of RECOMMENDATION_USE_CASES) {
    const result = generateRecommendations(PARTS, { budget: 1200, useCase: useCase.id })
    assert.ok(result.builds.length >= 1, `expected plans for ${useCase.id}`)
    assert.ok(result.builds.length <= 3)
    const signatures = new Set()
    let previousTotal = Infinity
    for (const build of result.builds) {
      assert.equal(build.evaluation.complete, true)
      assert.equal(build.evaluation.noKnownConflicts, true)
      assert.equal(build.useCaseId, useCase.id)
      assert.ok(build.total <= 1200)
      assert.equal(build.remaining, 1200 - build.total)
      assert.equal(build.slotItems.length, 8)
      assert.equal(build.reasons.length, 8)
      assert.equal(build.items.cpu.category, 'Processor')
      assert.ok(build.total <= previousTotal, 'builds sorted from highest to lowest total')
      previousTotal = build.total
      assert.equal(signatures.has(build.signature), false, 'signatures must be unique')
      signatures.add(build.signature)
    }
  }

  const large = generateRecommendations(PARTS, { budget: 20000, useCase: 'motion-graphics' })
  assert.ok(large.builds.length >= 1)
  assert.ok(large.builds.every((build) => build.evaluation.complete && build.evaluation.noKnownConflicts && build.total <= 20000))

  const fallbackUse = generateRecommendations(PARTS, { budget: 1000, useCase: 'not-a-use-case' })
  assert.equal(fallbackUse.useCase.id, 'general')

  const aliasUse = generateRecommendations(PARTS, { budget: 1200, useCase: 'content' })
  assert.equal(aliasUse.useCase.id, 'video-editing')
})

test('suitability compares demo metrics and distinguishes illustrative profiles', () => {
  const video = PROFILES.find((profile) => profile.id === 'video-editing')
  const shooter = PROFILES.find((profile) => profile.id === 'competitive-shooter')

  assert.equal(evaluateSuitability({}, null).overall, 'no-profile')
  assert.equal(evaluateSuitability({}, video).overall, 'no-build')
  assert.equal(evaluateSuitability({ cpu: part('cpu-03') }, video).overall, 'incomplete')

  const lowBuild = compatibleBuild({
    cpu: { ...part('cpu-01'), specs: { ...part('cpu-01').specs, cores: 2 } },
    gpu: { ...part('gpu-01'), specs: { ...part('gpu-01').specs, vramGB: 2 } },
    memory: { ...part('memory-01'), specs: { ...part('memory-01').specs, capacityGB: 4 } },
    storage: { ...part('storage-02'), specs: { ...part('storage-02').specs, capacityGB: 2000 } },
  })
  const low = evaluateSuitability(lowBuild, video)
  assert.equal(low.overall, 'below-minimum')
  const lowRows = Object.fromEntries(low.rows.map((row) => [row.key, row.status]))
  assert.equal(lowRows.cpuCores, 'below-minimum')
  assert.equal(lowRows.gpuVramGB, 'below-minimum')
  assert.equal(lowRows.ramGB, 'below-minimum')
  assert.equal(lowRows.storageGB, 'meets-recommended')

  const midBuild = compatibleBuild({
    cpu: part('cpu-03'),
    motherboard: part('motherboard-03'),
    gpu: part('gpu-04'),
    memory: part('memory-03'),
    storage: part('storage-03'),
  })
  const mid = evaluateSuitability(midBuild, video)
  assert.equal(mid.overall, 'meets-minimum')
  const midRows = Object.fromEntries(mid.rows.map((row) => [row.key, row.status]))
  assert.equal(midRows.cpuCores, 'meets-minimum')
  assert.equal(midRows.gpuVramGB, 'meets-recommended')
  assert.equal(midRows.ramGB, 'meets-recommended')
  assert.equal(midRows.storageGB, 'meets-recommended')

  const strong = evaluateSuitability(compatibleBuild({
    cpu: part('cpu-04'),
    motherboard: part('motherboard-03'),
    gpu: part('gpu-03'),
    memory: part('memory-05'),
    storage: part('storage-03'),
  }), shooter)
  assert.equal(strong.overall, 'meets-recommended')
  assert.ok(strong.rows.every((row) => row.status === 'meets-recommended'))
  assert.match(video.notes, /Simplified FORGE estimates/i)
})

test('related groups use socket, form factor, memory, and category rules', () => {
  const cpuGroups = getRelatedGroups(part('cpu-03'), PARTS)
  const boards = cpuGroups.find((group) => group.title === 'Potential motherboard matches')
  const coolers = cpuGroups.find((group) => group.title === 'Potential cooler matches')
  assert.ok(boards.items.length > 0)
  assert.ok(boards.items.every((board) => parsePart(board).socket === 'AM5'))
  assert.ok(boards.items.length <= 4)
  assert.ok(coolers.items.every((cooler) => parsePart(cooler).sockets.includes('AM5')))
  assert.equal(coolers.items.some((cooler) => cooler.id === 'cooler-08'), false)

  const boardGroups = getRelatedGroups(part('motherboard-02'), PARTS)
  const cases = boardGroups.find((group) => group.title === 'Cases listing this board form factor')
  assert.ok(cases.items.length > 0)
  assert.ok(cases.items.every((item) => parsePart(item).supportedFormFactors.includes(parsePart(part('motherboard-02')).formFactor)))

  const memoryGroups = getRelatedGroups(part('memory-03'), PARTS)
  const memoryBoards = memoryGroups.find((group) => group.title === 'Motherboards listing matching memory generation')
  assert.ok(memoryBoards.items.every((board) => parsePart(board).memoryType === 'DDR5'))
})
