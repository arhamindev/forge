import { useEffect, useRef } from 'react'
import './HeroDottedBackground.css'

const TAU = Math.PI * 2
const BASE_RGB = '186, 199, 255'
const GLOW_RGB = '143, 157, 255'
const VIOLET_RGB = '176, 140, 255'
const BASE_RADIUS = 1.15
const PUSH_DISTANCE = 11
const BAND_ALPHA = [0.3, 0.44, 0.58, 0.74, 0.92]

const AMBIENT_QUERY = '(max-width: 1024px)'
const AMBIENT_SPEED_MIN = 2.2
const AMBIENT_SPEED_RANGE = 4.6
const AMBIENT_TURN_MIN = 0.1
const AMBIENT_TURN_RANGE = 0.26
const AMBIENT_SWAY_RATE = 0.32
const AMBIENT_SWAY_AMOUNT = 0.55
const AMBIENT_HOME_PULL = 0.26
const AMBIENT_RESPONSE = 1.8
const AMBIENT_PUSH = 150
const AMBIENT_DRAG = 0.55
const AMBIENT_MAX_VELOCITY = 460
const AMBIENT_MAX_DRIFT = 34
const AMBIENT_DRAG_LAG = 0.045
const AMBIENT_RETURN_BOOST = 0.55
const AMBIENT_BOOST_DECAY = 1.2

