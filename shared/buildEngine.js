import { formatPartSpecs } from './catalog.js'

export const BUILD_SLOTS = [
  { key: 'cpu', label: 'Processor', shortLabel: 'CPU', category: 'Processor', required: true },
  { key: 'motherboard', label: 'Motherboard', shortLabel: 'Motherboard', category: 'Motherboard', required: true },
  { key: 'cooler', label: 'CPU Cooler', shortLabel: 'Cooler', category: 'CPU Cooler', required: true },
  { key: 'memory', label: 'Memory', shortLabel: 'RAM', category: 'Memory', required: true },
  { key: 'gpu', label: 'Graphics Card', shortLabel: 'GPU', category: 'Graphics card', required: true },
  { key: 'storage', label: 'Storage', shortLabel: 'Storage', category: 'Storage', required: true },
  { key: 'psu', label: 'Power Supply', shortLabel: 'PSU', category: 'Power supply', required: true },
  { key: 'case', label: 'Case', shortLabel: 'Case', category: 'Computer case', required: true },
]

export const SLOT_BY_KEY = Object.fromEntries(BUILD_SLOTS.map((slot) => [slot.key, slot]))

const CATEGORY_TO_SLOT = {
  processor: 'cpu',
  'graphics card': 'gpu',
  motherboard: 'motherboard',
  memory: 'memory',
  storage: 'storage',
  'power supply': 'psu',
  'computer case': 'case',
  'cpu cooler': 'cooler',
}

export const RECOMMENDATION_USE_CASES = [
  {
    id: 'gaming',
    label: 'Gaming',
    description: 'Favors graphics memory, then processor and memory headroom for smooth play.',
    priority: ['gpu', 'cpu', 'memory', 'storage', 'psu', 'cooler', 'case', 'motherboard'],
    weights: { gpu: 0.38, cpu: 0.18, memory: 0.08, storage: 0.09, psu: 0.08, cooler: 0.06, case: 0.06, motherboard: 0.07 },
  },
  {
    id: 'video-editing',
    label: 'Video editing',
    description: 'Prioritizes processor cores, fast storage, and graphics acceleration for timelines and exports.',
    priority: ['cpu', 'gpu', 'storage', 'memory', 'psu', 'cooler', 'case', 'motherboard'],
    weights: { cpu: 0.23, gpu: 0.20, memory: 0.13, storage: 0.18, cooler: 0.06, psu: 0.07, case: 0.05, motherboard: 0.08 },
  },
  {
    id: 'motion-graphics',
    label: 'Motion graphics & animation',
    description: 'Balances processor threads, graphics acceleration, memory, and project storage for animation work.',
    priority: ['cpu', 'gpu', 'memory', 'storage', 'psu', 'cooler', 'case', 'motherboard'],
    weights: { cpu: 0.22, gpu: 0.24, memory: 0.14, storage: 0.14, psu: 0.07, cooler: 0.06, case: 0.05, motherboard: 0.08 },
  },
  {
    id: 'graphic-design',
    label: 'Graphic design & photo',
    description: 'Favors a responsive processor, memory headroom, fast storage, and a capable display GPU.',
    priority: ['cpu', 'memory', 'storage', 'gpu', 'motherboard', 'psu', 'cooler', 'case'],
    weights: { cpu: 0.20, gpu: 0.18, memory: 0.13, storage: 0.15, psu: 0.08, cooler: 0.06, case: 0.07, motherboard: 0.13 },
  },
  {
    id: '3d-modeling',
    label: '3D modeling & CAD',
    description: 'Prioritizes graphics memory and processor cores, then generous memory and fast project storage.',
    priority: ['gpu', 'cpu', 'memory', 'storage', 'motherboard', 'psu', 'cooler', 'case'],
    weights: { cpu: 0.20, gpu: 0.26, memory: 0.16, storage: 0.10, psu: 0.08, cooler: 0.05, case: 0.05, motherboard: 0.10 },
  },
  {
    id: 'audio-production',
    label: 'Audio production',
    description: 'Focuses on processor threads, memory, quiet cooling, and fast storage for large sessions and sample libraries.',
    priority: ['cpu', 'memory', 'storage', 'cooler', 'gpu', 'psu', 'case', 'motherboard'],
    weights: { cpu: 0.27, gpu: 0.08, memory: 0.16, storage: 0.19, psu: 0.08, cooler: 0.09, case: 0.06, motherboard: 0.07 },
  },
  {
    id: 'software-development',
    label: 'Software development',
    description: 'Balances processor threads with generous memory and storage for tooling and virtual machines.',
    priority: ['cpu', 'memory', 'storage', 'gpu', 'psu', 'cooler', 'case', 'motherboard'],
    weights: { cpu: 0.24, memory: 0.14, storage: 0.18, gpu: 0.12, psu: 0.08, cooler: 0.06, case: 0.08, motherboard: 0.10 },
  },
  {
    id: 'general',
    label: 'Everyday & office',
    description: 'Starts with responsive storage and memory, then balances the rest of the platform.',
    priority: ['storage', 'memory', 'cpu', 'gpu', 'psu', 'cooler', 'case', 'motherboard'],
    weights: { storage: 0.18, memory: 0.13, cpu: 0.17, gpu: 0.17, psu: 0.09, cooler: 0.08, case: 0.09, motherboard: 0.09 },
  },
]

const USE_CASE_ALIASES = {
  content: 'video-editing',
  development: 'software-development',
  everyday: 'general',
  'everyday-office': 'general',
  photo: 'graphic-design',
  'photo-editing': 'graphic-design',
  '3d-cad': '3d-modeling',
  '3d': '3d-modeling',
  editing: 'video-editing',
  motion: 'motion-graphics',
  audio: 'audio-production',
}

