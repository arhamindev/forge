import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { formatUSD } from '../shared/buildEngine.js'
import { generateRecommendations } from '../shared/buildEngine.js'
import { getCatalogProducts } from '../shared/catalog.js'
import { buildLocalAgentReply } from '../server/src/services/localAgent.js'

const PARTS = getCatalogProducts(JSON.parse(readFileSync(new URL('../client/src/data/parts.json', import.meta.url), 'utf8')))
const byId = new Map(PARTS.map((part) => [part.id, part]))
const cheapestBudget = generateRecommendations(PARTS, { budget: 0, useCase: 'gaming' }).minimumBudget
const part = (id) => byId.get(id)
const SLOT_FOR_CATEGORY = {
  Processor: 'cpu',
  Motherboard: 'motherboard',
  'CPU Cooler': 'cooler',
  Memory: 'memory',
  'Graphics card': 'gpu',
  Storage: 'storage',
  'Power supply': 'psu',
  'Computer case': 'case',
}

function buildContext(ids, page = { page: 'builder', pageLabel: 'PC Builder' }) {
  const items = ids.map((id) => {
    const part = byId.get(id)
    return { slot: SLOT_FOR_CATEGORY[part.category], ...part }
  })
  return { page, build: { items, total: 0, complete: ids.length === 8, compatible: true, missingSlots: [], metrics: {}, issues: [] } }
}

function ask(content, context = { page: { page: 'home', pageLabel: 'Home' }, build: { items: [] } }) {
  return buildLocalAgentReply({ messages: [{ role: 'user', content }], context }, { parts: PARTS })
}

test('empty and filled build reviews report errors, missing slots, and limits', () => {
  const empty = ask('Review my current build', { page: { page: 'builder' }, build: { items: [] } })
  assert.equal(empty.mode, 'local')
  assert.match(empty.reply, /empty/i)
  assert.ok(empty.actions.some((action) => action.to === '/builder'))

  const complete = ask('Review my current build', buildContext(['cpu-02', 'motherboard-02', 'cooler-02', 'memory-01', 'gpu-02', 'storage-02', 'psu-02', 'case-02']))
  assert.match(complete.reply, /8\/8 slots filled/)
  const completeTotal = ['cpu-02', 'motherboard-02', 'cooler-02', 'memory-01', 'gpu-02', 'storage-02', 'psu-02', 'case-02']
    .reduce((sum, id) => sum + Number(part(id).price), 0)
  assert.ok(complete.reply.includes(formatUSD(completeTotal)))
  assert.match(complete.reply, /no known blocking conflicts/i)
  assert.match(complete.reply, /All eight required slots/)
  assert.match(complete.reply, /GPU length/i)
  assert.ok(complete.actions.some((action) => action.to === '/games'))

  const broken = ask('What parts am I missing?', buildContext(['cpu-01', 'motherboard-09']))
  assert.match(broken.reply, /2\/8 slots filled/)
  assert.match(broken.reply, /Compatibility errors to resolve/)
  assert.match(broken.reply, /Processor and motherboard sockets do not match/)
  assert.match(broken.reply, /Still missing: CPU Cooler, Memory, Graphics Card, Storage, Power Supply, Case/)
})

test('compatibility rules explain checked and unchecked factors honestly', () => {
  const result = ask('Explain which compatibility checks FORGE runs')
  assert.match(result.reply, /CPU and motherboard socket/)
  assert.match(result.reply, /form factor/)
  assert.match(result.reply, /DDR5/)
  assert.match(result.reply, /radiator/)
  assert.match(result.reply, /Not checked/)
  assert.match(result.reply, /power draw vs PSU/i)
  assert.match(result.reply, /not published system requirements/i)
  assert.match(result.reply, /planning estimates/i)

  const suitability = ask('Explain how suitability estimates work')
  assert.match(suitability.reply, /planning profiles/i)
  assert.match(suitability.reply, /Not checked/)
})