export default function HeroDottedBackground() {
  const hostRef = useRef(null)
  const canvasRef = useRef(null)

  useEffect(() => {
    const host = hostRef.current
    const canvas = canvasRef.current
    if (!host || !canvas) return undefined
    const context = canvas.getContext('2d')
    if (!context) return undefined

    const hero = host.closest('.home-hero') ?? host
    const motionQuery = typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null
    const ambientQuery = typeof window.matchMedia === 'function'
      ? window.matchMedia(AMBIENT_QUERY)
      : null
    let reduced = Boolean(motionQuery?.matches)
    let ambient = Boolean(ambientQuery?.matches)
    let inView = true

    let width = 0
    let height = 0
    let spacing = 24
    let radius = 150
    let dotCount = 0
    let dotPositions = null
    let frame = 0
    let lastTime = 0
    let elapsed = 0
    let returnBoost = 0
    const bands = BAND_ALPHA.map(() => [])

    let driftX = null
    let driftY = null
    let velocityX = null
    let velocityY = null
    let heading = null
    let turnRate = null
    let speed = null
    let swayPhase = null

    const pointer = {
      x: 0,
      y: 0,
      targetX: 0,
      targetY: 0,
      strength: 0,
      targetStrength: 0,
      velocityX: 0,
      velocityY: 0,
      targetVelocityX: 0,
      targetVelocityY: 0,
      lastTime: 0,
    }

    function resetPointer() {
      pointer.strength = 0
      pointer.targetStrength = 0
      pointer.velocityX = 0
      pointer.velocityY = 0
      pointer.targetVelocityX = 0
      pointer.targetVelocityY = 0
      pointer.lastTime = 0
      returnBoost = 0
    }

    function ensureAmbientArrays() {
      if (driftX && driftX.length === dotCount) return
      const previousCount = driftX ? driftX.length : 0
      const nextDriftX = new Float32Array(dotCount)
      const nextDriftY = new Float32Array(dotCount)
      const nextVelocityX = new Float32Array(dotCount)
      const nextVelocityY = new Float32Array(dotCount)
      const nextHeading = new Float32Array(dotCount)
      const nextTurnRate = new Float32Array(dotCount)
      const nextSpeed = new Float32Array(dotCount)
      const nextSwayPhase = new Float32Array(dotCount)
      const keep = Math.min(previousCount, dotCount)
      if (keep > 0) {
        nextDriftX.set(driftX.subarray(0, keep))
        nextDriftY.set(driftY.subarray(0, keep))
        nextVelocityX.set(velocityX.subarray(0, keep))
        nextVelocityY.set(velocityY.subarray(0, keep))
        nextHeading.set(heading.subarray(0, keep))
        nextTurnRate.set(turnRate.subarray(0, keep))
        nextSpeed.set(speed.subarray(0, keep))
        nextSwayPhase.set(swayPhase.subarray(0, keep))
      }
      for (let index = keep; index < dotCount; index += 1) {
        nextHeading[index] = Math.random() * TAU
        const direction = Math.random() < 0.5 ? -1 : 1
        nextTurnRate[index] = direction * (AMBIENT_TURN_MIN + Math.random() * AMBIENT_TURN_RANGE)
        nextSpeed[index] = AMBIENT_SPEED_MIN + Math.random() * AMBIENT_SPEED_RANGE
        nextSwayPhase[index] = Math.random() * TAU
      }
      driftX = nextDriftX
      driftY = nextDriftY
      velocityX = nextVelocityX
      velocityY = nextVelocityY
      heading = nextHeading
      turnRate = nextTurnRate
      speed = nextSpeed
      swayPhase = nextSwayPhase
    }

    function draw() {
      if (!dotPositions || !width || !height) return
      context.clearRect(0, 0, width, height)

      const active = pointer.strength > 0.01
      const pointerRadius = radius
      const pointerRadiusSq = pointerRadius * pointerRadius
      const movingAmbient = ambient && driftX && driftX.length === dotCount

      if (active) {
        const glowRadius = pointerRadius * 0.95
        const glow = context.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, glowRadius)
        glow.addColorStop(0, `rgba(${GLOW_RGB}, ${0.12 * pointer.strength})`)
        glow.addColorStop(0.48, `rgba(${VIOLET_RGB}, ${0.055 * pointer.strength})`)
        glow.addColorStop(1, `rgba(${VIOLET_RGB}, 0)`)
        context.fillStyle = glow
        context.fillRect(pointer.x - glowRadius, pointer.y - glowRadius, glowRadius * 2, glowRadius * 2)
      }

      for (let band = 0; band < bands.length; band += 1) bands[band].length = 0

      context.fillStyle = `rgba(${BASE_RGB}, 0.21)`
      context.beginPath()
      for (let index = 0; index < dotCount; index += 1) {
        let x = dotPositions[index * 2]
        let y = dotPositions[index * 2 + 1]
        if (movingAmbient) {
          x += driftX[index]
          y += driftY[index]
          if (x < 2) x = 2
          else if (x > width - 2) x = width - 2
          if (y < 2) y = 2
          else if (y > height - 2) y = height - 2
        }
        let influence = 0
        let dx = 0
        let dy = 0
        let distance = 0

        if (active) {
          dx = x - pointer.x
          dy = y - pointer.y
          const distanceSq = dx * dx + dy * dy
          if (distanceSq < pointerRadiusSq) {
            distance = Math.sqrt(distanceSq)
            const falloff = 1 - distance / pointerRadius
            influence = falloff * falloff * (3 - 2 * falloff) * pointer.strength
          }
        }

        if (influence > 0.02) {
          const band = Math.min(bands.length - 1, Math.floor(influence * bands.length))
          const dragX = movingAmbient ? pointer.velocityX * AMBIENT_DRAG_LAG * influence : 0
          const dragY = movingAmbient ? pointer.velocityY * AMBIENT_DRAG_LAG * influence : 0
          bands[band].push(x, y, dx, dy, distance, influence, dragX, dragY)
        } else {
          context.moveTo(x + BASE_RADIUS, y)
          context.arc(x, y, BASE_RADIUS, 0, TAU)
        }
      }
      context.fill()

      for (let band = 0; band < bands.length; band += 1) {
        const entries = bands[band]
        if (entries.length === 0) continue
        context.fillStyle = `rgba(${BASE_RGB}, ${BAND_ALPHA[band]})`
        context.beginPath()
        for (let i = 0; i < entries.length; i += 8) {
          const x = entries[i]
          const y = entries[i + 1]
          const dx = entries[i + 2]
          const dy = entries[i + 3]
          const distance = entries[i + 4]
          const influence = entries[i + 5]
          const dragX = entries[i + 6]
          const dragY = entries[i + 7]
          const push = distance > 0.001 ? (influence * PUSH_DISTANCE) / distance : 0
          const drawX = x + dx * push + dragX
          const drawY = y + dy * push + dragY
          const dotRadius = BASE_RADIUS + influence * 1.85
          context.moveTo(drawX + dotRadius, drawY)
          context.arc(drawX, drawY, dotRadius, 0, TAU)
        }
        context.fill()
      }
    }

    function updateAmbient(delta) {
      elapsed += delta
      const ease = 1 - Math.exp(-12 * delta)
      pointer.x += (pointer.targetX - pointer.x) * ease
      pointer.y += (pointer.targetY - pointer.y) * ease
      pointer.strength += (pointer.targetStrength - pointer.strength) * ease
      pointer.velocityX += (pointer.targetVelocityX - pointer.velocityX) * ease
      pointer.velocityY += (pointer.targetVelocityY - pointer.velocityY) * ease
      const velocityDecay = Math.exp(-7 * delta)
      pointer.targetVelocityX *= velocityDecay
      pointer.targetVelocityY *= velocityDecay
      if (pointer.targetStrength === 0 && pointer.strength < 0.002) pointer.strength = 0

      returnBoost *= Math.exp(-AMBIENT_BOOST_DECAY * delta)
      const active = pointer.strength > 0.01
      const pointerRadiusSq = radius * radius
      const response = 1 - Math.exp(-AMBIENT_RESPONSE * delta)
      const homePull = AMBIENT_HOME_PULL + AMBIENT_RETURN_BOOST * returnBoost

      for (let index = 0; index < dotCount; index += 1) {
        const nextHeading = heading[index] + turnRate[index] * delta
        heading[index] = nextHeading
        const angle = nextHeading + Math.sin(elapsed * AMBIENT_SWAY_RATE + swayPhase[index]) * AMBIENT_SWAY_AMOUNT
        let targetVelocityX = Math.cos(angle) * speed[index] - driftX[index] * homePull
        let targetVelocityY = Math.sin(angle) * speed[index] - driftY[index] * homePull

        if (active) {
          const dx = dotPositions[index * 2] + driftX[index] - pointer.x
          const dy = dotPositions[index * 2 + 1] + driftY[index] - pointer.y
          const distanceSq = dx * dx + dy * dy
          if (distanceSq < pointerRadiusSq) {
            const distance = Math.sqrt(distanceSq)
            const falloff = 1 - distance / radius
            const influence = falloff * falloff * (3 - 2 * falloff) * pointer.strength
            if (influence > 0.001) {
              const inverse = distance > 0.001 ? 1 / distance : 0
              targetVelocityX += (dx * inverse * AMBIENT_PUSH + pointer.velocityX * AMBIENT_DRAG) * influence
              targetVelocityY += (dy * inverse * AMBIENT_PUSH + pointer.velocityY * AMBIENT_DRAG) * influence
            }
          }
        }

        let vx = velocityX[index] + (targetVelocityX - velocityX[index]) * response
        let vy = velocityY[index] + (targetVelocityY - velocityY[index]) * response
        let offsetX = driftX[index] + vx * delta
        let offsetY = driftY[index] + vy * delta
        if (offsetX > AMBIENT_MAX_DRIFT) {
          offsetX = AMBIENT_MAX_DRIFT
          if (vx > 0) vx = 0
        } else if (offsetX < -AMBIENT_MAX_DRIFT) {
          offsetX = -AMBIENT_MAX_DRIFT
          if (vx < 0) vx = 0
        }
        if (offsetY > AMBIENT_MAX_DRIFT) {
          offsetY = AMBIENT_MAX_DRIFT
          if (vy > 0) vy = 0
        } else if (offsetY < -AMBIENT_MAX_DRIFT) {
          offsetY = -AMBIENT_MAX_DRIFT
          if (vy < 0) vy = 0
        }
        driftX[index] = offsetX
        driftY[index] = offsetY
        velocityX[index] = vx
        velocityY[index] = vy
      }
    }

    function step(now) {
      frame = 0
      if (reduced) {
        resetPointer()
        draw()
        return
      }
      const delta = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016
      lastTime = now

      if (ambient) {
        updateAmbient(delta)
        draw()
        if (!reduced && inView && !document.hidden) {
          frame = window.requestAnimationFrame(step)
        } else {
          lastTime = 0
        }
        return
      }

      const ease = 1 - Math.exp(-14 * delta)
      pointer.x += (pointer.targetX - pointer.x) * ease
      pointer.y += (pointer.targetY - pointer.y) * ease
      pointer.strength += (pointer.targetStrength - pointer.strength) * ease

      const settled = Math.abs(pointer.targetX - pointer.x) < 0.15
        && Math.abs(pointer.targetY - pointer.y) < 0.15
        && Math.abs(pointer.targetStrength - pointer.strength) < 0.004

      if (settled) {
        pointer.x = pointer.targetX
        pointer.y = pointer.targetY
        pointer.strength = pointer.targetStrength
        lastTime = 0
        draw()
        return
      }

      draw()
      frame = window.requestAnimationFrame(step)
    }

    function cancelLoop() {
      if (frame) {
        window.cancelAnimationFrame(frame)
        frame = 0
      }
      lastTime = 0
    }

    function schedule() {
      if (frame || reduced) return
      if (ambient && (!inView || document.hidden)) return
      lastTime = 0
      frame = window.requestAnimationFrame(step)
    }

    function measure() {
      const rect = host.getBoundingClientRect()
      width = Math.max(1, Math.round(rect.width))
      height = Math.max(1, Math.round(rect.height))
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.max(1, Math.round(width * dpr))
      canvas.height = Math.max(1, Math.round(height * dpr))
      context.setTransform(dpr, 0, 0, dpr, 0, 0)

      spacing = width < 640 ? 20 : width < 1025 ? 22 : 26
      radius = width < 640 ? 115 : width < 1025 ? 145 : 178

      const offsetX = spacing / 2
      const offsetY = spacing / 2
      const columns = Math.max(0, Math.ceil((width - offsetX) / spacing))
      const rows = Math.max(0, Math.ceil((height - offsetY) / spacing))
      dotCount = columns * rows
      dotPositions = new Float32Array(dotCount * 2)
      let cursor = 0
      for (let row = 0; row < rows; row += 1) {
        const y = offsetY + row * spacing
        for (let column = 0; column < columns; column += 1) {
          dotPositions[cursor] = offsetX + column * spacing
          dotPositions[cursor + 1] = y
          cursor += 2
        }
      }

      ensureAmbientArrays()
      pointer.x = pointer.targetX
      pointer.y = pointer.targetY
    }

    function setTarget(clientX, clientY, snap) {
      const rect = hero.getBoundingClientRect()
      const x = clientX - rect.left
      const y = clientY - rect.top
      const now = performance.now()
      if (snap || pointer.targetStrength === 0) {
        pointer.x = x
        pointer.y = y
        pointer.velocityX = 0
        pointer.velocityY = 0
        pointer.targetVelocityX = 0
        pointer.targetVelocityY = 0
        returnBoost = 0
      } else {
        const elapsedSeconds = (now - pointer.lastTime) / 1000
        if (elapsedSeconds > 0.004) {
          const dt = Math.min(0.1, elapsedSeconds)
          const limit = AMBIENT_MAX_VELOCITY
          const rawX = (x - pointer.targetX) / dt
          const rawY = (y - pointer.targetY) / dt
          const velocityXTarget = Math.max(-limit, Math.min(limit, rawX))
          const velocityYTarget = Math.max(-limit, Math.min(limit, rawY))
          pointer.targetVelocityX = pointer.targetVelocityX * 0.4 + velocityXTarget * 0.6
          pointer.targetVelocityY = pointer.targetVelocityY * 0.4 + velocityYTarget * 0.6
        }
      }
      pointer.targetX = x
      pointer.targetY = y
      pointer.targetStrength = 1
      pointer.lastTime = now
      schedule()
    }

    function release() {
      if (pointer.targetStrength === 0) return
      pointer.targetStrength = 0
      pointer.targetVelocityX = 0
      pointer.targetVelocityY = 0
      pointer.lastTime = 0
      returnBoost = 1
      schedule()
    }

    function handlePointerMove(event) {
      if (ambient || reduced || event.pointerType === 'touch') return
      setTarget(event.clientX, event.clientY, pointer.targetStrength === 0)
    }

    function handlePointerLeave(event) {
      if (ambient || event.pointerType === 'touch') return
      release()
    }

    function handleTouchStart(event) {
      if (reduced) return
      const touch = event.touches[0]
      if (!touch) return
      setTarget(touch.clientX, touch.clientY, true)
    }

    function handleTouchMove(event) {
      if (reduced) return
      const touch = event.touches[0]
      if (!touch) return
      setTarget(touch.clientX, touch.clientY, false)
    }

    function handleTouchEnd(event) {
      if (event.touches.length === 0) release()
    }

    function handleMotionChange(event) {
      reduced = event.matches
      cancelLoop()
      resetPointer()
      draw()
      if (!reduced && ambient) schedule()
    }

    function handleAmbientChange(event) {
      ambient = event.matches
      cancelLoop()
      resetPointer()
      draw()
      if (ambient && !reduced) schedule()
    }

    function handleVisibilityChange() {
      if (document.hidden) {
        if (ambient) cancelLoop()
        return
      }
      if (ambient) schedule()
      else if (!reduced && pointer.targetStrength > 0) schedule()
    }

    measure()
    draw()

    const observer = new ResizeObserver(() => {
      measure()
      draw()
      if (ambient && !reduced) schedule()
    })
    observer.observe(host)

    let intersection = null
    if (typeof IntersectionObserver === 'function') {
      intersection = new IntersectionObserver((entries) => {
        const entry = entries[entries.length - 1]
        const nextInView = Boolean(entry?.isIntersecting)
        if (nextInView === inView) return
        inView = nextInView
        if (!inView) {
          if (ambient) cancelLoop()
          return
        }
        if (ambient && !reduced) schedule()
      }, { threshold: 0 })
      intersection.observe(hero)
    }

    hero.addEventListener('pointermove', handlePointerMove, { passive: true })
    hero.addEventListener('pointerleave', handlePointerLeave, { passive: true })
    hero.addEventListener('touchstart', handleTouchStart, { passive: true })
    hero.addEventListener('touchmove', handleTouchMove, { passive: true })
    hero.addEventListener('touchend', handleTouchEnd, { passive: true })
    hero.addEventListener('touchcancel', handleTouchEnd, { passive: true })
    motionQuery?.addEventListener('change', handleMotionChange)
    ambientQuery?.addEventListener('change', handleAmbientChange)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    if (ambient && !reduced) schedule()

    return () => {
      cancelLoop()
      observer.disconnect()
      intersection?.disconnect()
      hero.removeEventListener('pointermove', handlePointerMove)
      hero.removeEventListener('pointerleave', handlePointerLeave)
      hero.removeEventListener('touchstart', handleTouchStart)
      hero.removeEventListener('touchmove', handleTouchMove)
      hero.removeEventListener('touchend', handleTouchEnd)
      hero.removeEventListener('touchcancel', handleTouchEnd)
      motionQuery?.removeEventListener('change', handleMotionChange)
      ambientQuery?.removeEventListener('change', handleAmbientChange)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  return (
    <div className="hero-dots" ref={hostRef} aria-hidden="true">
      <canvas className="hero-dots__canvas" ref={canvasRef} />
    </div>
  )
}