export function resolveRecommendationUseCase(useCase) {
  const id = USE_CASE_ALIASES[useCase] ?? useCase
  return RECOMMENDATION_USE_CASES.find((item) => item.id === id)
    ?? RECOMMENDATION_USE_CASES[RECOMMENDATION_USE_CASES.length - 1]
}

const FORM_FACTOR_SUPPORT = {
  'E-ATX': ['E-ATX', 'ATX', 'Micro-ATX', 'Mini-ITX'],
  ATX: ['ATX', 'Micro-ATX', 'Mini-ITX'],
  'Micro-ATX': ['Micro-ATX', 'Mini-ITX'],
  'Mini-ITX': ['Mini-ITX'],
}

const SEVERITY_ORDER = { error: 0, warning: 1, info: 2 }
const parsedCache = new WeakMap()

export function parsePrice(price) {
  return Number(String(price).replace(/[^\d.]/g, '')) || 0
}

export function formatUSD(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)
}

export function formatCapacity(gb) {
  if (!gb) return 'N/A'
  if (gb >= 1024) {
    const tb = gb / 1024
    return `${Number.isInteger(tb) ? tb : tb.toFixed(1)} TB`
  }
  return `${gb} GB`
}

export function categoryToSlot(category) {
  return CATEGORY_TO_SLOT[String(category || '').toLowerCase()] ?? null
}

export function extractSockets(text) {
  const matches = String(text || '').match(/\bAM[45]\b|\bLGA(?:\s?\d{3,4})?\b/gi) ?? []
  return [...new Set(matches.map((match) => match.replace(/\s+/g, '').toUpperCase()))]
}

export function isSocketMatch(left, right) {
  if (!left || !right) return false
  if (left === right) return true
  const leftLga = left.startsWith('LGA')
  const rightLga = right.startsWith('LGA')
  return (left === 'LGA' && rightLga) || (right === 'LGA' && leftLga)
}

export function socketsMatch(cpuSocket, supportedSockets = []) {
  return supportedSockets.some((socket) => isSocketMatch(cpuSocket, socket))
}

export function extractFormFactor(text) {
  const upper = String(text || '').toUpperCase()
  if (upper.includes('E-ATX')) return 'E-ATX'
  if (upper.includes('MICRO-ATX')) return 'Micro-ATX'
  if (upper.includes('MINI-ITX')) return 'Mini-ITX'
  if (upper.includes('ATX')) return 'ATX'
  return null
}

function numberFrom(text, pattern) {
  const match = String(text || '').match(pattern)
  return match ? Number(match[1].replace(/,/g, '')) : null
}

export function parsePart(part) {
  if (!part) return null
  if (parsedCache.has(part)) return parsedCache.get(part)

  const structuredSpecs = part.specs && typeof part.specs === 'object' && !Array.isArray(part.specs)
    ? part.specs
    : {}
  const slot = categoryToSlot(part.category)
  const declaredSockets = [
    ...(typeof structuredSpecs.socket === 'string' ? [structuredSpecs.socket] : []),
    ...(Array.isArray(structuredSpecs.socketSupport) ? structuredSpecs.socketSupport : []),
  ]
  const sockets = [...new Set(declaredSockets.filter((value) => typeof value === 'string'))]
  const canonicalFormFactor = (value) => {
    const normalized = String(value || '').toLowerCase().replace(/[\s_-]/g, '')
    if (normalized === 'matx' || normalized === 'microatx') return 'Micro-ATX'
    if (normalized === 'miniitx') return 'Mini-ITX'
    if (normalized === 'eatx') return 'E-ATX'
    if (normalized === 'atx') return 'ATX'
    return null
  }
  const supportedFormFactors = Array.isArray(structuredSpecs.supportedMotherboardFormFactors)
    ? structuredSpecs.supportedMotherboardFormFactors.map(canonicalFormFactor).filter(Boolean)
    : []
  const attributes = {
    slot,
    sockets,
    socket: sockets[0] ?? null,
    formFactor: canonicalFormFactor(structuredSpecs.formFactor) ?? extractFormFactor(structuredSpecs.sourceDescription),
    supportedFormFactors,
    memoryType: structuredSpecs.memoryType ?? null,
    cpuCores: structuredSpecs.cores ?? null,
    vramGB: structuredSpecs.vramGB ?? null,
    ramGB: structuredSpecs.capacityGB ?? null,
    storageGB: structuredSpecs.capacityGB ?? null,
    watts: structuredSpecs.wattageW ?? structuredSpecs.maxPowerW ?? null,
    cpuMaxPowerW: structuredSpecs.maxPowerW ?? null,
    radiatorMM: structuredSpecs.radiatorSizeMm ?? null,
    coolerHeightMM: structuredSpecs.heightMm ?? null,
    radiatorSupportMm: Array.isArray(structuredSpecs.radiatorSupportMm) ? structuredSpecs.radiatorSupportMm : [],
    radiatorMaxMM: Array.isArray(structuredSpecs.radiatorSupportMm) && structuredSpecs.radiatorSupportMm.length
      ? Math.max(...structuredSpecs.radiatorSupportMm)
      : null,
    gpuLengthMM: structuredSpecs.lengthMm ?? null,
    gpuBoardPowerW: structuredSpecs.boardPowerW ?? null,
    gpuRecommendedPsuW: structuredSpecs.recommendedPsuW ?? null,
    powerConnectors: Array.isArray(structuredSpecs.powerConnectors) ? structuredSpecs.powerConnectors : [],
    caseGpuClearanceMM: structuredSpecs.gpuClearanceMm ?? null,
    caseCoolerClearanceMM: structuredSpecs.cpuCoolerClearanceMm ?? null,
    casePsuClearanceMM: structuredSpecs.psuLengthClearanceMm ?? null,
    memoryHeightMM: structuredSpecs.heightMm ?? null,
  }

  parsedCache.set(part, attributes)
  return attributes
}