test('budget replies are engine-backed and handle below-minimum and cheapest queries', () => {
  const plan = ask('Recommend parts for a $1,200 gaming PC')
  assert.match(plan.reply, /Budget plans for \$1,200 · Gaming/)
  assert.match(plan.reply, /Balanced plan/)
  assert.match(plan.reply, /planning estimates/i)
  assert.ok(plan.actions.some((action) => action.to === '/budget?budget=1200&use=gaming'))
  assert.ok(plan.actions.every((action) => action.to.startsWith('/')))

  const tooLow = ask('What can I build with a $300 gaming PC?')
  assert.ok(tooLow.reply.includes(formatUSD(cheapestBudget)))
  assert.ok(tooLow.actions.some((action) => action.to === `/budget?budget=${cheapestBudget}&use=gaming`))

  const cheapest = ask('What is the cheapest compatible build?')
  assert.ok(cheapest.reply.includes(formatUSD(cheapestBudget)))
  assert.ok(PARTS.some((item) => item.category === 'Processor' && cheapest.reply.includes(item.name)))
  assert.match(cheapest.reply, /planning estimates/i)

  const generalFallback = ask('What can I build with a $1,200 budget?')
  assert.match(generalFallback.reply, /Everyday & office/)
  assert.match(generalFallback.reply, /no workload detected/i)
})

test('catalog searches filter by category, price cap, and socket without pretending to be budget plans', () => {
  const cpus = ask('Show processors under $200')
  assert.match(cpus.reply, /Processors in the catalog under \$200/)
  assert.ok(cpus.reply.includes(part('cpu-01').name))
  assert.ok(cpus.reply.includes(part('cpu-03').name))
  assert.ok(!cpus.reply.includes(part('cpu-04').name))
  assert.doesNotMatch(cpus.reply, /Budget plans for/)
  assert.ok(cpus.actions.some((action) => action.to === '/products/category/processors'))

  const boards = ask('Show AM5 motherboards')
  assert.match(boards.reply, /Motherboards in the catalog with AM5 support/)
  assert.doesNotMatch(boards.reply, /Z790M/)
  assert.ok(boards.actions.some((action) => action.to === '/products/category/motherboards'))

  const none = ask('Show graphics cards under $50')
  assert.match(none.reply, /could not find/i)
  assert.ok(none.reply.includes(formatUSD(Math.min(...PARTS.filter((item) => item.category === 'Graphics card').map((item) => item.price)))))

  const overview = ask('What components do you have?')
  assert.match(overview.reply, /80 parts across 8 categories/)
  assert.match(overview.reply, /CPU Coolers/)
})

test('part questions report compatibility against the saved build and list compatible alternatives', () => {
  const cpu = part('cpu-02')
  const compatible = ask(`Is ${cpu.name} compatible with my build?`, buildContext(['cpu-01', 'motherboard-02', 'cooler-02', 'memory-01', 'gpu-02', 'storage-02', 'psu-02', 'case-02']))
  assert.ok(compatible.reply.includes(cpu.name))
  assert.ok(compatible.reply.includes(`would replace ${part('cpu-01').name}`))
  assert.match(compatible.reply, /no conflicts found/i)
  assert.ok(compatible.actions.some((action) => action.to === `/products/part/${cpu.id}`))

  const mismatch = ask(`Is ${cpu.name} compatible with my build?`, buildContext(['cpu-01', 'motherboard-09']))
  assert.match(mismatch.reply, /does not match|sockets do not match/i)

  const related = ask(`Show me compatible parts for ${cpu.name}`)
  assert.ok(related.reply.includes(`Potential matches for ${cpu.name}`))
  assert.match(related.reply, /Potential motherboard matches/)
  assert.match(related.reply, /Potential cooler matches/)
  assert.match(related.reply, /not SKU-verified/i)
  assert.doesNotMatch(related.reply, /More processor options/)
})

