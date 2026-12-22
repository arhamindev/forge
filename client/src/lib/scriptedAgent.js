const LIMITS_NOTE = 'FORGE checks CPU/motherboard socket, cooler mounting, motherboard form factor, memory generation, and radiator clearance. It does not verify GPU length, air-cooler height, case fan support, or power draw, and catalog prices are planning estimates.'

function lastUserMessage(payload) {
  const messages = Array.isArray(payload?.messages) ? payload.messages : []
  const message = [...messages].reverse().find((item) => item?.role === 'user' && typeof item.content === 'string')
  return String(message?.content ?? '').trim()
}

function parseBudget(text) {
  const dollar = text.match(/\$\s*([\d,]+(?:\.\d+)?)\s*(k)?\b/i)
  if (dollar) {
    const value = Number(dollar[1].replace(/,/g, '')) * (dollar[2] ? 1000 : 1)
    if (Number.isFinite(value) && value >= 300) return Math.min(20000, Math.round(value))
  }
  const contextual = text.match(/\b(?:budget|under|around|about|max|up to|for|with)\s+\$?([\d,]+(?:\.\d+)?)\b/i)
  if (contextual) {
    const value = Number(contextual[1].replace(/,/g, ''))
    if (Number.isFinite(value) && value >= 300) return Math.min(20000, Math.round(value))
  }
  return null
}

function detectUse(text) {
  const lower = text.toLowerCase()
  if (/\b(gam(e|es|ing)|fps|esports|1080p|1440p|4k)\b/.test(lower)) return { id: 'gaming', label: 'Gaming' }
  if (/\b(video edit|editing|premiere|davinci|streaming|youtube)\b/.test(lower)) return { id: 'video-editing', label: 'Video editing' }
  if (/\b(motion graphics|animation|after effects|vfx)\b/.test(lower)) return { id: 'motion-graphics', label: 'Motion graphics' }
  if (/\b(graphic design|photoshop|illustration|branding)\b/.test(lower)) return { id: 'graphic-design', label: 'Graphic design' }
  if (/\b(3d|cad|blender|modeling|modelling|rendering)\b/.test(lower)) return { id: '3d-modeling', label: '3D modeling' }
  if (/\b(audio|music|daw|mixing|mastering)\b/.test(lower)) return { id: 'audio-production', label: 'Audio production' }
  if (/\b(code|coding|develop|programming|software engineering|devops)\b/.test(lower)) return { id: 'software-development', label: 'Software development' }
  return { id: 'general', label: 'Everyday use' }
}

function buildSummary(payload) {
  const build = payload?.context?.build
  if (!build || typeof build !== 'object') return { filled: 0, total: 0, complete: false }
  const filled = Array.isArray(build.items) ? build.items.length : 0
  const total = Number(build.total) || 0
  return { filled, total, complete: Boolean(build.complete) }
}

function makeReply(reply, { actions = [], suggestions, payload } = {}) {
  const pageSuggestions = Array.isArray(payload?.context?.page?.suggestions)
    ? payload.context.page.suggestions.filter((item) => typeof item === 'string').slice(0, 4)
    : []
  return {
    reply: reply.trim(),
    mode: 'local',
    scripted: true,
    actions: actions.filter((action) => action?.label && action?.to?.startsWith('/')).slice(0, 4),
    suggestions: suggestions ?? (pageSuggestions.length ? pageSuggestions : [
      'What can I build with a $1,200 budget?',
      'Explain which compatibility checks FORGE runs',
      'Help me choose a graphics card',
      'Which games can my build run?',
    ]),
  }
}

