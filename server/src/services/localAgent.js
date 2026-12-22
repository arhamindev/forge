import { readFileSync } from 'node:fs'
import {
  BUILD_SLOTS,
  RECOMMENDATION_USE_CASES,
  SLOT_BY_KEY,
  categoryToSlot,
  checkBuild,
  evaluateSuitability,
  formatCapacity,
  formatUSD,
  extractSockets,
  generateRecommendations,
  getRelatedGroups,
  parsePart,
  parsePrice,
  resolveRecommendationUseCase,
} from '../../../shared/buildEngine.js'
import { formatPartSpecs } from '../../../shared/catalog.js'

const dataUrl = (file) => new URL(`../../../client/src/data/${file}`, import.meta.url)
const PROFILES = JSON.parse(readFileSync(dataUrl('games.json'), 'utf8'))

const CATEGORY_META = [
  { category: 'Processor', name: 'Processors', slug: 'processors', short: 'CPU', pattern: /\b(cpu|processor|processors|cores?)\b/ },
  { category: 'Graphics card', name: 'Graphics Cards', slug: 'graphics-cards', short: 'GPU', pattern: /\b(gpu|graphics cards?|graphics|video cards?)\b/ },
  { category: 'Motherboard', name: 'Motherboards', slug: 'motherboards', short: 'motherboard', pattern: /\b(motherboards?|mobo|mainboard)\b/ },
  { category: 'Memory', name: 'Memory', slug: 'memory', short: 'RAM', pattern: /\b(ram|memory|ddr5|ddr4)\b/ },
  { category: 'Storage', name: 'Storage', slug: 'storage', short: 'storage', pattern: /\b(storage|ssd|nvme|hard drive|hdd)\b/ },
  { category: 'Power supply', name: 'Power Supplies', slug: 'power-supplies', short: 'PSU', pattern: /\b(psu|power supplies?|power supply|wattage)\b/ },
  { category: 'Computer case', name: 'Cases', slug: 'cases', short: 'case', pattern: /\b(cases?|chassis|towers?)\b/ },
  { category: 'CPU Cooler', name: 'CPU Coolers', slug: 'cpu-coolers', short: 'cooler', pattern: /\b(coolers?|air cooler|liquid cooler|aio|cooling)\b/ },
]

const DEFAULT_SUGGESTIONS = [
  'What can I build with a $1,200 budget?',
  'Review my current build',
  'Help me choose a graphics card',
  'Explain which compatibility checks FORGE runs',
]

const USE_CASE_PATTERNS = [
  {
    id: 'motion-graphics',
    pattern: /\b(motion graphics?|motion design(er)?|animation|animator|after effects|vfx|visual effects)\b/i,
  },
  {
    id: 'video-editing',
    pattern: /\b(video edit(ing|or)?|video production|editing videos?|video workstation|post[- ]production|premiere|davinci|streaming|youtube|content creat(e|ion|or))\b/i,
  },
  {
    id: 'graphic-design',
    pattern: /\b(graphic design(er|ing)?|branding|illustration|photoshop|photo edit(ing)?|retouch(ing)?|photo workflow|layout design)\b/i,
  },
  {
    id: '3d-modeling',
    pattern: /\b(3d model(ing)?|3d modelling|cad|blender|engineering design|rendering)\b/i,
  },
  {
    id: 'audio-production',
    pattern: /\b(audio production|music production|music producer|audio edit(ing)?|mixing|mastering|daw|recording studio|sound design)\b/i,
  },
  {
    id: 'software-development',
    pattern: /\b(code|coding|develop(er|ment)?|program(ming)?|software engineering|docker|virtual machine|compiler|devops)\b/i,
  },
  {
    id: 'gaming',
    pattern: /\b(gam(e|es|ing)|fps|esports|1080p|1440p|4k|ray tracing)\b/i,
  },
  {
    id: 'general',
    pattern: /\b(office|everyday|general|study|student|brows(e|ing)|home use|family)\b/i,
  },
]

function safeText(value, maxLength = 400) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLength)
}

function pickList(value, limit) {
  if (!Array.isArray(value)) return []
  return value.filter((item) => typeof item === 'string' && item.trim()).map((item) => safeText(item, 120)).slice(0, limit)
}

function cleanActions(value) {
  if (!Array.isArray(value)) return []
  return value
    .filter((action) => action && typeof action.label === 'string' && typeof action.to === 'string' && action.to.startsWith('/'))
    .map((action) => ({ label: safeText(action.label, 60), to: action.to.slice(0, 160) }))
    .slice(0, 4)
}

function makeResult(reply, { actions = [], suggestions, page } = {}) {
  const pageSuggestions = pickList(page?.suggestions, 4)
  return {
    reply: reply.trim(),
    mode: 'local',
    actions: cleanActions(actions),
    suggestions: suggestions ?? (pageSuggestions.length ? pageSuggestions : DEFAULT_SUGGESTIONS),
  }
}

function partLine(part) {
  return `${part.name}: ${formatUSD(parsePrice(part.price))} (${formatPartSpecs(part)})`
}