function makeIssue(severity, code, title, detail, slots = []) {
  return { severity, code, title, detail, slots }
}

function specsFor(part) {
  return part?.specs && typeof part.specs === 'object' && !Array.isArray(part.specs) ? part.specs : {}
}

function makeRule(ruleId, status, items, explanation, technicalReason, missingInformation = [], specsUsed = {}) {
  const componentIds = items
    .filter((entry) => entry?.id)
    .map((entry) => entry.id)
  const verificationStatuses = items
    .filter((entry) => entry?.verification)
    .map((entry) => entry.verification.status)
  const confidence = verificationStatuses.length === 0
    ? 'unknown'
    : verificationStatuses.every((value) => value === 'manufacturer_source_linked')
      ? 'manufacturer-linked-source-not-sku-validated'
      : 'catalog-seeded-or-source-validation-required'
  return {
    ruleId,
    status,
    componentIds,
    components: [...new Set(componentIds)],
    confidence,
    explanation,
    technicalReason,
    missingInformation,
    specsUsed,
  }
}

export function checkBuild(selected = {}) {
  const items = {}
  const parsed = {}
  for (const slot of BUILD_SLOTS) {
    items[slot.key] = selected?.[slot.key] ?? null
    parsed[slot.key] = items[slot.key] ? parsePart(items[slot.key]) : null
  }

  const errors = []
  const warnings = []
  const infos = []
  const rules = []
  const missingSlots = BUILD_SLOTS.filter((slot) => slot.required && !items[slot.key]).map((slot) => slot.key)

  if (missingSlots.length) {
    const labels = missingSlots.map((key) => SLOT_BY_KEY[key].label)
    warnings.push(makeIssue(
      'warning',
      'missing-parts',
      'Build is not complete yet',
      `Still needed: ${labels.join(', ')}.`,
      missingSlots,
    ))
  }
  rules.push(makeRule(
    'build-completeness',
    missingSlots.length ? 'unknown' : 'compatible',
    Object.values(items).filter(Boolean),
    missingSlots.length
      ? `The build is incomplete; still needed: ${missingSlots.map((key) => SLOT_BY_KEY[key].label).join(', ')}.`
      : 'All eight required component slots are selected.',
    missingSlots.length ? 'Required slots are not populated.' : 'Complete selection in every required slot.',
    missingSlots.map((key) => `${SLOT_BY_KEY[key].label} selection`),
    { missingSlots },
  ))

  const cpu = parsed.cpu
  const motherboard = parsed.motherboard
  const cooler = parsed.cooler
  const memory = parsed.memory
  const pcCase = parsed.case
  const gpu = parsed.gpu
  const psu = parsed.psu

  function pairRule(ruleId, status, leftKey, rightKey, explanation, technicalReason, missing = [], specsUsed = {}, extraKeys = []) {
    const componentItems = [items[leftKey], items[rightKey], ...extraKeys.map((key) => items[key])]
    const rule = makeRule(ruleId, status, componentItems, explanation, technicalReason, missing, specsUsed)
    rules.push(rule)
    if (status === 'incompatible') errors.push(makeIssue('error', ruleId, explanation, technicalReason, [leftKey, rightKey].filter(Boolean)))
    if (status === 'warning') warnings.push(makeIssue('warning', ruleId, explanation, technicalReason, [leftKey, rightKey].filter(Boolean)))
    if (status === 'unknown') {
      const issueCode = ruleId === 'radiator-clearance' ? ruleId : (ruleId === 'memory-type' ? 'memory-type-unknown' : `${ruleId}-unknown`)
      warnings.push(makeIssue('warning', issueCode, explanation, technicalReason, [leftKey, rightKey].filter(Boolean)))
    }
  }

  if (cpu && motherboard) {
    if (!cpu.socket || !motherboard.socket) {
      pairRule('cpu-motherboard-socket', 'unknown', 'cpu', 'motherboard',
        'Processor/motherboard socket compatibility is not confirmed.',
        'One or both socket fields are missing.',
        ['Processor socket', 'Motherboard socket'].filter((_, index) => index === 0 ? !cpu.socket : !motherboard.socket),
        { cpuSocket: cpu.socket, motherboardSocket: motherboard.socket })
    } else if (!isSocketMatch(cpu.socket, motherboard.socket)) {
      pairRule('cpu-motherboard-socket', 'incompatible', 'cpu', 'motherboard',
        'Processor and motherboard sockets do not match.',
        `${items.cpu.name} lists ${cpu.socket}; ${items.motherboard.name} lists ${motherboard.socket}.`,
        [], { cpuSocket: cpu.socket, motherboardSocket: motherboard.socket })
    } else {
      pairRule('cpu-motherboard-socket', 'compatible', 'cpu', 'motherboard',
        'Processor and motherboard sockets match.',
        `Both explicit socket fields are ${cpu.socket}.`, [], { cpuSocket: cpu.socket, motherboardSocket: motherboard.socket })
    }
  }

  if (cpu && cooler) {
    if (!cpu.socket || !cooler.sockets.length) {
      pairRule('cooler-socket', 'unknown', 'cpu', 'cooler',
        'CPU cooler socket support is not confirmed.',
        'The CPU socket or cooler supported-socket list is missing.',
        ['CPU socket', 'Cooler socketSupport'].filter((_, index) => index === 0 ? !cpu.socket : !cooler.sockets.length),
        { cpuSocket: cpu.socket, coolerSocketSupport: cooler.sockets })
    } else if (!socketsMatch(cpu.socket, cooler.sockets)) {
      pairRule('cooler-socket', 'incompatible', 'cpu', 'cooler',
        'CPU cooler does not support this processor socket.',
        `${items.cooler.name} lists ${cooler.sockets.join(', ')}; ${items.cpu.name} uses ${cpu.socket}.`,
        [], { cpuSocket: cpu.socket, coolerSocketSupport: cooler.sockets })
    } else {
      pairRule('cooler-socket', 'compatible', 'cpu', 'cooler',
        'CPU cooler lists support for this processor socket.',
        `${items.cooler.name} includes ${cpu.socket} in its explicit socketSupport field.`,
        [], { cpuSocket: cpu.socket, coolerSocketSupport: cooler.sockets })
    }
  }

  if (motherboard && pcCase) {
    if (!motherboard.formFactor || !pcCase.supportedFormFactors.length) {
      pairRule('motherboard-case-form-factor', 'unknown', 'motherboard', 'case',
        'Motherboard/case form-factor fit is not confirmed.',
        'The motherboard form factor or case supportedMotherboardFormFactors field is missing.',
        ['Motherboard formFactor', 'Case supportedMotherboardFormFactors'].filter((_, index) => index === 0 ? !motherboard.formFactor : !pcCase.supportedFormFactors.length),
        { motherboardFormFactor: motherboard.formFactor, caseSupportedFormFactors: pcCase.supportedFormFactors })
    } else if (!pcCase.supportedFormFactors.includes(motherboard.formFactor)) {
      pairRule('motherboard-case-form-factor', 'incompatible', 'motherboard', 'case',
        'Motherboard does not fit this case.',
        `${items.motherboard.name} is ${motherboard.formFactor}; ${items.case.name} does not explicitly list it.`,
        [], { motherboardFormFactor: motherboard.formFactor, caseSupportedFormFactors: pcCase.supportedFormFactors })
    } else {
      pairRule('motherboard-case-form-factor', 'compatible', 'motherboard', 'case',
        'Motherboard form factor fits this case.',
        `The case explicitly lists ${motherboard.formFactor}.`,
        [], { motherboardFormFactor: motherboard.formFactor, caseSupportedFormFactors: pcCase.supportedFormFactors })
    }
  }

  if (memory && motherboard) {
    if (!memory.memoryType || !motherboard.memoryType) {
      pairRule('memory-type', 'unknown', 'memory', 'motherboard',
        'Memory generation compatibility is not confirmed.',
        'The memory or motherboard memoryType field is missing.',
        ['Memory memoryType', 'Motherboard memoryType'].filter((_, index) => index === 0 ? !memory.memoryType : !motherboard.memoryType),
        { memoryType: memory.memoryType, motherboardMemoryType: motherboard.memoryType })
    } else if (memory.memoryType !== motherboard.memoryType) {
      pairRule('memory-type', 'incompatible', 'memory', 'motherboard',
        'Memory generation does not match the motherboard.',
        `Memory explicitly lists ${memory.memoryType}; motherboard explicitly lists ${motherboard.memoryType}.`,
        [], { memoryType: memory.memoryType, motherboardMemoryType: motherboard.memoryType })
    } else {
      pairRule('memory-type', 'compatible', 'memory', 'motherboard',
        'Memory generation matches the motherboard.',
        `Both explicit memoryType fields are ${memory.memoryType}.`,
        [], { memoryType: memory.memoryType, motherboardMemoryType: motherboard.memoryType })
    }
  }

  if (cooler && pcCase) {
    if (cooler.radiatorMM) {
      if (!pcCase.radiatorSupportMm.length) {
        pairRule('radiator-clearance', 'unknown', 'cooler', 'case',
          'Radiator clearance is not confirmed.',
          'The cooler radiator size is listed, but the case radiatorSupportMm field is missing.',
          ['Case radiatorSupportMm'], { coolerRadiatorSizeMm: cooler.radiatorMM, caseRadiatorSupportMm: pcCase.radiatorSupportMm })
      } else if (!pcCase.radiatorSupportMm.includes(cooler.radiatorMM)) {
        pairRule('radiator-clearance', 'incompatible', 'cooler', 'case',
          'Radiator size is not explicitly supported by this case.',
          `${items.cooler.name} uses ${cooler.radiatorMM} mm; case lists ${pcCase.radiatorSupportMm.join(', ')} mm.`,
          [], { coolerRadiatorSizeMm: cooler.radiatorMM, caseRadiatorSupportMm: pcCase.radiatorSupportMm })
      } else {
        pairRule('radiator-clearance', 'compatible', 'cooler', 'case',
          'Listed radiator size is supported by this case.',
          `Case radiatorSupportMm explicitly includes ${cooler.radiatorMM} mm.`,
          [], { coolerRadiatorSizeMm: cooler.radiatorMM, caseRadiatorSupportMm: pcCase.radiatorSupportMm })
      }
    }
  }

  if (gpu && pcCase) {
    if (!gpu.gpuLengthMM || !pcCase.caseGpuClearanceMM) {
      pairRule('gpu-length-clearance', 'unknown', 'gpu', 'case',
        'GPU length clearance is not confirmed.',
        'GPU length or case GPU-clearance fields are missing.',
        ['GPU lengthMm', 'Case gpuClearanceMm'].filter((_, index) => index === 0 ? !gpu.gpuLengthMM : !pcCase.caseGpuClearanceMM),
        { gpuLengthMm: gpu.gpuLengthMM, caseGpuClearanceMm: pcCase.caseGpuClearanceMM })
    } else if (gpu.gpuLengthMM > pcCase.caseGpuClearanceMM) {
      pairRule('gpu-length-clearance', 'incompatible', 'gpu', 'case',
        'GPU length exceeds listed case clearance.',
        `${gpu.gpuLengthMM} mm GPU length exceeds ${pcCase.caseGpuClearanceMM} mm case clearance.`,
        [], { gpuLengthMm: gpu.gpuLengthMM, caseGpuClearanceMm: pcCase.caseGpuClearanceMM })
    } else {
      pairRule('gpu-length-clearance', 'compatible', 'gpu', 'case',
        'GPU length is within listed case clearance.',
        `${gpu.gpuLengthMM} mm <= ${pcCase.caseGpuClearanceMM} mm.`,
        [], { gpuLengthMm: gpu.gpuLengthMM, caseGpuClearanceMm: pcCase.caseGpuClearanceMM })
    }
  }

  if (cooler && pcCase && !cooler.radiatorMM) {
    if (!cooler.coolerHeightMM || !pcCase.caseCoolerClearanceMM) {
      pairRule('cooler-height-clearance', 'unknown', 'cooler', 'case',
        'Air-cooler height clearance is not confirmed.',
        'The cooler height or case CPU-cooler clearance field is missing.',
        ['Cooler heightMm', 'Case cpuCoolerClearanceMm'].filter((_, index) => index === 0 ? !cooler.coolerHeightMM : !pcCase.caseCoolerClearanceMM),
        { coolerHeightMm: cooler.coolerHeightMM, caseCoolerClearanceMm: pcCase.caseCoolerClearanceMM })
    } else if (cooler.coolerHeightMM > pcCase.caseCoolerClearanceMM) {
      pairRule('cooler-height-clearance', 'incompatible', 'cooler', 'case',
        'Air-cooler height exceeds listed case clearance.',
        `${cooler.coolerHeightMM} mm cooler exceeds ${pcCase.caseCoolerClearanceMM} mm clearance.`,
        [], { coolerHeightMm: cooler.coolerHeightMM, caseCoolerClearanceMm: pcCase.caseCoolerClearanceMM })
    } else {
      pairRule('cooler-height-clearance', 'compatible', 'cooler', 'case',
        'Air-cooler height is within listed case clearance.',
        `${cooler.coolerHeightMM} mm <= ${pcCase.caseCoolerClearanceMM} mm.`,
        [], { coolerHeightMm: cooler.coolerHeightMM, caseCoolerClearanceMm: pcCase.caseCoolerClearanceMM })
    }
  }

  if (cpu && gpu && psu) {
    if (cpu.cpuMaxPowerW == null || gpu.gpuBoardPowerW == null || psu.watts == null) {
      pairRule('power-estimate', 'unknown', 'psu', 'gpu',
        'Combined power capacity cannot be fully estimated.',
        'CPU maxPowerW, GPU boardPowerW, and/or PSU wattage is missing.',
        ['CPU maxPowerW', 'GPU boardPowerW', 'PSU wattageW'].filter((_, index) => [cpu.cpuMaxPowerW, gpu.gpuBoardPowerW, psu.watts][index] == null),
        { cpuMaxPowerW: cpu.cpuMaxPowerW, gpuBoardPowerW: gpu.gpuBoardPowerW, psuWattageW: psu.watts }, ['cpu'])
    } else {
      const knownEstimate = cpu.cpuMaxPowerW + gpu.gpuBoardPowerW
      if (knownEstimate > psu.watts) {
        pairRule('power-estimate', 'incompatible', 'psu', 'gpu',
          'Listed CPU and GPU power exceeds PSU wattage.',
          `A partial estimate sums CPU ${cpu.cpuMaxPowerW} W + GPU ${gpu.gpuBoardPowerW} W = ${knownEstimate} W, above ${psu.watts} W; other components and transient loads are not included.`,
          [], { cpuMaxPowerW: cpu.cpuMaxPowerW, gpuBoardPowerW: gpu.gpuBoardPowerW, psuWattageW: psu.watts, partialEstimateW: knownEstimate }, ['cpu'])
      } else {
        pairRule('power-estimate', 'warning', 'psu', 'gpu',
          'A partial power estimate is within PSU wattage.',
          `A partial estimate is ${knownEstimate} W vs ${psu.watts} W; motherboard, storage, cooling, and transient loads are not known.`,
          ['Other component power draw', 'Transient/spike data'], { cpuMaxPowerW: cpu.cpuMaxPowerW, gpuBoardPowerW: gpu.gpuBoardPowerW, psuWattageW: psu.watts, partialEstimateW: knownEstimate }, ['cpu'])
      }
    }
  }

  if (gpu && psu) {
    if (!gpu.powerConnectors.length) {
      pairRule('gpu-psu-connectors', 'unknown', 'gpu', 'psu',
        'GPU/PSU connector compatibility is not confirmed.',
        'GPU powerConnectors is missing.',
        ['GPU powerConnectors'], { gpuPowerConnectors: gpu.powerConnectors, psuConnectorData: null })
    } else if (specsFor(items.psu).powerConnectors && Array.isArray(specsFor(items.psu).powerConnectors)) {
      const psuConnectors = specsFor(items.psu).powerConnectors
      const missing = gpu.powerConnectors.filter((connector) => !psuConnectors.includes(connector))
      pairRule('gpu-psu-connectors', missing.length ? 'incompatible' : 'compatible', 'gpu', 'psu',
        missing.length ? 'PSU does not list required GPU connectors.' : 'Listed GPU and PSU connector fields agree.',
        missing.length ? `GPU requires ${gpu.powerConnectors.join(', ')}; PSU lists ${psuConnectors.join(', ')}.` : `GPU requires ${gpu.powerConnectors.join(', ')}; PSU explicitly lists compatible entries.`,
        [], { gpuPowerConnectors: gpu.powerConnectors, psuPowerConnectors: psuConnectors })
    } else {
      pairRule('gpu-psu-connectors', 'unknown', 'gpu', 'psu',
        'GPU/PSU connector compatibility is not confirmed.',
        'The PSU does not list available power connector outputs.',
        ['PSU power connector outputs'], { gpuPowerConnectors: gpu.powerConnectors, psuPowerConnectors: null })
    }
  }

  if (Object.values(items).some(Boolean)) {
    infos.push(makeIssue(
      'info',
      'data-limits',
      'Unsupported or incomplete checks are disclosed',
      'GPU length, air-cooler height, BIOS compatibility, memory QVL/speed, M.2 lane sharing, RAM/cooler interference, PSU cable count, fan interference, regional revisions, and real component power draws are not established from the listed fields.',
    ))
  }

  const issues = [...errors, ...warnings, ...infos].sort(
    (left, right) => SEVERITY_ORDER[left.severity] - SEVERITY_ORDER[right.severity],
  )

  const total = BUILD_SLOTS.reduce((sum, slot) => sum + (items[slot.key] ? parsePrice(items[slot.key].price) : 0), 0)
  const metrics = {
    cpuCores: cpu?.cpuCores ?? 0,
    gpuVramGB: parsed.gpu?.vramGB ?? 0,
    ramGB: memory?.ramGB ?? 0,
    storageGB: parsed.storage?.storageGB ?? 0,
    psuWatts: parsed.psu?.watts ?? 0,
  }
  const incompatibleRules = rules.filter((rule) => rule.status === 'incompatible')
  const unknownRules = rules.filter((rule) => rule.status === 'unknown')
  const warningRules = rules.filter((rule) => rule.status === 'warning')
  const noKnownConflicts = incompatibleRules.length === 0
  const complete = missingSlots.length === 0
  const usable = complete && noKnownConflicts
  const skuVerificationComplete = Object.values(items)
    .filter(Boolean)
    .every((item) => item.verification?.status === 'sku_verified')
  const compatible = complete && noKnownConflicts && unknownRules.length === 0 && warningRules.length === 0 && skuVerificationComplete
  const compatibilityStatus = !complete
    ? 'incomplete'
    : !noKnownConflicts
      ? 'incompatible'
      : compatible
        ? 'compatible'
        : 'needs-review'

  return {
    items,
    parsed,
    issues,
    errors,
    warnings,
    infos,
    ruleResults: rules,
    compatibilityRules: rules,
    missingSlots,
    complete,
    noKnownConflicts,
    usable,
    compatible,
    compatibilityStatus,
    skuVerificationComplete,
    incompatibleRules,
    unknownRules,
    warningRules,
    verification: Object.fromEntries(Object.entries(items).filter(([, item]) => item).map(([key, item]) => [key, {
      status: item.verification?.status ?? 'unknown',
      sourceType: item.verification?.sourceType ?? 'unknown',
      sourceUrl: item.verification?.sourceUrl ?? null,
      note: item.verification?.note ?? null,
    }])),
    total,
    metrics,
  }
}