export function buildScriptedAgentReply(payload = {}) {
  const text = lastUserMessage(payload)
  const lower = text.toLowerCase()
  const page = payload?.context?.page
  const build = buildSummary(payload)

  if (!text) {
    return makeReply('Ask me about a part, your build, a budget, or a game profile and I will point you to the right FORGE tool.', { payload })
  }

  if (/^(hi|hello|hey|salam)\b/i.test(lower)) {
    return makeReply(
      'Hi! I am the local FORGE guide. I can help you choose components, explain compatibility checks, summarize budget plans, and point you to the right page.',
      {
        payload,
        actions: [
          { label: 'Open PC Builder', to: '/builder' },
          { label: 'Plan by budget', to: '/budget' },
          { label: 'Browse components', to: '/products' },
        ],
      },
    )
  }

  if (/\b(compatib|checks?|socket|motherboard fit|issues?|review|my build|missing parts?|what's wrong)\b/i.test(lower)) {
    const buildLine = build.filled > 0
      ? `From the saved build context, you have ${build.filled} of 8 parts selected with an estimated total of $${build.total.toLocaleString('en-US')}.`
      : 'Your saved build is currently empty.'
    return makeReply(
      `${buildLine} Open the PC Builder to see the live compatibility panel for your parts.\n\n${LIMITS_NOTE}`,
      {
        payload,
        actions: [
          { label: 'Open PC Builder', to: '/builder' },
          { label: 'Browse components', to: '/products' },
        ],
        suggestions: build.complete
          ? ['Which games can my build run?', 'What should I check before buying?', 'Review my current build']
          : ['What parts am I missing?', 'Help me choose a graphics card', 'Explain which compatibility checks FORGE runs'],
      },
    )
  }

  if (/\b(gam(e|es|ing)|software|performance|fps|run|play|suitab|profile|benchmark)\b/i.test(lower)) {
    const gateLine = build.complete
      ? 'Your saved build has all eight slots filled, so Games & Software can compare it with planning profiles.'
      : 'Games & Software unlocks after you fill all eight slots in the PC Builder.'
    return makeReply(
      `${gateLine} Comparisons use CPU cores, GPU memory, RAM, and storage against planning targets. They are estimates from specifications, not measured frame rates or benchmark results.`,
      {
        payload,
        actions: [
          ...(build.complete ? [{ label: 'Open Games & Software', to: '/games' }] : []),
          { label: 'Open PC Builder', to: '/builder' },
          { label: 'Plan by budget', to: '/budget' },
        ],
      },
    )
  }

  if (/\b(budget|build|plan|recommend|suggest|pc under|under \$|how much)\b/i.test(lower)) {
    const budget = parseBudget(text)
    const use = detectUse(text)
    if (budget) {
      return makeReply(
        `I can open the Budget finder for a $${budget.toLocaleString('en-US')} ${use.label.toLowerCase()} plan. It generates complete configurations with no detected hard conflicts, but some checks and source verification remain unresolved; prices are estimates, not live retailer quotes.`,
        {
          payload,
          actions: [
            { label: `See ${use.label} plans`, to: `/budget?budget=${budget}&use=${use.id}` },
            { label: 'Open Budget finder', to: '/budget' },
            { label: 'Open PC Builder', to: '/builder' },
          ],
        },
      )
    }
    return makeReply(
      'Tell me an amount and main use, for example “$1,200 gaming PC”, or open the Budget finder and enter them there. For ready-made configurations, sample builds can be loaded straight into the PC Builder.',
      {
        payload,
        actions: [
          { label: 'Open Budget finder', to: '/budget' },
          { label: 'View sample builds', to: '/builds' },
          { label: 'Open PC Builder', to: '/builder' },
        ],
      },
    )
  }

  if (/\b(graphics card|gpu|processor|cpu|motherboard|memory|ram|storage|ssd|power supply|psu|case|cooler|cooling|choose|pick|component|part)\b/i.test(lower)) {
    return makeReply(
      'Browse the component catalog to filter by category, manufacturer, and maximum price, then add parts to your build or cart. The PC Builder flags socket, form-factor, memory-generation, and cooler-mounting conflicts as you select parts.',
      {
        payload,
        actions: [
          { label: 'Browse components', to: '/products' },
          { label: 'Open PC Builder', to: '/builder' },
        ],
      },
    )
  }

  if (/\b(where|how do i|navigate|page|cart|sample|builds|budget|builder|catalog|home)\b/i.test(lower)) {
    const pageLabel = page?.pageLabel ? ` You are currently on ${page.pageLabel}.` : ''
    return makeReply(
      `Use the navigation to move between the PC Builder, Components catalog, Budget finder, and Sample builds.${pageLabel}`,
      {
        payload,
        actions: [
          { label: 'Open PC Builder', to: '/builder' },
          { label: 'Browse components', to: '/products' },
          { label: 'Open Budget finder', to: '/budget' },
          { label: 'View sample builds', to: '/builds' },
        ],
      },
    )
  }

  return makeReply(
    `I am a scripted FORGE guide demo, so I can help with component choices, compatibility rules, budget plans, game-fit estimates, and finding your way around the site.\n\n${LIMITS_NOTE}`,
    {
      payload,
      actions: [
        { label: 'Open PC Builder', to: '/builder' },
        { label: 'Browse components', to: '/products' },
        { label: 'Plan by budget', to: '/budget' },
      ],
    },
  )
}
