import { Component, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, useGLTF } from '@react-three/drei'
import { ACESFilmicToneMapping, PerspectiveCamera, Vector3 } from 'three'
import gamingPcUrl from '../../assets/models/gaming-pc.glb?url'
import './HeroPCVisual.css'

const FOV = 28
const CAMERA_POSITION = [-2.5, 0.85, 6.6]
const CAMERA_TARGET = [0.03, 0, 0]
const MODEL_CENTER = [-0.003, 0.235, -0.005]
const MODEL_SCALE = 2.32 / 0.47
const BASE_YAW = 0.2
const BASE_PITCH = 0.03
const YAW_RANGE = 0.34
const PITCH_RANGE = 0.11

const LEFT_LABEL_WIDTH = 104
const RIGHT_LABEL_WIDTH = 90
const RIGHT_LABEL_INSET = 20
const LABEL_HEIGHT = 36

const CALLOUTS = [
  {
    id: 'glass',
    label: 'Tempered glass panel',
    anchor: [-0.121, 0.42, 0.12],
    side: 'left',
    top: 0.16,
  },
  {
    id: 'cpu',
    label: 'CPU cooler',
    anchor: [-0.012, 0.343, -0.0685],
    side: 'left',
    top: 0.34,
  },
  {
    id: 'gpu',
    label: 'Graphics card',
    anchor: [0.0047, 0.2163, -0.08],
    side: 'left',
    top: 0.58,
  },
  {
    id: 'front',
    label: 'Front intake fans',
    anchor: [-0.006, 0.23, 0.1938],
    side: 'right',
    top: 0.47,
  },
]

class HeroSceneBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    this.props.onError?.(error)
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

function rotateModelPoint(point, pitch, yaw) {
  const pitchCos = Math.cos(pitch)
  const pitchSin = Math.sin(pitch)
  const yawCos = Math.cos(yaw)
  const yawSin = Math.sin(yaw)
  const [x, y, z] = point
  return [
    yawCos * x + yawSin * z,
    pitchSin * yawSin * x + pitchCos * y - pitchSin * yawCos * z,
    -pitchCos * yawSin * x + pitchSin * y + pitchCos * yawCos * z,
  ]
}

function modelScaleForWidth(width) {
  if (!width) return MODEL_SCALE
  return MODEL_SCALE * Math.min(1, Math.max(0.86, width / 560))
}

function nativeToWorld(point, pitch = 0, yaw = 0, scale = MODEL_SCALE) {
  const centered = [
    (point[0] - MODEL_CENTER[0]) * scale,
    (point[1] - MODEL_CENTER[1]) * scale,
    (point[2] - MODEL_CENTER[2]) * scale,
  ]
  return rotateModelPoint(centered, pitch, yaw)
}

function projectCallouts(width, height, pitch = 0, yaw = 0) {
  if (!width || !height) return []
  const scale = modelScaleForWidth(width)
  const camera = new PerspectiveCamera(FOV, width / height, 0.1, 50)
  camera.position.set(...CAMERA_POSITION)
  camera.lookAt(...CAMERA_TARGET)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()

  return CALLOUTS.map((callout) => {
    const projected = new Vector3(...nativeToWorld(callout.anchor, pitch, yaw, scale)).project(camera)
    const labelWidth = callout.side === 'left' ? LEFT_LABEL_WIDTH : RIGHT_LABEL_WIDTH
    const labelX = callout.side === 'left' ? 0 : width - labelWidth - RIGHT_LABEL_INSET
    const labelCenterY = callout.top * height + LABEL_HEIGHT / 2
    const attachX = callout.side === 'left' ? labelWidth + 8 : labelX - 8
    const anchorX = ((projected.x + 1) / 2) * width
    const anchorY = ((1 - projected.y) / 2) * height
    const bendX = callout.side === 'left'
      ? Math.max(attachX + 6, anchorX - 24)
      : Math.min(attachX - 6, anchorX + 24)
    const path = `M ${attachX.toFixed(1)} ${labelCenterY.toFixed(1)} L ${bendX.toFixed(1)} ${labelCenterY.toFixed(1)} L ${anchorX.toFixed(1)} ${anchorY.toFixed(1)}`
    return {
      ...callout,
      x: anchorX,
      y: anchorY,
      labelX,
      labelWidth,
      path,
    }
  })
}