function isCandidateCompatible(slotKey, candidate, selected) {
  return checkBuild({ ...selected, [slotKey]: candidate }).noKnownConflicts
}

function cheapestCompatiblePool(parts) {
  const bySlot = Object.fromEntries(BUILD_SLOTS.map((slot) => [slot.key, []]))
  for (const part of parts) {
    const slot = categoryToSlot(part.category)
    if (slot) bySlot[slot].push(part)
  }
  for (const slot of BUILD_SLOTS) {
    bySlot[slot.key].sort((left, right) => parsePrice(left.price) - parsePrice(right.price))
  }
  return bySlot
}

function buildBaseOptions(bySlot) {
  const { cpu, motherboard, cooler, memory, storage, gpu, psu, case: cases } = bySlot
  if (![cpu, motherboard, cooler, memory, storage, gpu, psu, cases].every((list) => list.length)) return []

  const cheapestMemory = memory[0]
  const cheapestStorage = storage[0]
  const cheapestGpu = gpu[0]
  const cheapestPsu = psu[0]
  const fixedParts = [cheapestMemory, cheapestStorage, cheapestGpu, cheapestPsu]
  const fixedTotal = fixedParts.reduce((sum, part) => sum + parsePrice(part.price), 0)
  const options = []

  for (const cpuPart of cpu) {
    const cpuAttrs = parsePart(cpuPart)
    for (const boardPart of motherboard) {
      const boardAttrs = parsePart(boardPart)
      if (cpuAttrs.socket && boardAttrs.socket && !isSocketMatch(cpuAttrs.socket, boardAttrs.socket)) continue
      for (const coolerPart of cooler) {
        const coolerAttrs = parsePart(coolerPart)
        if (cpuAttrs.socket && coolerAttrs.sockets.length && !socketsMatch(cpuAttrs.socket, coolerAttrs.sockets)) continue
        for (const casePart of cases) {
          const caseAttrs = parsePart(casePart)
          if (boardAttrs.formFactor && caseAttrs.supportedFormFactors.length && !caseAttrs.supportedFormFactors.includes(boardAttrs.formFactor)) continue
          const selected = {
            cpu: cpuPart,
            motherboard: boardPart,
            cooler: coolerPart,
            case: casePart,
            memory: cheapestMemory,
            storage: cheapestStorage,
            gpu: cheapestGpu,
            psu: cheapestPsu,
          }
          const total = fixedTotal + [cpuPart, boardPart, coolerPart, casePart].reduce((sum, part) => sum + parsePrice(part.price), 0)
          options.push({ selected, total })
        }
      }
    }
  }

  return options.sort((left, right) => left.total - right.total)
}