test('profile replies separate illustrative targets from verified requirements and compare builds', () => {
  const profile = ask('Tell me about Video Editing Workstation')
  assert.match(profile.reply, /Planning targets, not published system requirements/i)
  const videoProfile = JSON.parse(readFileSync(new URL('../client/src/data/games.json', import.meta.url), 'utf8')).find((item) => item.id === 'video-editing')
  assert.ok(profile.reply.includes(`${videoProfile.minimum.ramGB} GB minimum / ${videoProfile.recommended.ramGB} GB recommended`))
  assert.match(profile.reply, /planning budget for this profile is \$1,800/)
  assert.ok(profile.actions.some((action) => action.to === '/games/video-editing'))
  assert.ok(profile.actions.some((action) => action.to === '/budget?budget=1800&use=video-editing'))

  const compared = ask('Tell me about Video Editing Workstation', buildContext(['cpu-03', 'motherboard-02', 'cooler-02', 'memory-01', 'gpu-02', 'storage-02', 'psu-02', 'case-02']))
  assert.match(compared.reply, /Against your current build/)
  assert.ok(compared.reply.includes(`Memory: you have 16 GB vs ${videoProfile.minimum.ramGB} GB min / ${videoProfile.recommended.ramGB} GB rec`))

  const all = ask('Which profiles does my build meet?', buildContext(['cpu-03', 'motherboard-02', 'cooler-02', 'memory-01', 'gpu-02', 'storage-02', 'psu-02', 'case-02']))
  const profiles = JSON.parse(readFileSync(new URL('../client/src/data/games.json', import.meta.url), 'utf8'))
  assert.ok(all.reply.includes(profiles.find((item) => item.id === 'competitive-shooter').name))
  assert.match(all.reply, /Meets minimum or recommended targets:/)
  assert.match(all.reply, /not verified system requirements/i)

  const empty = ask('What games can my PC run?')
  assert.match(empty.reply, /10 profiles for games and software/)
})

test('page context drives plan comparison, sample builds, page overviews, and upgrades', () => {
  const comparison = ask('Which of these plans is best for gaming?', {
    page: { page: 'budget', pageLabel: 'Budget finder', budget: 1200, useCase: 'general' },
    build: { items: [] },
  })
  assert.match(comparison.reply, /How the gaming plans at \$1,200 differ/)
  assert.match(comparison.reply, /Best value spends at most 90%/)
  assert.match(comparison.reply, /Future-room plan upgrades memory/)
  assert.ok(comparison.actions.some((action) => action.to === '/budget?budget=1200&use=gaming'))

  const samples = ask('Which sample build is best for gaming?', {
    page: {
      page: 'sample-builds',
      pageLabel: 'Sample builds',
      samples: [
        { id: 'everyday-700', label: 'Everyday & office starter', budget: 700, useCase: 'general', total: 690 },
        { id: 'gaming-1200', label: 'Balanced 1440p-style gaming', budget: 1200, useCase: 'gaming', total: 1160 },
        { id: 'gaming-1800', label: 'High-refresh gaming', budget: 1800, useCase: 'gaming', total: 1700 },
      ],
    },
    build: { items: [] },
  })
  assert.match(samples.reply, /Sample builds suited to gaming/)
  assert.match(samples.reply, /Balanced 1440p-style gaming/)
  assert.doesNotMatch(samples.reply, /Everyday & office starter/)

  const upgrades = ask('Find compatible upgrades in the catalog', buildContext(['cpu-03', 'motherboard-02', 'cooler-02', 'memory-01', 'gpu-02', 'storage-02', 'psu-02', 'case-02']))
  assert.match(upgrades.reply, /Next compatible upgrades/)
  assert.match(upgrades.reply, new RegExp(`Processor: ${part('cpu-03').name} →`))
  assert.match(upgrades.reply, /planning estimates/i)

  const overview = ask('Where am I?', { page: { page: 'budget', pageLabel: 'Budget finder' }, build: { items: [] } })
  assert.match(overview.reply, /Budget finder/)
  assert.ok(overview.actions.some((action) => action.to === '/builder'))

  const buying = ask('What should I check before buying?')
  assert.match(buying.reply, /Confirm physical fit yourself/)
  assert.match(buying.reply, /planning estimates/i)
})

test('responses always use safe internal actions and non-empty replies', () => {
  const prompts = ['hello', 'thanks', 'What can you do?', 'asdf qwerty random text', 'show me everything', '']
  for (const prompt of prompts) {
    const result = ask(prompt)
    assert.equal(typeof result.reply, 'string')
    assert.ok(result.reply.length > 0)
    assert.equal(result.mode, 'local')
    assert.ok(Array.isArray(result.actions))
    assert.ok(result.actions.every((action) => typeof action.label === 'string' && action.to.startsWith('/')))
    assert.ok(Array.isArray(result.suggestions))
    assert.ok(result.suggestions.length <= 4)
  }
})