function HeroModel({ onReady, viewRef, onFrame, scale }) {
  const { scene } = useGLTF(gamingPcUrl)
  const groupRef = useRef(null)
  const readyRef = useRef(false)
  const camera = useThree((state) => state.camera)
  const invalidate = useThree((state) => state.invalidate)

  useLayoutEffect(() => {
    camera.position.set(...CAMERA_POSITION)
    camera.lookAt(...CAMERA_TARGET)
    camera.updateMatrixWorld()
  }, [camera])

  useEffect(() => {
    const view = viewRef.current
    view.invalidate = invalidate
    return () => {
      if (view.invalidate === invalidate) view.invalidate = null
    }
  }, [invalidate, viewRef])

  useEffect(() => {
    invalidate()
  }, [invalidate])

  useFrame((state, rawDelta) => {
    if (!readyRef.current) {
      readyRef.current = true
      onReady?.()
    }
    const view = viewRef.current
    const delta = Math.min(rawDelta || 0.016, 0.1)
    const ease = 1 - Math.exp(-9 * delta)
    const pitchDiff = view.targetPitch - view.pitch
    const yawDiff = view.targetYaw - view.yaw
    view.pitch += pitchDiff * ease
    view.yaw += yawDiff * ease
    const moving = Math.abs(pitchDiff) > 0.0004 || Math.abs(yawDiff) > 0.0004
    if (!moving) {
      view.pitch = view.targetPitch
      view.yaw = view.targetYaw
    }
    if (groupRef.current) groupRef.current.rotation.set(view.pitch, view.yaw, 0)
    onFrame?.(view.pitch, view.yaw)
    if (moving) state.invalidate()
  })

  return (
    <>
      <ambientLight intensity={0.55} color="#dfe7ff" />
      <directionalLight position={[-4, 6, 6]} intensity={3.2} color="#f0f4ff" />
      <directionalLight position={[5, 3, -2]} intensity={1.5} color="#8f9dff" />
      <directionalLight position={[0, -3, 4]} intensity={0.8} color="#b08cff" />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={5} color="#eef3ff" position={[-4, 3, 6]} scale={[5, 8, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={4} color="#3d63ff" position={[6, 1, 2]} scale={[3, 7, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={3.6} color="#9a55ff" position={[-6, -1, 2]} scale={[3, 7, 1]} target={[0, 0, 0]} />
        <Lightformer form="circle" intensity={2.4} color="#bdd2ff" position={[0, 7, 1]} scale={4} target={[0, 0, 0]} />
      </Environment>
      <group ref={groupRef} rotation={[BASE_PITCH, BASE_YAW, 0]} scale={scale}>
        <primitive object={scene} position={[-MODEL_CENTER[0], -MODEL_CENTER[1], -MODEL_CENTER[2]]} />
      </group>
    </>
  )
}

useGLTF.preload(gamingPcUrl)

export default function HeroPCVisual() {
  const stageRef = useRef(null)
  const [sceneState, setSceneState] = useState('loading')
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 })
  const stageSizeRef = useRef(stageSize)
  const viewRef = useRef({
    pitch: BASE_PITCH,
    yaw: BASE_YAW,
    targetPitch: BASE_PITCH,
    targetYaw: BASE_YAW,
    invalidate: null,
  })
  const lineRefs = useRef(new Map())
  const dotRefs = useRef(new Map())

  const handleReady = useCallback(() => setSceneState('ready'), [])
  const handleError = useCallback(() => setSceneState('failed'), [])

  const updateCallouts = useCallback((pitch = viewRef.current.pitch, yaw = viewRef.current.yaw) => {
    const { width, height } = stageSizeRef.current
    if (!width || !height) return
    for (const callout of projectCallouts(width, height, pitch, yaw)) {
      const line = lineRefs.current.get(callout.id)
      if (line) line.setAttribute('d', callout.path)
      const dot = dotRefs.current.get(callout.id)
      if (dot) {
        dot.style.left = `${callout.x}px`
        dot.style.top = `${callout.y}px`
      }
    }
  }, [])

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return undefined
    const updateSize = () => {
      const rect = stage.getBoundingClientRect()
      const width = Math.round(rect.width)
      const height = Math.round(rect.height)
      if (!width || !height) return
      setStageSize((current) => (current.width === width && current.height === height ? current : { width, height }))
    }
    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    stageSizeRef.current = stageSize
    if (sceneState === 'ready') updateCallouts()
  }, [stageSize, sceneState, updateCallouts])

  useEffect(() => {
    const stage = stageRef.current
    const hero = stage?.closest('.home-hero')
    if (!hero || typeof window.matchMedia !== 'function') return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined

    let frame = 0
    let pending = null
    const applyPointer = () => {
      frame = 0
      if (!pending) return
      const view = viewRef.current
      view.targetYaw = BASE_YAW + pending.x * YAW_RANGE
      view.targetPitch = BASE_PITCH + pending.y * PITCH_RANGE
      view.invalidate?.()
    }
    const queuePointer = (x, y) => {
      pending = { x, y }
      if (!frame) frame = window.requestAnimationFrame(applyPointer)
    }
    const handleMove = (event) => {
      if (!stage) return
      const rect = stage.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const nx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1))
      const ny = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1))
      queuePointer(nx, ny)
    }
    const handleLeave = () => queuePointer(0, 0)

    hero.addEventListener('pointermove', handleMove, { passive: true })
    hero.addEventListener('pointerleave', handleLeave, { passive: true })
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      hero.removeEventListener('pointermove', handleMove)
      hero.removeEventListener('pointerleave', handleLeave)
    }
  }, [])

  const callouts = useMemo(
    () => projectCallouts(stageSize.width, stageSize.height, BASE_PITCH, BASE_YAW),
    [stageSize],
  )
  const modelScale = useMemo(() => modelScaleForWidth(stageSize.width), [stageSize.width])

  return (
    <div className="hero-pc">
      <div className="hero-pc__floor" aria-hidden="true" />
      <div className={`hero-pc__stage${sceneState === 'ready' ? ' is-ready' : ''}`} ref={stageRef} aria-hidden="true">
        {sceneState !== 'failed' && (
          <HeroSceneBoundary onError={handleError}>
            <Canvas
              className="hero-pc__canvas"
              dpr={[1, 1.75]}
              frameloop="demand"
              gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
              camera={{ fov: FOV, near: 0.1, far: 50, position: CAMERA_POSITION }}
              fallback={null}
              onCreated={({ gl }) => {
                gl.toneMapping = ACESFilmicToneMapping
                gl.toneMappingExposure = 1.12
              }}
            >
              <Suspense fallback={null}>
                <HeroModel onReady={handleReady} viewRef={viewRef} onFrame={updateCallouts} scale={modelScale} />
              </Suspense>
            </Canvas>
          </HeroSceneBoundary>
        )}
        {sceneState === 'ready' && callouts.length > 0 && (
          <div className="hero-callouts">
            <svg
              className="hero-callouts__lines"
              width={stageSize.width}
              height={stageSize.height}
              viewBox={`0 0 ${stageSize.width} ${stageSize.height}`}
              aria-hidden="true"
            >
              {callouts.map((callout) => (
                <path
                  key={callout.id}
                  ref={(node) => {
                    if (node) lineRefs.current.set(callout.id, node)
                    else lineRefs.current.delete(callout.id)
                  }}
                  d={callout.path}
                />
              ))}
            </svg>
            {callouts.map((callout) => (
              <div
                key={callout.id}
                className={`hero-callout hero-callout--${callout.side}`}
                style={{
                  top: `${callout.top * 100}%`,
                  left: callout.side === 'left' ? 0 : undefined,
                  right: callout.side === 'right' ? RIGHT_LABEL_INSET : undefined,
                  width: callout.labelWidth,
                }}
              >
                <span className="hero-callout__label">{callout.label}</span>
              </div>
            ))}
            {callouts.map((callout) => (
              <span
                key={`${callout.id}-dot`}
                ref={(node) => {
                  if (node) dotRefs.current.set(callout.id, node)
                  else dotRefs.current.delete(callout.id)
                }}
                className="hero-callout__dot"
                style={{ left: callout.x, top: callout.y }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