function reasonForSlot(slotKey, part, useCase) {
  const attrs = parsePart(part)
  switch (slotKey) {
    case 'cpu':
      return `${attrs.cpuCores ?? 'Multi'}-core processor for ${useCase.label.toLowerCase()} workloads.`
    case 'gpu':
      return `${attrs.vramGB ?? 'N/A'} GB VRAM to cover the graphics target of this plan.`
    case 'memory':
      return `${attrs.ramGB ?? 'N/A'} GB ${attrs.memoryType ?? ''} kit for multitasking headroom.`.replace(/\s+/g, ' ').trim()
    case 'storage':
      return `${formatCapacity(attrs.storageGB)} of storage capacity for apps and projects.`
    case 'motherboard':
      return `${attrs.formFactor ?? 'Compatible'} board matched to the selected ${attrs.socket ?? 'CPU'} socket.`
    case 'cooler':
      return `Listed mounting support for ${attrs.sockets.join(', ') || 'the selected CPU socket'}.`
    case 'psu':
      return `${attrs.watts ?? 'N/A'} W unit; compare it with real component power requirements before buying.`
    case 'case':
      return `${attrs.formFactor ?? 'Compatible'} case supporting ${attrs.supportedFormFactors.join(', ')}.`
    default:
      return 'Selected to fit this planning budget.'
  }
}