function findPartMentioned(text, parts) {
  const lower = String(text || '').toLowerCase()
  if (!lower) return null
  const byId = parts.find((part) => new RegExp(`\\b${part.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(lower))
  if (byId) return byId
  const sortedByNameLength = [...parts].sort((left, right) => right.name.length - left.name.length)
  return sortedByNameLength.find((part) => lower.includes(part.name.toLowerCase())) ?? null
}

function selectedFromBuildContext(context, parts) {
  const items = context?.build?.items
  const selected = {}
  if (!Array.isArray(items)) return selected
  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    const part = item.id ? parts.find((candidate) => candidate.id === item.id) : null
    if (!part) continue
    const slot = item.slot && SLOT_BY_KEY[item.slot] ? item.slot : categoryToSlot(part.category)
    if (slot) selected[slot] = part
  }
  return selected
}

function detectUseCase(text) {
  const lower = String(text || '')
  const match = USE_CASE_PATTERNS.find((item) => item.pattern.test(lower))
  return match ? match.id : null
}

function parseBudgetAmount(text) {
  const raw = String(text || '')
  const dollar = raw.match(/\$\s*([\d,]+(?:\.\d+)?)\s*(k)?\b/i)
  if (dollar) {
    const value = Number(dollar[1].replace(/,/g, '')) * (dollar[2] ? 1000 : 1)
    if (Number.isFinite(value) && value >= 10) return Math.round(value)
  }
  const suffixK = raw.match(/\b([\d,]+(?:\.\d+)?)\s*k\b/i)
  if (suffixK) {
    const value = Number(suffixK[1].replace(/,/g, '')) * 1000
    if (Number.isFinite(value) && value >= 100) return Math.round(value)
  }
  const contextual = raw.match(/\b(?:budget|under|around|about|max|upto|up to|for|with)\s+\$?([\d,]+(?:\.\d+)?)\b/i)
  if (contextual) {
    const value = Number(contextual[1].replace(/,/g, ''))
    if (Number.isFinite(value) && value >= 10) return Math.round(value)
  }
  return null
}

function formatStatus(status) {
  switch (status) {
    case 'meets-recommended': return 'meets recommended'
    case 'meets-minimum': return 'meets minimum'
    case 'below-minimum': return 'below minimum'
    case 'missing': return 'missing part'
    default: return status
  }
}

function reviewBuild(context, page, parts) {
  const selected = selectedFromBuildContext(context, parts)
  const evaluation = checkBuild(selected)
  const filled = BUILD_SLOTS.filter((slot) => Boolean(evaluation.items[slot.key]))
  if (!filled.length) {
    return makeResult(
      'Your saved build is currently empty, so there is nothing to review yet.\n\n'
      + 'You can add parts one at a time in the PC Builder, or give me a budget and main use (gaming, video editing, motion graphics, graphic design, 3D modeling, audio production, software development, or everyday work) and I can walk you through a starting plan from the FORGE budget generator.',
      {
        page,
        actions: [
          { label: 'Open PC Builder', to: '/builder' },
          { label: 'Browse components', to: '/products' },
          { label: 'Plan by budget', to: '/budget' },
        ],
        suggestions: ['Recommend parts for a $1,200 gaming PC', 'What is the lowest-priced build with no known conflicts?', 'Explain which compatibility checks FORGE runs'],
      },
    )
  }

  const lines = [`Build review: ${filled.length}/${BUILD_SLOTS.length} slots filled · estimated total ${formatUSD(evaluation.total)}.`]
  if (evaluation.errors.length) {
    lines.push('', 'Compatibility errors to resolve:')
    for (const issue of evaluation.errors) lines.push(`• ${issue.title}: ${issue.detail}`)
  } else {
    lines.push('', 'Compatibility: no known blocking conflicts in the checks FORGE can run.')
  }

  const extraWarnings = evaluation.warnings.filter((issue) => issue.code !== 'missing-parts')
  if (extraWarnings.length) {
    lines.push('', 'Warnings:')
    for (const issue of extraWarnings) lines.push(`• ${issue.title}: ${issue.detail}`)
  }
  if (evaluation.compatibilityStatus === 'needs-review') {
    lines.push('', 'Verification: some checks remain unknown or warning-only, and the catalog is not SKU-verified. Confirm the manufacturer specifications before purchase.')
  }

  if (evaluation.missingSlots.length) {
    const labels = evaluation.missingSlots.map((key) => SLOT_BY_KEY[key].label)
    lines.push('', `Still missing: ${labels.join(', ')}.`)
  } else {
    lines.push('', 'All eight required slots are filled.')
  }

  const { cpuCores, gpuVramGB, ramGB, storageGB, psuWatts } = evaluation.metrics
  lines.push(
    '',
    `Snapshot: ${cpuCores} CPU cores · ${gpuVramGB} GB VRAM · ${ramGB} GB RAM · ${formatCapacity(storageGB)} storage${psuWatts ? ` · ${psuWatts} W PSU` : ''}.`,
    'Not calculated: GPU length, air-cooler height, case fan support, and component power draw.',
  )

  const suggestions = evaluation.complete
    ? ['Which games and software does my build suit?', 'What should I check before buying?', 'Find compatible upgrades in the catalog']
    : ['What parts am I missing?', `Help me choose a ${SLOT_BY_KEY[evaluation.missingSlots[0]].shortLabel}`, 'Recommend parts for a $1,200 gaming PC']

  return makeResult(lines.join('\n'), {
    page,
    actions: [
      { label: 'Open PC Builder', to: '/builder' },
      ...(evaluation.complete ? [{ label: 'Check games & software', to: '/games' }] : [{ label: 'Browse components', to: '/products' }]),
    ],
    suggestions,
  })
}

function explainRules(page) {
  return makeResult(
    [
      'FORGE checks rules that can be verified from the listed part specifications:',
      '• CPU and motherboard socket must match (for example AM5).',
      '• The CPU cooler must list mounting support for the CPU socket.',
      '• The motherboard form factor must fit the case (E-ATX > ATX > Micro-ATX > Mini-ITX).',
      '• Memory generation must match the motherboard (AM5 boards use DDR5).',
      '• A liquid-cooler radiator triggers a warning when the case does not list radiator support.',
      '',
      'Also: a build is only complete when all 8 required slots are filled.',
      'Not checked because the catalog does not list it: GPU length, air-cooler height, case fan support, and power draw vs PSU wattage.',
      '',
      'Games & software suitability is a separate comparison of four metrics (CPU cores, VRAM, RAM, storage) against planning profiles. Those profiles are not published system requirements, and catalog prices are planning estimates.',
    ].join('\n'),
    {
      page,
      actions: [
        { label: 'Open PC Builder', to: '/builder' },
        { label: 'Games & software profiles', to: '/games' },
      ],
      suggestions: ['Review my current build', 'Explain how suitability estimates work', 'What should I check before buying?'],
    },
  )
}

function buyingChecklist(page) {
  return makeResult(
    [
      'Before buying, work through this checklist:',
      '• Fill all 8 slots and clear every red compatibility error in the PC Builder.',
      '• Review amber warnings: unlisted cooler socket support, unconfirmed memory generation, or radiator clearance.',
      '• Confirm physical fit yourself: GPU length, air-cooler height, and case fan mounts are not in the catalog specs.',
      '• Check the power supply against the real graphics card and CPU power requirements; wattage draw is not calculated here.',
      '• Catalog prices are planning estimates, so verify model numbers, final prices, and return policies with a retailer.',
    ].join('\n'),
    {
      page,
      actions: [
        { label: 'Review in PC Builder', to: '/builder' },
        { label: 'Browse components', to: '/products' },
      ],
      suggestions: ['Review my current build', 'Explain which compatibility checks FORGE runs', 'Which games and software does my build suit?'],
    },
  )
}

function explainPart(part, context, page, parts) {
  const attrs = parsePart(part)
  const selected = selectedFromBuildContext(context, parts)
  const slot = categoryToSlot(part.category)
  const existing = slot ? selected[slot] : null
  const hasOtherParts = Object.values(selected).some((item) => item && item.id !== part.id)
  const lines = [
    `${part.name}: ${formatUSD(parsePrice(part.price))} · ${part.category} · catalog part ${part.id}.`,
    `Specs: ${formatPartSpecs(part)}.`,
  ]

  if (hasOtherParts && slot) {
    const candidateBuild = checkBuild({ ...selected, [slot]: part })
    const slotErrors = candidateBuild.errors.filter((issue) => issue.slots?.includes(slot))
    const slotWarnings = candidateBuild.warnings.filter((issue) => issue.slots?.includes(slot) && issue.code !== 'missing-parts')
    lines.push('')
    if (existing && existing.id === part.id) lines.push('This part is already in your saved build.')
    else if (existing) lines.push(`In your current build this would replace ${existing.name}.`)
    if (slotErrors.length) {
      lines.push('Compatibility conflicts with your build:')
      for (const issue of slotErrors) lines.push(`• ${issue.title}: ${issue.detail}`)
    } else {
      lines.push('Compatibility with your current build: no conflicts found in the checks FORGE can run.')
    }
    if (slotWarnings.length) {
      lines.push('Warnings:')
      for (const issue of slotWarnings) lines.push(`• ${issue.title}: ${issue.detail}`)
    }
  } else {
    lines.push('', 'Your saved build does not have other parts to check this against yet. Add it in the PC Builder to see compatibility results.')
  }

  const related = getRelatedGroups(part, parts)
  const relatedLine = related
    .filter((group) => !group.title.startsWith('More '))
    .slice(0, 2)
    .map((group) => `${group.title}: ${group.items.slice(0, 3).map((item) => `${item.name} (${formatUSD(parsePrice(item.price))})`).join(', ')}`)
    .join('\n')

  if (relatedLine) lines.push('', `Related options:\n${relatedLine}`)
  lines.push('', `Parsed attributes: socket ${attrs.socket ?? 'n/a'} · form factor ${attrs.formFactor ?? 'n/a'} · memory ${attrs.memoryType ?? 'n/a'}. Confirm full physical and power details before buying.`)

  return makeResult(lines.join('\n'), {
    page,
    actions: [
      { label: 'Open part page', to: `/products/part/${part.id}` },
      { label: 'Open PC Builder', to: '/builder' },
    ],
    suggestions: [`Show potential matches for ${part.name}`, 'Review my current build', 'What should I check before buying?'],
  })
}

function budgetAdvice(text, context, page, parts) {
  const explicitBudget = parseBudgetAmount(text)
  const pageBudget = context?.page?.budget
  const budget = explicitBudget ?? (page?.page === 'budget' && Number(pageBudget) >= 100 ? Math.round(Number(pageBudget)) : null)
  const cheapestQuery = /\b(cheapest|minimum|lowest|least expensive)\b/i.test(text)

  if (cheapestQuery && !explicitBudget) {
    const minimumResult = generateRecommendations(parts, { budget: 0, useCase: 'general' })
    const minimumBudget = minimumResult.minimumBudget
    const atMinimum = minimumBudget ? generateRecommendations(parts, { budget: minimumBudget, useCase: 'general' }) : null
    const plan = atMinimum?.builds?.[atMinimum.builds.length - 1] ?? null
    const lines = [
      `The lowest-priced complete build with no detected hard conflicts starts at ${formatUSD(minimumBudget)}.`,
      'It uses the lowest-priced parts that pass the socket, cooler, form-factor, and memory checks.',
    ]
    if (plan) {
      lines.push('', `Baseline parts: ${plan.items.cpu.name}, ${plan.items.motherboard.name}, ${plan.items.cooler.name}, ${plan.items.memory.name}, ${plan.items.gpu.name}, ${plan.items.storage.name}, ${plan.items.psu.name}, ${plan.items.case.name}.`)
    }
    lines.push('', 'Prices are planning estimates; this is a baseline, not a shopping recommendation.')
    return makeResult(lines.join('\n'), {
      page,
      actions: [
        { label: 'View minimum plan', to: `/budget?budget=${Math.max(300, Math.ceil(minimumBudget ?? 300))}&use=general` },
        { label: 'Open PC Builder', to: '/builder' },
      ],
      suggestions: ['What can I build with a $1,200 budget?', 'Review my current build', 'Explain which compatibility checks FORGE runs'],
    })
  }

  if (!budget) {
    if (page?.page === 'budget') {
      const useCaseLabel = RECOMMENDATION_USE_CASES.find((item) => item.id === page.useCase)?.label ?? null
      const pageBudget = Number(page?.budget)
      const hasPageBudget = Number.isFinite(pageBudget) && pageBudget >= 100
      const budgetState = hasPageBudget ? `${formatUSD(pageBudget)}, ${useCaseLabel ?? 'workload not selected yet'}` : ''
      const message = [
        `I can see you are on the Budget finder${budgetState ? ` (${budgetState})` : ''}.`,
        'Enter a budget from $300 to $20,000 and pick what you will use the PC for. Plans update live as soon as both are set. You can also ask me about plans at a specific amount like “$1,200 video editing PC”.',
      ].join(' ')
      return makeResult(message, {
        page,
        actions: [{ label: 'Open Budget finder', to: '/budget' }],
      })
    }
    return makeResult(
      'Tell me a budget (for example, “$1,200 gaming PC”) and I will summarize plans from the budget generator. You can also open the Budget finder and set the amount there.',
      {
        page,
        actions: [
          { label: 'Plan by budget', to: '/budget' },
          { label: 'Open PC Builder', to: '/builder' },
        ],
        suggestions: ['What can I build with a $1,200 budget?', 'What is the lowest-priced build with no known conflicts?', 'What can I build for video editing?'],
      },
    )
  }

  const detectedUse = detectUseCase(text)
  const pageUse = page?.page === 'budget' && RECOMMENDATION_USE_CASES.some((item) => item.id === page.useCase) ? page.useCase : null
  const useCase = resolveRecommendationUseCase(detectedUse ?? pageUse ?? 'general')
  const useCaseId = useCase.id
  const result = generateRecommendations(parts, { budget, useCase: useCaseId })
  const lines = []

  if (!result.builds.length) {
    lines.push(result.message)
    lines.push('', 'The parts, prices, and compatibility checks all come from the FORGE catalog; market prices will differ.')
    const recommended = Math.max(300, Math.ceil(result.minimumBudget ?? 300))
    return makeResult(lines.join('\n'), {
      page,
      actions: [
        { label: `Try ${formatUSD(recommended)}`, to: `/budget?budget=${recommended}&use=${useCaseId}` },
        { label: 'Open Budget finder', to: '/budget' },
      ],
      suggestions: [`What can I build with a ${formatUSD(recommended)} budget?`, 'What is the lowest-priced build with no known conflicts?', 'Review my current build'],
    })
  }

  lines.push(
    `Budget plans for ${formatUSD(budget)} · ${useCase.label}${detectedUse || pageUse ? '' : ' (no workload detected, so I used Everyday & office. Ask for gaming, video editing, motion graphics, graphic design, 3D modeling, audio production, or software development for different priorities)'}:`,
    '',
  )
  for (const build of result.builds) {
    lines.push(
      `• ${build.name}: ${formatUSD(build.total)} (${formatUSD(build.remaining)} under budget)`,
      `  ${build.items.cpu.name}, ${build.items.gpu.name}, ${build.items.memory.name}, ${build.items.storage.name}`,
    )
  }
  lines.push(
    '',
    `Each plan is complete and has no detected hard conflicts. Unknown checks and unverified catalog sources remain; a base starts at ${formatUSD(result.minimumBudget)}. Prices are planning estimates.`,
  )

  return makeResult(lines.join('\n'), {
    page,
    actions: [
      { label: `See ${useCase.label} plans`, to: `/budget?budget=${budget}&use=${useCaseId}` },
      { label: 'Open PC Builder', to: '/builder' },
      ...(useCaseId === 'gaming' ? [{ label: 'Games & software', to: '/games' }] : []),
    ],
    suggestions: [
      `Which plan is best for ${useCase.label.toLowerCase()}?`,
      'What should I check before buying?',
      'Review my current build',
    ],
  })
}

const PROFILE_ALIASES = {
  'competitive-shooter': ['competitive shooter', 'esports shooter', 'shooter'],
  'open-world-adventure': ['open-world', 'open world', 'adventure game'],
  'strategy-simulation': ['strategy', 'simulation'],
  'photo-editing': ['photo editing', 'photo editor', 'photo workflow', 'retouching'],
  'video-editing': ['video editing', 'video editor', 'video workstation', 'editing workstation'],
  'motion-graphics': ['motion graphics', 'motion design', 'animation studio', 'after effects'],
  'graphic-design': ['graphic design', 'branding', 'illustration desk'],
  'audio-production': ['audio production', 'music production', 'audio workstation', 'home studio'],
  'software-development': ['software development', 'developer setup', 'programming workstation', 'dev workstation'],
  '3d-cad': ['3d modeling', '3d modelling', '3d cad', 'cad workstation', 'cad'],
}

function findProfileMentioned(text, profiles = PROFILES) {
  const lower = String(text || '').toLowerCase()
  return profiles.find((profile) => (
    lower.includes(profile.name.toLowerCase())
    || lower.includes(profile.id.replace(/-/g, ' '))
    || lower.includes(profile.genre.toLowerCase())
    || (PROFILE_ALIASES[profile.id] ?? []).some((alias) => lower.includes(alias))
  )) ?? null
}

function describeProfileMatch(profile, selected, parts) {
  const lines = [
    `${profile.name} (${profile.kind} · ${profile.genre}): ${profile.summary}`,
    'Planning targets, not published system requirements:',
    `• Processor: ${profile.minimum.cpuCores} cores minimum / ${profile.recommended.cpuCores} recommended`,
    `• Graphics: ${profile.minimum.gpuVramGB} GB VRAM minimum / ${profile.recommended.gpuVramGB} GB recommended`,
    `• Memory: ${profile.minimum.ramGB} GB minimum / ${profile.recommended.ramGB} GB recommended`,
    `• Storage: ${formatCapacity(profile.minimum.storageGB)} minimum / ${formatCapacity(profile.recommended.storageGB)} recommended`,
  ]
  const selectedCount = Object.keys(selected).length
  if (selectedCount) {
    const suitability = evaluateSuitability(selected, profile)
    lines.push('', `Against your current build (${suitability.summary}):`)
    for (const row of suitability.rows) {
      const unit = row.key === 'storageGB' ? '' : ` ${row.unit}`
      const value = row.key === 'storageGB' ? formatCapacity(row.buildValue) : `${row.buildValue}${unit}`
      const minimum = row.key === 'storageGB' ? formatCapacity(row.minimum) : `${row.minimum}${unit}`
      const recommended = row.key === 'storageGB' ? formatCapacity(row.recommended) : `${row.recommended}${unit}`
      lines.push(`• ${row.label}: you have ${value} vs ${minimum} min / ${recommended} rec, ${formatStatus(row.status)}`)
    }
  } else {
    const minimumResult = generateRecommendations(parts, { budget: 0, useCase: 'general' })
    lines.push('', `Your saved build is empty, so there is nothing to compare yet. A complete build with no detected hard conflicts starts at ${formatUSD(minimumResult.minimumBudget)}; the planning budget for this profile is ${formatUSD(profile.planningBudget)}.`)
  }
  lines.push('', 'Suitability compares four metrics only; it is an estimate from planning targets, not a verified benchmark.')
  return lines.join('\n')
}

function profileAdvice(text, context, page, parts, profiles) {
  const selected = selectedFromBuildContext(context, parts)
  const matched = findProfileMentioned(text, profiles) ?? (page?.page === 'game-detail' ? profiles.find((profile) => profile.id === context?.page?.profileId) : null)

  if (matched) {
    return makeResult(describeProfileMatch(matched, selected, parts), {
      page,
      actions: [
        { label: `Open ${matched.name}`, to: `/games/${matched.id}` },
        { label: `Plan at ${formatUSD(matched.planningBudget)}`, to: `/budget?budget=${matched.planningBudget}&use=${matched.useCase}` },
      ],
      suggestions: [`What is a good build for ${matched.name}?`, 'Review my current build', 'Explain how suitability estimates work'],
    })
  }

  if (selected && Object.keys(selected).length) {
    const results = profiles.map((profile) => ({ profile, suitability: evaluateSuitability(selected, profile) }))
    const strong = results.filter((entry) => ['meets-recommended', 'meets-minimum'].includes(entry.suitability.overall))
    const weak = results.filter((entry) => entry.suitability.overall === 'below-minimum')
    const incomplete = results.filter((entry) => ['incomplete', 'no-build'].includes(entry.suitability.overall))
    const lines = ['Comparison of your current build with the game & software profiles:']
    if (strong.length) {
      lines.push('', 'Meets minimum or recommended targets:')
      for (const entry of strong) lines.push(`• ${entry.profile.name} (${entry.profile.kind}): ${formatStatus(entry.suitability.overall)}`)
    }
    if (weak.length) {
      lines.push('', 'Below minimum in at least one metric:')
      for (const entry of weak) lines.push(`• ${entry.profile.name}: ${entry.suitability.summary}`)
    }
    if (incomplete.length) {
      lines.push('', `Cannot fully compare ${incomplete.length} profile${incomplete.length === 1 ? '' : 's'} because required parts are missing.`)
    }
    lines.push('', 'These are planning estimates from the four metrics above, not verified system requirements.')
    return makeResult(lines.join('\n'), {
      page,
      actions: [
        { label: 'Games & software', to: '/games' },
        { label: 'Review my current build', to: '/builder' },
      ],
      suggestions: ['Which games and software does my build suit?', 'Explain how suitability estimates work', 'Review my current build'],
    })
  }

  const lines = [
    `FORGE includes ${profiles.length} profiles for games and software (minimum and recommended planning targets):`,
    ...profiles.map((profile) => `• ${profile.name} (${profile.kind}): planning budget around ${formatUSD(profile.planningBudget)}`),
    '',
    'These are planning targets, not published system requirements. Add parts in the PC Builder to compare your build against them, or open a profile for details.',
  ]
  return makeResult(lines.join('\n'), {
    page,
    actions: [
      { label: 'Games & software', to: '/games' },
      { label: 'Open PC Builder', to: '/builder' },
    ],
    suggestions: ['Which profiles does my build meet?', 'What games suit a $750 PC?', 'Explain how suitability estimates work'],
  })
}

function catalogAdvice(text, context, page, parts) {
  const lower = String(text || '').toLowerCase()
  const meta = CATEGORY_META.find((item) => item.pattern.test(lower))
  const cap = parseBudgetAmount(text)
  const socketMention = extractSockets(text)[0] ?? null

  if (!meta) {
    const categories = [...new Set(parts.map((part) => part.category))]
    const lines = [`The FORGE catalog has ${parts.length} parts across ${categories.length} categories:`]
    for (const item of CATEGORY_META) {
      const group = parts.filter((part) => part.category === item.category).sort((left, right) => parsePrice(left.price) - parsePrice(right.price))
      if (!group.length) continue
      lines.push(`• ${item.name}: ${group.length} parts, ${formatUSD(parsePrice(group[0].price))} to ${formatUSD(parsePrice(group[group.length - 1].price))}`)
    }
    lines.push('', 'Tell me a category and an optional limit, for example “graphics cards under $350”, or open the Components page to search and filter all of them.')
    return makeResult(lines.join('\n'), {
      page,
      actions: [
        { label: 'Browse all components', to: '/products' },
        { label: 'Open PC Builder', to: '/builder' },
      ],
      suggestions: ['Help me choose a graphics card', 'Show processors under $200', 'What should I check before buying?'],
    })
  }

  let pool = parts.filter((part) => part.category === meta.category)
  if (socketMention) {
    if (meta.category === 'Motherboard' || meta.category === 'Processor') {
      pool = pool.filter((part) => parsePart(part).sockets.some((socket) => socket === socketMention))
    } else if (meta.category === 'CPU Cooler') {
      pool = pool.filter((part) => parsePart(part).sockets.some((socket) => socket === socketMention))
    }
  }
  if (cap) pool = pool.filter((part) => parsePrice(part.price) <= cap)
  const wantsPremium = /\b(best|fastest|powerful|premium|top|highest)\b/i.test(lower)
  pool = [...pool].sort((left, right) => (wantsPremium ? parsePrice(right.price) - parsePrice(left.price) : parsePrice(left.price) - parsePrice(right.price)))

  if (!pool.length) {
    const allInCategory = parts.filter((part) => part.category === meta.category)
    const lowest = [...allInCategory].sort((left, right) => parsePrice(left.price) - parsePrice(right.price))[0]
    return makeResult(
      `I could not find ${meta.name.toLowerCase()} matching ${[cap ? `a ${formatUSD(cap)} cap` : null, socketMention ? `${socketMention} support` : null].filter(Boolean).join(' and ')} in the catalog. The cheapest ${meta.short} listed is ${partLine(lowest)}.`,
      {
        page,
        actions: [
          { label: `Browse ${meta.name}`, to: `/products/category/${meta.slug}` },
          { label: 'Open PC Builder', to: '/builder' },
        ],
        suggestions: [`Show ${meta.name.toLowerCase()} under ${formatUSD(Math.ceil(parsePrice(lowest.price) * 1.5))}`, 'Review my current build', 'Recommend parts for a $1,200 gaming PC'],
      },
    )
  }

  const lines = [
    `${meta.name} in the catalog${cap ? ` under ${formatUSD(cap)}` : ''}${socketMention ? ` with ${socketMention} support` : ''}: ${pool.length} match${pool.length === 1 ? '' : 'es'}, sorted ${wantsPremium ? 'highest price first' : 'lowest price first'}:`,
    ...pool.slice(0, 4).map((part) => `• ${partLine(part)}`),
  ]
  if (pool.length > 4) lines.push(`…and ${pool.length - 4} more in the catalog.`)
  lines.push('', 'Check the compatibility panel in the PC Builder for socket, fit, memory, and cooling notes.')

  return makeResult(lines.join('\n'), {
    page,
    actions: [
      { label: `Browse ${meta.name}`, to: `/products/category/${meta.slug}` },
      { label: 'Open PC Builder', to: '/builder' },
    ],
    suggestions: [
      pool[0] ? `Is ${pool[0].name} compatible with my build?` : `Show ${meta.name.toLowerCase()}`,
      'What should I check before buying?',
      'Review my current build',
    ],
  })
}

function planComparison(text, context, page, parts) {
  const pageBudget = Number(page?.budget)
  const budget = parseBudgetAmount(text) ?? (Number.isFinite(pageBudget) && pageBudget >= 100 ? Math.round(pageBudget) : null)
  if (!budget) return null
  const detectedUse = detectUseCase(text)
  const pageUse = RECOMMENDATION_USE_CASES.some((item) => item.id === page.useCase) ? page.useCase : null
  const useCase = resolveRecommendationUseCase(detectedUse ?? pageUse ?? 'general')
  const useCaseId = useCase.id
  const result = generateRecommendations(parts, { budget, useCase: useCaseId })
  if (!result.builds.length) return null
  const explanatory = {
    value: 'Best value spends at most 90% of the budget and keeps a small reserve.',
    balanced: 'Balanced plan spends up to the full budget across the parts weighted highest for the use case.',
    future: 'Future-room plan upgrades memory, storage, PSU, and cooling earlier for later expansion.',
  }
  const lines = [`How the ${useCase.label.toLowerCase()} plans at ${formatUSD(budget)} differ:`]
  for (const build of result.builds) {
    lines.push(
      '',
      `${build.name}: ${formatUSD(build.total)} (${formatUSD(build.remaining)} left). ${explanatory[build.strategyId] ?? build.summary}`,
      `  Key parts: ${build.items.cpu.name}, ${build.items.gpu.name}, ${build.items.memory.name}, ${build.items.storage.name}, ${build.items.psu.name}.`,
    )
  }
  lines.push('', 'All listed plans are complete and pass the compatibility checks; prices are planning estimates.')
  return makeResult(lines.join('\n'), {
    page,
    actions: [
      { label: `See ${useCase.label} plans`, to: `/budget?budget=${budget}&use=${useCaseId}` },
      { label: 'Open PC Builder', to: '/builder' },
    ],
    suggestions: ['Which plan should I pick for future upgrades?', 'Review my current build', 'What should I check before buying?'],
  })
}

function upgradeAdvice(context, page, parts) {
  const selected = selectedFromBuildContext(context, parts)
  const filled = BUILD_SLOTS.filter((slot) => Boolean(selected[slot.key]))
  if (!filled.length) {
    return makeResult(
      'Your saved build is empty, so there are no upgrades to suggest yet. Add parts in the PC Builder first, or ask me for a budget plan.',
      {
        page,
        actions: [{ label: 'Open PC Builder', to: '/builder' }, { label: 'Plan by budget', to: '/budget' }],
        suggestions: ['Recommend parts for a $1,200 gaming PC', 'What is the lowest-priced build with no known conflicts?', 'Explain which compatibility checks FORGE runs'],
      },
    )
  }

  const suggestionsList = []
  for (const slot of filled) {
    const current = selected[slot.key]
    const currentPrice = parsePrice(current.price)
    const candidates = parts
      .filter((part) => part.category === current.category && part.id !== current.id && parsePrice(part.price) > currentPrice)
      .sort((left, right) => parsePrice(left.price) - parsePrice(right.price))
    const upgrade = candidates.find((candidate) => checkBuild({ ...selected, [slot.key]: candidate }).errors.length === 0)
    if (upgrade) suggestionsList.push({ slot, current, upgrade })
  }

  if (!suggestionsList.length) {
    return makeResult(
      'I did not find any higher-priced compatible upgrade for the slots currently filled in your build. Check the remaining slots or your budget plans for a different balance.',
      {
        page,
        actions: [{ label: 'Open PC Builder', to: '/builder' }, { label: 'Plan by budget', to: '/budget' }],
        suggestions: ['Review my current build', 'What should I check before buying?', 'What can I build with a $1,800 budget?'],
      },
    )
  }

  const lines = ['Next compatible upgrades for your saved build (each was checked against the rest of your parts):']
  for (const entry of suggestionsList.slice(0, 5)) {
    const delta = parsePrice(entry.upgrade.price) - parsePrice(entry.current.price)
    lines.push(`• ${entry.slot.label}: ${entry.current.name} → ${entry.upgrade.name} (${formatUSD(parsePrice(entry.upgrade.price))}, +${formatUSD(delta)}). ${formatPartSpecs(entry.upgrade)}`)
  }
  lines.push('', 'Prices are planning estimates. Any slot not listed has no higher-priced compatible part available. Physical and power checks are still not calculated.')
  return makeResult(lines.join('\n'), {
    page,
    actions: [{ label: 'Open PC Builder', to: '/builder' }, { label: 'Browse components', to: '/products' }],
    suggestions: ['Review my current build', 'What should I check before buying?', 'Find compatible upgrades in the catalog'],
  })
}

function sampleBuildsAdvice(text, context, page) {
  const samples = Array.isArray(page?.samples) ? page.samples.filter((sample) => sample && typeof sample.label === 'string') : []
  if (!samples.length) return null
  const detectedUse = detectUseCase(text)
  const useCase = detectedUse ? resolveRecommendationUseCase(detectedUse) : null
  const filtered = useCase ? samples.filter((sample) => sample.useCase === useCase.id) : samples
  const pool = filtered.length ? filtered : samples
  const lines = [
    useCase
      ? `Sample builds suited to ${useCase.label.toLowerCase()}:`
      : `The ${samples.length} sample builds on this page, generated from the FORGE catalog:`,
    ...pool.map((sample) => `• ${sample.label}: ${formatUSD(sample.budget)} target, estimated total ${formatUSD(sample.total)} (${sample.useCase})`),
    '',
    'Each sample is complete and has no detected hard conflicts, but unknown checks and unverified catalog sources remain. Open one from the Sample builds page to load it into the PC Builder, or generate fresh options in the Budget finder.',
  ]
  return makeResult(lines.join('\n'), {
    page,
    actions: [
      { label: 'Sample builds', to: '/builds' },
      { label: 'Plan by budget', to: '/budget' },
    ],
    suggestions: ['What can I build with a $1,200 budget?', 'Which sample build is best for gaming?', 'Review my current build'],
  })
}

function pageOverview(context, page, profiles = PROFILES) {
  const pageId = page?.page
  const pageLabel = page?.pageLabel ?? 'FORGE'
  const map = {
    home: ['You are on the FORGE home page. From here you can open the PC Builder, browse the component catalog, plan by budget, check games & software profiles, view sample builds, or review your cart.', [{ label: 'Start your build', to: '/builder' }, { label: 'Browse components', to: '/products' }, { label: 'Plan by budget', to: '/budget' }]],
    builder: ['You are in the PC Builder. Pick one part per slot, use Change to swap parts with compatibility flags, and watch the right-hand panel for errors, warnings, unknown checks, and missing slots. Your build saves in this browser automatically. A complete build with no known hard conflicts can be added to your cart, but review unresolved checks before purchase.', [{ label: 'Open Budget finder', to: '/budget' }, { label: 'Browse components', to: '/products' }]],
    budget: ['You are on the Budget finder. Enter a budget and pick what you will use the PC for. Planning configurations update live and refresh whenever either choice changes. Review unresolved compatibility checks before purchase. You can load a plan into the PC Builder or add it to your cart.', [{ label: 'Open PC Builder', to: '/builder' }, { label: 'Sample builds', to: '/builds' }]],
    games: [`You are on Games & software. The ${profiles.length} profiles are planning targets covering games and specific software workloads; open one to compare its targets with your saved build or see a matching budget plan.`, [{ label: 'Open PC Builder', to: '/builder' }]],
    'game-detail': ['You are viewing a Games & software profile. The comparison uses four build metrics against planning targets; it is an estimate, not a verified benchmark.', [{ label: 'Games & software', to: '/games' }, { label: 'Open PC Builder', to: '/builder' }]],
    'part-detail': ['You are viewing a component detail page. You can check its specifications, see how it fits your current build, and add it to your cart or add or replace it in your build from here.', [{ label: 'Open PC Builder', to: '/builder' }, { label: 'Browse components', to: '/products' }]],
    catalog: ['You are browsing the component catalog. Use the category links, search box, filters, and sort control to narrow down parts, then add them to your build or cart.', [{ label: 'Open PC Builder', to: '/builder' }, { label: 'Plan by budget', to: '/budget' }]],
    'sample-builds': ['You are on Sample builds. These are complete configurations generated by the same budget engine as the Budget finder. You can load a sample into the PC Builder or add a complete sample build to your cart.', [{ label: 'Plan by budget', to: '/budget' }, { label: 'Open PC Builder', to: '/builder' }]],
    cart: ['You are on the Cart page. Single components and complete build packages stay saved in this browser. Checkout is tied to your FORGE account, and payment is collected on delivery.', [{ label: 'Browse components', to: '/products' }, { label: 'Open Budget finder', to: '/budget' }]],
  }
  const entry = map[pageId]
  return makeResult(entry ? entry[0] : `You are on ${pageLabel}. I can help with components, compatibility checks, budget plans, and game/software suitability.`, {
    page,
    actions: entry ? entry[1] : [{ label: 'Open PC Builder', to: '/builder' }, { label: 'Browse components', to: '/products' }],
  })
}

export function buildLocalAgentReply(payload = {}, { parts = [], profiles = PROFILES } = {}) {
  const messages = Array.isArray(payload.messages) ? payload.messages : []
  const lastUser = [...messages].reverse().find((message) => message?.role === 'user' && typeof message.content === 'string')
  const text = safeText(lastUser?.content, 1200)
  const lower = text.toLowerCase()
  const context = payload.context && typeof payload.context === 'object' ? payload.context : {}
  const page = context.page && typeof context.page === 'object' ? context.page : null

  if (!text) {
    return makeResult('Ask me about a part, your build, a budget, or a game/software profile and I will help using the FORGE catalog and build rules.', { page })
  }

  if (/^(hi|hello|hey|salam|assalam|good (morning|evening|afternoon))\b/i.test(lower)) {
    return makeResult(
      'Hi! I’m the local FORGE guide. I can answer from the catalog, run the compatibility checks on your saved build, summarize budget plans, and compare your build with the games & software profiles.\n\nWhat would you like to look at?',
      {
        page,
        actions: [{ label: 'Start your build', to: '/builder' }, { label: 'Browse components', to: '/products' }, { label: 'Plan by budget', to: '/budget' }],
      },
    )
  }

  if (/^(thanks|thank you|thx|ok|okay|cool)\b/i.test(lower) && lower.length < 40) {
    return makeResult('You’re welcome. Ask me whenever you want to review a build, compare parts, or explore plans.', { page })
  }

  if (/\b(what (can|do) you do|how can you help|who are you|help me get started|what is forge)\b/i.test(lower)) {
    return makeResult(
      [
        'FORGE is a PC planning tool. I can help you:',
        '• Review your saved build for missing parts and compatibility errors.',
        '• Explain compatibility rules and what the catalog does not check.',
        '• Summarize budget plans from the FORGE budget generator.',
        '• Find parts by category, price, or socket.',
        '• Compare your build with games & software profiles.',
        '',
        'Responses come from the local FORGE guide using the catalog unless a server-side AI provider is configured.',
      ].join('\n'),
      {
        page,
        actions: [{ label: 'Open PC Builder', to: '/builder' }, { label: 'Plan by budget', to: '/budget' }, { label: 'Browse components', to: '/products' }],
      },
    )
  }

  if (/\b(before (i|you) buy|check before buy|buying checklist|what should i (verify|check)|buying advice)\b/i.test(lower)) {
    return buyingChecklist(page)
  }

  if (/\b(which|what).*(compatibility )?checks?\b|\bhow (does|do) (the )?(compatibility|checks?|suitability)\b|\bexplain.*(compatibility|suitability|checks?|data limits?)\b|\b(not checked|unchecked|data limits?|verified requirements?|how does suitability work|how suitability works)\b/i.test(lower)) {
    return explainRules(page)
  }

  const mentionedPart = findPartMentioned(text, parts)
  const pagePart = page?.page === 'part-detail' && page.productId ? parts.find((part) => part.id === page.productId) : null
  const relatedPart = mentionedPart ?? pagePart
  if (relatedPart && /\b(compatible parts?|parts compatible|similar parts?|alternatives?|related parts?|similar options?)\b/i.test(lower)) {
    const attrs = parsePart(relatedPart)
    const related = getRelatedGroups(relatedPart, parts)
    const wantsCompatible = /\b(compatible|compatibility)\b/i.test(lower)
    const potentialGroups = related.filter((group) => !group.title.startsWith('More '))
    const groups = (wantsCompatible && potentialGroups.length ? potentialGroups : related).slice(0, 3)
    const lines = [
      wantsCompatible
        ? `Potential matches for ${relatedPart.name} (${attrs.socket ?? attrs.memoryType ?? relatedPart.category}) based on listed socket, form-factor, or memory fields (not SKU-verified):`
        : `Parts related to ${relatedPart.name} (${attrs.socket ?? attrs.memoryType ?? relatedPart.category}):`,
    ]
    for (const group of groups) {
      lines.push('', `${group.title}: ${group.reason}`, ...group.items.slice(0, 4).map((part) => `• ${partLine(part)}`))
    }
    lines.push('', 'These candidate groups match listed fields only; manufacturer/SKU validation, physical clearance, and full power draw may remain unknown.')
    return makeResult(lines.join('\n'), {
      page,
      actions: [
        ...(pagePart?.id === relatedPart.id ? [{ label: 'Open part page', to: `/products/part/${relatedPart.id}` }] : []),
        { label: 'Open PC Builder', to: '/builder' },
        { label: 'Browse components', to: '/products' },
      ],
      suggestions: [`Is ${relatedPart.name} compatible with my build?`, 'What should I check before buying?', 'Review my current build'],
    })
  }

  const partQuestion = mentionedPart || (pagePart && /\b(this|it|part|product|compatible|compatibility|specs?|good|worth|buy|use)\b/i.test(lower))

  if (partQuestion && !/\b(budget|build me|recommend.*(pc|build)|pc under|build for \$|under \$)\b/i.test(lower)) {
    const part = mentionedPart ?? pagePart
    return explainPart(part, context, page, parts)
  }

  const categoryMention = CATEGORY_META.some((item) => item.pattern.test(lower))
  const fullBuildWords = /\b(build|builds|pc|computer|setup|rig|budget|plan|plans|how much|what can i build)\b/i.test(lower)
  const explicitAmount = parseBudgetAmount(text)
  const profileMentioned = findProfileMentioned(text, profiles)
  const profileOnlyQuestion = profileMentioned && explicitAmount === null && !/\b(budget|cheapest|plans?|minimum)\b/i.test(lower)
  const hasBudgetIntent = !profileOnlyQuestion && (
    (explicitAmount !== null && (!categoryMention || fullBuildWords))
    || (explicitAmount === null && /\b(budget|cheapest|minimum compatible|plans?|how much (for|to build)|what can i build|build for|pc under|build under|recommend parts for)\b/i.test(lower))
  )
  if (hasBudgetIntent) {
    const isComparison = /\b(which|compare|tradeoff|trade-off|difference|vs|versus|best for)\b/i.test(lower) && /\b(plans?|options?|builds?|these)\b/i.test(lower) && parseBudgetAmount(text) === null
    if (isComparison) {
      const comparison = planComparison(text, context, page, parts)
      if (comparison) return comparison
    }
    return budgetAdvice(text, context, page, parts)
  }

  if (page?.page === 'sample-builds' && /\b(sample|samples|these builds?|which build|difference between)\b/i.test(lower)) {
    const sampleReply = sampleBuildsAdvice(text, context, page)
    if (sampleReply) return sampleReply
  }

  const profileQuestion = Boolean(profileMentioned)
    || /\b(games?|software|profiles?|suitab\w*|requirements?|which profiles?|what can my (pc|build) (run|handle)|can my (pc|build) (run|handle|play))\b/i.test(lower)
    || (page?.page === 'game-detail' && /\b(upgrade|meet|fit|run|suitable|recommend|suitability)\b/i.test(lower))

  if (profileQuestion) {
    if (!profileMentioned && /\b(suitability estimates?|how.*suitab|verified requirements?)\b/i.test(lower)) return explainRules(page)
    return profileAdvice(text, context, page, parts, profiles)
  }

  if (/\b(review|check|analy[sz]e|inspect)\b.*\b(build|pc|setup|compat\w*)\b|\bmy (current |saved )?(build|pc|setup)\b|\bwhat('s| is) wrong\b|\bwhat parts? am i missing\b|\bmissing parts?\b|\bcompatibilit(y|ies)\b|\bcompatib\w* (issues?|problems?|errors?|check)\b|\bissues?\b|\bdoes my build\b/i.test(lower)) {
    return reviewBuild(context, page, parts)
  }

  if (/\b(upgrade|upgrades|improve my build|better parts?)\b/i.test(lower)) {
    return upgradeAdvice(context, page, parts)
  }

  if (categoryMention || /\b(parts?|components?|catalog|similar|choose|pick|options?|show me|find|recommend)\b/i.test(lower)) {
    if (/\bsimilar\b/i.test(lower) && pagePart) {
      const related = getRelatedGroups(pagePart, parts)
      const lines = [`Potential matches related to ${pagePart.name} in the catalog (listed-field matches, not SKU-verified):`]
      for (const group of related.slice(0, 3)) {
        lines.push('', `${group.title}: ${group.reason}`, ...group.items.slice(0, 3).map((part) => `• ${partLine(part)}`))
      }
      return makeResult(lines.join('\n'), {
        page,
        actions: [{ label: `Open ${pagePart.name}`, to: `/products/part/${pagePart.id}` }, { label: 'Browse components', to: '/products' }],
        suggestions: [`Is ${pagePart.name} compatible with my build?`, 'What should I check before buying?', 'Review my current build'],
      })
    }
    return catalogAdvice(text, context, page, parts)
  }

  if (/\b(where am i|what page|what can i do here|how do i use this page|explain this page)\b/i.test(lower)) {
    return pageOverview(context, page, profiles)
  }

  if (/\b(what can i build|build for|suggest|recommend)\b/i.test(lower)) {
    return budgetAdvice(text, context, page, parts)
  }

  const overview = pageOverview(context, page, profiles)
  return makeResult(
    `${overview.reply}\n\nI can also review your build, explain compatibility checks, find parts in the catalog, summarize budget plans, or compare your build with games & software profiles.`,
    { page, actions: overview.actions },
  )
}