function buildReasons(selected, useCase) {
  return BUILD_SLOTS.map((slot) => ({
    slot: slot.key,
    label: slot.label,
    partId: selected[slot.key]?.id,
    partName: selected[slot.key]?.name,
    reason: reasonForSlot(slot.key, selected[slot.key], useCase),
  }))
}

function uniquePriority(list) {
  return [...new Set(list)]
}

function normalizeWeights(weights) {
  const entries = Object.entries(weights).map(([key, value]) => [key, Math.max(0.04, value)])
  const total = entries.reduce((sum, [, value]) => sum + value, 0)
  return Object.fromEntries(entries.map(([key, value]) => [key, value / total]))
}

function futureWeights(baseWeights) {
  return normalizeWeights({
    ...baseWeights,
    memory: baseWeights.memory + 0.10,
    storage: baseWeights.storage + 0.08,
    psu: baseWeights.psu + 0.06,
    cooler: baseWeights.cooler + 0.03,
    gpu: baseWeights.gpu - 0.14,
    cpu: baseWeights.cpu - 0.08,
    case: baseWeights.case - 0.02,
    motherboard: baseWeights.motherboard - 0.03,
  })
}

function bestUpgradeWithin(slotKey, selected, allowance, bySlot) {
  const current = selected[slotKey]
  const currentPrice = parsePrice(current.price)
  const limit = currentPrice + allowance
  const candidates = (bySlot[slotKey] ?? [])
    .filter((part) => {
      const price = parsePrice(part.price)
      return price > currentPrice && price <= limit
    })
    .sort((left, right) => parsePrice(right.price) - parsePrice(left.price))
  return candidates.find((candidate) => isCandidateCompatible(slotKey, candidate, selected)) ?? null
}

export function generateRecommendations(parts, { budget, useCase } = {}) {
  const numericBudget = Math.floor(Number(budget) || 0)
  const selectedUseCase = resolveRecommendationUseCase(useCase)
  const bySlot = cheapestCompatiblePool(parts)
  const baseOptions = buildBaseOptions(bySlot)

  if (!baseOptions.length) {
    return {
      builds: [],
      minimumBudget: null,
      message: 'The catalog is missing a compatible base configuration. Check that all component categories are loaded.',
    }
  }

  const minimumBudget = baseOptions[0].total
  if (numericBudget < minimumBudget) {
    return {
      builds: [],
      minimumBudget,
      message: `A complete build with no detected hard conflicts starts at about ${formatUSD(minimumBudget)}. Increase the budget to see plans; unresolved checks may remain.`,
    }
  }

  const strategies = [
    {
      id: 'value',
      name: 'Best value',
      spendRatio: 0.9,
      priority: selectedUseCase.priority,
      weights: normalizeWeights(selectedUseCase.weights),
      summary: 'Balances upgrades for your use case while keeping a small reserve.',
    },
    {
      id: 'balanced',
      name: 'Balanced plan',
      spendRatio: 1,
      priority: selectedUseCase.priority,
      weights: normalizeWeights(selectedUseCase.weights),
      summary: 'Spreads the available budget across the parts that matter most for your use case.',
    },
    {
      id: 'future',
      name: 'Future-room plan',
      spendRatio: 1,
      priority: uniquePriority(['memory', 'storage', 'psu', 'cooler', ...selectedUseCase.priority]),
      weights: futureWeights(selectedUseCase.weights),
      summary: 'Upgrades memory, storage, and power headroom earlier for later expansion.',
    },
  ]

  const seen = new Set()
  const builds = []

  for (const strategy of strategies) {
    const spendCap = Math.floor(numericBudget * strategy.spendRatio)
    const base = baseOptions.find((option) => option.total <= spendCap)
    if (!base) continue

    const selected = { ...base.selected }
    let remainingForUpgrades = spendCap - base.total
    const discretionary = remainingForUpgrades

    for (const slotKey of strategy.priority) {
      const allowance = discretionary * (strategy.weights[slotKey] ?? 0)
      const next = bestUpgradeWithin(slotKey, selected, allowance, bySlot)
      if (next) {
        remainingForUpgrades -= parsePrice(next.price) - parsePrice(selected[slotKey].price)
        selected[slotKey] = next
      }
    }

    for (const slotKey of strategy.priority) {
      const next = bestUpgradeWithin(slotKey, selected, remainingForUpgrades, bySlot)
      if (next) {
        remainingForUpgrades -= parsePrice(next.price) - parsePrice(selected[slotKey].price)
        selected[slotKey] = next
      }
    }

    const evaluation = checkBuild(selected)
    const signature = BUILD_SLOTS.map((slot) => selected[slot.key].id).join('|')
    if (seen.has(signature)) continue
    seen.add(signature)

    builds.push({
      id: `${selectedUseCase.id}-${strategy.id}`,
      strategyId: strategy.id,
      strategyName: strategy.name,
      useCaseId: selectedUseCase.id,
      useCaseLabel: selectedUseCase.label,
      name: strategy.name,
      summary: strategy.summary,
      budget: numericBudget,
      total: evaluation.total,
      remaining: numericBudget - evaluation.total,
      items: selected,
      slotItems: BUILD_SLOTS.map((slot) => ({ slot: slot.key, label: slot.label, part: selected[slot.key] })),
      reasons: buildReasons(selected, selectedUseCase),
      evaluation,
      metrics: evaluation.metrics,
      signature,
    })
  }

  builds.sort((left, right) => right.total - left.total)

  return {
    builds,
    minimumBudget,
    useCase: selectedUseCase,
    message: builds.length ? null : `No complete plan fits that budget. A build with no detected hard conflicts starts at about ${formatUSD(minimumBudget)}.`,
  }
}

const SUITABILITY_DIMENSIONS = [
  { key: 'cpuCores', label: 'Processor cores', unit: 'cores' },
  { key: 'gpuVramGB', label: 'Graphics memory', unit: 'GB VRAM' },
  { key: 'ramGB', label: 'Memory', unit: 'GB' },
  { key: 'storageGB', label: 'Storage', unit: 'GB' },
]

export function evaluateSuitability(selected = {}, profile) {
  if (!profile) {
    return { overall: 'no-profile', rows: [], summary: 'No profile selected.', selectedCount: 0 }
  }
  const evaluation = checkBuild(selected)
  const selectedCount = Object.values(evaluation.items).filter(Boolean).length
  const rows = SUITABILITY_DIMENSIONS.map((dimension) => {
    const buildValue = evaluation.metrics[dimension.key] ?? 0
    const minimum = profile.minimum?.[dimension.key] ?? 0
    const recommended = profile.recommended?.[dimension.key] ?? 0
    let status = 'meets-recommended'
    if (!buildValue) status = 'missing'
    else if (buildValue < minimum) status = 'below-minimum'
    else if (buildValue < recommended) status = 'meets-minimum'
    return { ...dimension, buildValue, minimum, recommended, status }
  })

  let overall = 'meets-recommended'
  if (!selectedCount) overall = 'no-build'
  else if (rows.some((row) => row.status === 'missing')) overall = 'incomplete'
  else if (rows.some((row) => row.status === 'below-minimum')) overall = 'below-minimum'
  else if (rows.some((row) => row.status === 'meets-minimum')) overall = 'meets-minimum'

  const summaries = {
    'no-build': 'Start a build in the PC Builder to compare your parts with this profile.',
    incomplete: 'Your build is missing one or more parts needed for this comparison.',
    'below-minimum': 'At least one selected part falls below the profile minimum.',
    'meets-minimum': 'Your build meets the minimum targets, with room to improve toward the recommended tier.',
    'meets-recommended': 'Your build meets or exceeds every recommended target in this profile.',
  }

  return { overall, rows, summary: summaries[overall], selectedCount, evaluation }
}

export function getRelatedGroups(part, parts) {
  if (!part) return []
  const attrs = parsePart(part)
  const slot = categoryToSlot(part.category)
  const sameCategory = parts
    .filter((item) => item.category === part.category && item.id !== part.id)
    .sort((left, right) => parsePrice(left.price) - parsePrice(right.price))
  const groups = []
  const pushGroup = (title, reason, items) => {
    if (items.length) groups.push({ title, reason, items: items.slice(0, 4) })
  }

  const inCategory = (category) => parts.filter((item) => item.category === category)

  if (slot === 'cpu') {
    pushGroup(
      'Potential motherboard matches',
      `Boards listing ${attrs.socket ?? 'matching'} socket support; source/SKU verification may remain incomplete.`,
      inCategory('Motherboard').filter((board) => isSocketMatch(attrs.socket, parsePart(board).socket)),
    )
    pushGroup(
      'Potential cooler matches',
      `Coolers listing ${attrs.socket ?? 'matching'} mounting support; source/SKU verification may remain incomplete.`,
      inCategory('CPU Cooler').filter((cooler) => socketsMatch(attrs.socket, parsePart(cooler).sockets)),
    )
  }
  if (slot === 'motherboard') {
    pushGroup(
      'Potential processor matches',
      `CPUs listing the ${attrs.socket ?? 'same'} socket; source/SKU verification may remain incomplete.`,
      inCategory('Processor').filter((cpu) => isSocketMatch(attrs.socket, parsePart(cpu).socket)),
    )
    pushGroup(
      'Cases listing this board form factor',
      `Cases listing support for ${attrs.formFactor ?? 'the board form factor'}; source/SKU verification may remain incomplete.`,
      inCategory('Computer case').filter((pcCase) => parsePart(pcCase).supportedFormFactors.includes(attrs.formFactor)),
    )
  }
  if (slot === 'cooler') {
    pushGroup(
      'Potential processor matches',
      `CPUs listing one of ${attrs.sockets.join(', ') || 'the cooler sockets'}; source/SKU verification may remain incomplete.`,
      inCategory('Processor').filter((cpu) => socketsMatch(parsePart(cpu).socket, attrs.sockets)),
    )
  }
  if (slot === 'case') {
    pushGroup(
      'Motherboards listing this case form factor',
      `Boards listing ${attrs.supportedFormFactors.join(', ') || 'a supported form factor'}; source/SKU verification may remain incomplete.`,
      inCategory('Motherboard').filter((board) => attrs.supportedFormFactors.includes(parsePart(board).formFactor)),
    )
  }
  if (slot === 'memory') {
    pushGroup(
      'Motherboards listing matching memory generation',
      `${attrs.memoryType ?? 'Matching'} board memory type; source/SKU verification may remain incomplete.`,
      inCategory('Motherboard').filter((board) => parsePart(board).memoryType === attrs.memoryType),
    )
  }

  pushGroup(`More ${part.category.toLowerCase()} options`, 'Other parts in the same category.', sameCategory)
  return groups
}

export function getSlotForPart(part) {
  return categoryToSlot(part?.category)
}

export function getSlotLabel(slotKey) {
  return SLOT_BY_KEY[slotKey]?.label ?? slotKey
}
