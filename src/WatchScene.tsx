import { Component, Suspense, useEffect, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer, OrbitControls, RoundedBox } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'

export type PartId = 'overview' | 'glass' | 'dial' | 'gear' | 'balance' | 'caseback'

export interface ZoomCommand {
  id: number
  direction: 'in' | 'out'
}

interface WatchSceneProps {
  exploded: boolean
  autoRotate: boolean
  running: boolean
  speed: number
  selectedPart: PartId
  resetKey: number
  zoomCommand: ZoomCommand
  onSelectPart: (part: PartId) => void
  onReady: () => void
}

type Vec3 = [number, number, number]

const GOLD = '#c9a46b'
const ROSE = '#b9875d'
const DARK_GOLD = '#7f603a'
const RUBY = '#9d173d'

function ringGeometry(outer: number, inner: number, depth: number, bevel = 0.025) {
  const shape = new THREE.Shape()
  shape.absarc(0, 0, outer, 0, Math.PI * 2, false)
  const hole = new THREE.Path()
  hole.absarc(0, 0, inner, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 96,
  })
  geometry.computeVertexNormals()
  return geometry
}

function gearGeometry(radius: number, teeth: number, depth: number, pointed = false) {
  const shape = new THREE.Shape()
  const root = radius * 0.87
  const steps = pointed ? teeth * 3 : teeth * 4
  for (let i = 0; i < steps; i += 1) {
    const tooth = Math.floor(i / (pointed ? 3 : 4))
    const phase = i % (pointed ? 3 : 4)
    const angle = (i / steps) * Math.PI * 2
    const isTip = pointed ? phase === 1 : phase === 2 || phase === 3
    const r = isTip ? radius : root
    const x = Math.cos(angle) * r
    const y = Math.sin(angle) * r
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
    void tooth
  }
  shape.closePath()
  const hole = new THREE.Path()
  hole.absarc(0, 0, radius * 0.67, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.008,
    bevelThickness: 0.008,
    curveSegments: 32,
  })
  geometry.computeVertexNormals()
  return geometry
}

function handGeometry(length: number, width: number, tail: number) {
  const shape = new THREE.Shape()
  shape.moveTo(0, length)
  shape.lineTo(width * 0.42, length * 0.77)
  shape.lineTo(width, length * 0.22)
  shape.lineTo(width * 0.7, -tail)
  shape.lineTo(-width * 0.7, -tail)
  shape.lineTo(-width, length * 0.22)
  shape.lineTo(-width * 0.42, length * 0.77)
  shape.closePath()
  const opening = new THREE.Path()
  opening.moveTo(0, length * 0.72)
  opening.lineTo(width * 0.32, length * 0.24)
  opening.lineTo(-width * 0.32, length * 0.24)
  opening.closePath()
  shape.holes.push(opening)
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.025,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.008,
    bevelThickness: 0.008,
  })
}

function spiralGeometry(radius: number, turns: number, tube = 0.008) {
  const points: THREE.Vector3[] = []
  const count = Math.ceil(turns * 40)
  for (let i = 0; i <= count; i += 1) {
    const t = i / count
    const angle = t * Math.PI * 2 * turns
    const r = 0.025 + t * radius
    points.push(new THREE.Vector3(Math.cos(angle) * r, Math.sin(angle) * r, 0))
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), count, tube, 5, false)
}

function createDialTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  const center = 512
  ctx.clearRect(0, 0, 1024, 1024)
  const base = ctx.createRadialGradient(center - 160, center - 220, 40, center, center, 520)
  base.addColorStop(0, '#26383b')
  base.addColorStop(0.48, '#132225')
  base.addColorStop(1, '#071012')
  ctx.fillStyle = base
  ctx.beginPath()
  ctx.arc(center, center, 510, 0, Math.PI * 2)
  ctx.fill()

  ctx.save()
  ctx.beginPath()
  ctx.arc(center, center, 506, 0, Math.PI * 2)
  ctx.clip()
  for (let i = 0; i < 240; i += 1) {
    const angle = (i / 240) * Math.PI * 2
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(205,229,224,.075)' : 'rgba(0,0,0,.11)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(center, center)
    ctx.lineTo(center + Math.cos(angle) * 530, center + Math.sin(angle) * 530)
    ctx.stroke()
  }
  for (let r = 110; r < 505; r += 7) {
    ctx.strokeStyle = 'rgba(202,176,125,.035)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(center, center, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()

  for (let i = 0; i < 60; i += 1) {
    const angle = (i / 60) * Math.PI * 2 - Math.PI / 2
    const isHour = i % 5 === 0
    const outer = 478
    const inner = isHour ? 449 : 462
    ctx.strokeStyle = isHour ? '#d9bc84' : 'rgba(217,188,132,.58)'
    ctx.lineWidth = isHour ? 4 : 2
    ctx.beginPath()
    ctx.moveTo(center + Math.cos(angle) * inner, center + Math.sin(angle) * inner)
    ctx.lineTo(center + Math.cos(angle) * outer, center + Math.sin(angle) * outer)
    ctx.stroke()
  }

  const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#dfc58f'
  ctx.font = '500 43px Georgia, serif'
  numerals.forEach((numeral, index) => {
    const angle = (index / 12) * Math.PI * 2 - Math.PI / 2
    ctx.fillText(numeral, center + Math.cos(angle) * 404, center + Math.sin(angle) * 404 + 2)
  })

  ctx.fillStyle = '#e1c995'
  ctx.font = '500 30px Georgia, serif'
  ctx.letterSpacing = '8px'
  ctx.fillText('A U R E L', center, 341)
  ctx.fillStyle = 'rgba(225,201,149,.75)'
  ctx.font = '15px Arial, sans-serif'
  ctx.letterSpacing = '4px'
  ctx.fillText('GENÈVE', center, 379)
  ctx.font = '13px Arial, sans-serif'
  ctx.fillText('CALIBRE 01', center, 688)
  ctx.font = '11px Arial, sans-serif'
  ctx.fillStyle = 'rgba(225,201,149,.52)'
  ctx.fillText('MÉCANIQUE · 21’600 A/H', center, 716)

  ctx.save()
  ctx.globalCompositeOperation = 'destination-out'
  ctx.beginPath()
  ctx.ellipse(center, center + 30, 278, 247, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  ctx.strokeStyle = 'rgba(215,185,128,.52)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.ellipse(center, center + 30, 282, 251, 0, 0, Math.PI * 2)
  ctx.stroke()

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function createPlateTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 0, 1024, 1024)
  gradient.addColorStop(0, '#72797a')
  gradient.addColorStop(0.4, '#b3b8b5')
  gradient.addColorStop(0.7, '#777e7f')
  gradient.addColorStop(1, '#c2c5be')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 1024, 1024)
  for (let row = -1; row < 18; row += 1) {
    for (let col = -1; col < 18; col += 1) {
      const x = col * 64 + (row % 2) * 32
      const y = row * 60
      const perl = ctx.createRadialGradient(x - 8, y - 8, 2, x, y, 34)
      perl.addColorStop(0, 'rgba(255,255,255,.28)')
      perl.addColorStop(0.65, 'rgba(60,68,70,.06)')
      perl.addColorStop(1, 'rgba(20,25,26,.22)')
      ctx.fillStyle = perl
      ctx.beginPath()
      ctx.arc(x, y, 31, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,.1)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(x, y, 30, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function createLeatherTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 0, 256, 0)
  gradient.addColorStop(0, '#100d0b')
  gradient.addColorStop(0.25, '#2a211a')
  gradient.addColorStop(0.5, '#382a20')
  gradient.addColorStop(0.75, '#251c16')
  gradient.addColorStop(1, '#0e0c0a')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 256, 512)
  for (let i = 0; i < 16000; i += 1) {
    const x = (Math.sin(i * 91.73) * 0.5 + 0.5) * 256
    const y = (Math.sin(i * 37.19 + 4) * 0.5 + 0.5) * 512
    const alpha = 0.02 + (Math.sin(i * 12.7) * 0.5 + 0.5) * 0.06
    ctx.fillStyle = `rgba(220,185,145,${alpha})`
    ctx.fillRect(x, y, 1, 1)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

function createBackTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 1024, 1024)
  ctx.strokeStyle = '#c9a46b'
  ctx.lineWidth = 2
  for (const radius of [455, 473, 490]) {
    ctx.beginPath()
    ctx.arc(512, 512, radius, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.fillStyle = '#d8b980'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '25px Georgia, serif'
  const text = 'AUREL · CALIBRE 01 · GENÈVE · '
  for (let i = 0; i < text.length; i += 1) {
    const angle = (i / text.length) * Math.PI * 2 - Math.PI / 2
    ctx.save()
    ctx.translate(512 + Math.cos(angle) * 462, 512 + Math.sin(angle) * 462)
    ctx.rotate(angle + Math.PI / 2)
    ctx.fillText(text[i], 0, 0)
    ctx.restore()
  }
  ctx.font = '16px Arial, sans-serif'
  ctx.fillText('SWISS MADE', 512, 790)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function Screw({ position, scale = 1 }: { position: Vec3; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.058, 0.058, 0.026, 20]} />
        <meshStandardMaterial color="#586064" metalness={0.95} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0, 0.018]}>
        <boxGeometry args={[0.075, 0.013, 0.008]} />
        <meshStandardMaterial color="#202629" metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  )
}

function Jewel({ position, radius = 0.052 }: { position: Vec3; radius?: number }) {
  return (
    <group position={position}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[radius, radius, 0.028, 24]} />
        <meshPhysicalMaterial color={RUBY} emissive="#4d0014" emissiveIntensity={0.45} metalness={0.15} roughness={0.15} clearcoat={1} />
      </mesh>
      <mesh position={[0, 0, 0.022]}>
        <sphereGeometry args={[radius * 0.37, 16, 12]} />
        <meshStandardMaterial color="#f1a3b8" metalness={0.4} roughness={0.12} />
      </mesh>
    </group>
  )
}

function Layer({
  base,
  offset,
  exploded,
  part,
  children,
}: {
  base: Vec3
  offset: Vec3
  exploded: boolean
  part?: PartId
  children: ReactNode
}) {
  const ref = useRef<THREE.Group>(null)
  const progress = useRef(0)
  useFrame((_, delta) => {
    progress.current = THREE.MathUtils.damp(progress.current, exploded ? 1 : 0, 4.4, delta)
    const p = progress.current
    ref.current?.position.set(base[0] + offset[0] * p, base[1] + offset[1] * p, base[2] + offset[2] * p)
  })
  return (
    <group ref={ref} position={base} userData={part ? { part } : undefined}>
      {children}
    </group>
  )
}

function Gear({
  radius,
  teeth,
  position,
  rate,
  phase = 0,
  exploded,
  running,
  speed,
  pointed = false,
  color = GOLD,
}: {
  radius: number
  teeth: number
  position: Vec3
  rate: number
  phase?: number
  exploded: boolean
  running: boolean
  speed: number
  pointed?: boolean
  color?: string
}) {
  const rotation = useRef<THREE.Group>(null)
  const elapsed = useRef(0)
  const geometry = useMemo(() => gearGeometry(radius, teeth, 0.055, pointed), [radius, teeth, pointed])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame((_, delta) => {
    if (running) elapsed.current += delta * speed
    if (rotation.current) rotation.current.rotation.z = elapsed.current * rate + phase
  })
  return (
    <Layer base={position} offset={[position[0] * 0.32, position[1] * 0.32, 0.62]} exploded={exploded} part="gear">
      <group ref={rotation}>
        <mesh geometry={geometry} castShadow receiveShadow>
          <meshStandardMaterial color={color} metalness={0.92} roughness={0.24} />
        </mesh>
        {Array.from({ length: 5 }, (_, index) => {
          const angle = (index / 5) * Math.PI * 2
          return (
            <mesh key={index} position={[Math.cos(angle) * radius * 0.34, Math.sin(angle) * radius * 0.34, 0.028]} rotation={[0, 0, angle]} castShadow>
              <boxGeometry args={[radius * 0.6, radius * 0.075, 0.045]} />
              <meshStandardMaterial color={color} metalness={0.9} roughness={0.27} />
            </mesh>
          )
        })}
        <mesh position={[0, 0, 0.035]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[radius * 0.16, radius * 0.16, 0.08, 32]} />
          <meshStandardMaterial color={DARK_GOLD} metalness={0.94} roughness={0.2} />
        </mesh>
        <Jewel position={[0, 0, 0.088]} radius={Math.min(0.052, radius * 0.12)} />
        <Screw position={[0, 0, 0.116]} scale={Math.min(0.8, radius * 1.8)} />
      </group>
    </Layer>
  )
}

function Barrel({ exploded, running, speed }: { exploded: boolean; running: boolean; speed: number }) {
  const ref = useRef<THREE.Group>(null)
  const elapsed = useRef(0)
  const spring = useMemo(() => spiralGeometry(0.43, 7, 0.009), [])
  const gear = useMemo(() => gearGeometry(0.64, 64, 0.07), [])
  useEffect(() => () => {
    spring.dispose()
    gear.dispose()
  }, [spring, gear])
  useFrame((_, delta) => {
    if (running) elapsed.current += delta * speed
    if (ref.current) ref.current.rotation.z = elapsed.current * 0.075
  })
  return (
    <Layer base={[-0.69, 0.5, 0.015]} offset={[-0.25, 0.2, 0.64]} exploded={exploded} part="gear">
      <group ref={ref}>
        <mesh geometry={gear} castShadow>
          <meshStandardMaterial color={DARK_GOLD} metalness={0.93} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0, 0.075]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.52, 0.52, 0.055, 64]} />
          <meshStandardMaterial color="#a47d49" metalness={0.9} roughness={0.3} />
        </mesh>
        <mesh geometry={spring} position={[0, 0, 0.112]}>
          <meshStandardMaterial color="#d9d5ca" metalness={0.9} roughness={0.24} />
        </mesh>
        <mesh position={[0, 0, 0.105]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.07, 0.07, 0.12, 24]} />
          <meshStandardMaterial color="#4c5354" metalness={0.9} roughness={0.2} />
        </mesh>
        <Screw position={[0, 0, 0.178]} />
      </group>
    </Layer>
  )
}

function BalanceWheel({ exploded, running, speed }: { exploded: boolean; running: boolean; speed: number }) {
  const ref = useRef<THREE.Group>(null)
  const springRef = useRef<THREE.Mesh>(null)
  const elapsed = useRef(0)
  const spring = useMemo(() => spiralGeometry(0.29, 5.5, 0.006), [])
  useEffect(() => () => spring.dispose(), [spring])
  useFrame((_, delta) => {
    if (running) elapsed.current += delta * speed
    const t = elapsed.current
    if (ref.current) ref.current.rotation.z = Math.sin(t * 9.4) * 0.34
    if (springRef.current) {
      const pulse = 1 + Math.sin(t * 9.4) * 0.055
      springRef.current.scale.set(pulse, pulse, 1)
    }
  })
  return (
    <Layer base={[-0.7, -0.83, 0.14]} offset={[-0.23, -0.28, 0.76]} exploded={exploded} part="balance">
      <group ref={ref}>
        <mesh castShadow>
          <torusGeometry args={[0.39, 0.035, 10, 64]} />
          <meshStandardMaterial color={GOLD} metalness={0.94} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0, 0.012]}>
          <torusGeometry args={[0.32, 0.013, 8, 64]} />
          <meshStandardMaterial color="#d6c8ab" metalness={0.9} roughness={0.25} />
        </mesh>
        {Array.from({ length: 3 }, (_, index) => {
          const angle = (index / 3) * Math.PI * 2
          return (
            <mesh key={index} position={[Math.cos(angle) * 0.18, Math.sin(angle) * 0.18, 0]} rotation={[0, 0, angle]}>
              <boxGeometry args={[0.34, 0.035, 0.028]} />
              <meshStandardMaterial color={GOLD} metalness={0.9} roughness={0.24} />
            </mesh>
          )
        })}
        {Array.from({ length: 12 }, (_, index) => {
          const angle = (index / 12) * Math.PI * 2
          return (
            <mesh key={index} position={[Math.cos(angle) * 0.405, Math.sin(angle) * 0.405, 0]}>
              <sphereGeometry args={[0.024, 10, 8]} />
              <meshStandardMaterial color="#e3c78f" metalness={0.95} roughness={0.18} />
            </mesh>
          )
        })}
      </group>
      <mesh ref={springRef} geometry={spring} position={[0, 0, 0.065]}>
        <meshStandardMaterial color="#758a91" metalness={0.9} roughness={0.25} />
      </mesh>
      <Jewel position={[0, 0, 0.096]} />
    </Layer>
  )
}

function Bridge({ points, position, exploded }: { points: [number, number][]; position: Vec3; exploded: boolean }) {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape()
    points.forEach(([x, y], index) => {
      if (index === 0) shape.moveTo(x, y)
      else shape.lineTo(x, y)
    })
    shape.closePath()
    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.065,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.025,
      bevelThickness: 0.02,
    })
  }, [points])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <Layer base={position} offset={[0, 0, 1.02]} exploded={exploded} part="gear">
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial color="#8e999a" metalness={0.9} roughness={0.29} />
      </mesh>
      <mesh geometry={geometry} position={[0, 0, 0.069]} scale={[0.985, 0.985, 0.18]}>
        <meshStandardMaterial color="#c2b38f" metalness={0.88} roughness={0.26} />
      </mesh>
    </Layer>
  )
}

function Movement({ exploded, running, speed }: { exploded: boolean; running: boolean; speed: number }) {
  const plateTexture = useMemo(createPlateTexture, [])
  const plateGeometry = useMemo(() => ringGeometry(1.73, 0.15, 0.11, 0.018), [])
  useEffect(() => () => {
    plateTexture.dispose()
    plateGeometry.dispose()
  }, [plateTexture, plateGeometry])
  const upperBridge = useMemo<[number, number][]>(() => [[-1.48, 0.94], [-0.99, 1.37], [0.22, 1.28], [0.82, 0.93], [0.61, 0.64], [-0.09, 0.79], [-0.5, 0.59], [-1.12, 0.55]], [])
  const lowerBridge = useMemo<[number, number][]>(() => [[-1.4, -0.43], [-1.07, -0.9], [-0.36, -1.39], [0.37, -1.29], [0.98, -0.74], [1.35, -0.21], [1.09, -0.06], [0.71, -0.38], [0.22, -0.64], [-0.49, -0.52], [-1.04, -0.16]], [])
  return (
    <>
      <Layer base={[0, 0, -0.19]} offset={[0, 0, 0.25]} exploded={exploded}>
        <mesh geometry={plateGeometry} receiveShadow castShadow>
          <meshStandardMaterial map={plateTexture} color="#a5aaa7" metalness={0.84} roughness={0.38} />
        </mesh>
        <mesh position={[0, 0, -0.055]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.23, 0.23, 0.05, 48]} />
          <meshStandardMaterial color="#686f70" metalness={0.9} roughness={0.3} />
        </mesh>
        <Screw position={[-1.34, 0.89, 0.11]} />
        <Screw position={[1.29, 0.67, 0.11]} />
        <Screw position={[-1.2, -0.96, 0.11]} />
        <Screw position={[1.14, -0.89, 0.11]} />
        <Screw position={[0.13, 1.4, 0.11]} />
      </Layer>
      <Barrel exploded={exploded} running={running} speed={speed} />
      <Gear radius={0.56} teeth={52} position={[0.18, 0.35, 0.03]} rate={-0.22} phase={0.13} exploded={exploded} running={running} speed={speed} />
      <Gear radius={0.39} teeth={38} position={[-0.29, -0.27, 0.065]} rate={0.4} phase={0.45} exploded={exploded} running={running} speed={speed} color="#d0ae72" />
      <Gear radius={0.31} teeth={32} position={[0.42, -0.48, 0.08]} rate={-0.66} phase={0.2} exploded={exploded} running={running} speed={speed} color="#b9c1bc" />
      <Gear radius={0.245} teeth={20} position={[0.91, -0.11, 0.12]} rate={1.28} phase={0.6} exploded={exploded} running={running} speed={speed} pointed color="#d6b274" />
      <Gear radius={0.2} teeth={18} position={[0.73, 0.82, 0.075]} rate={-0.82} phase={0.1} exploded={exploded} running={running} speed={speed} color="#c8cec8" />
      <BalanceWheel exploded={exploded} running={running} speed={speed} />
      <Bridge points={upperBridge} position={[0, 0, 0.22]} exploded={exploded} />
      <Bridge points={lowerBridge} position={[0, 0, 0.245]} exploded={exploded} />
      <Screw position={[-1.17, 0.89, 0.325]} />
      <Screw position={[0.5, 0.99, 0.325]} />
      <Screw position={[-0.83, -0.88, 0.35]} />
      <Screw position={[0.94, -0.56, 0.35]} />
    </>
  )
}

function Dial({ exploded }: { exploded: boolean }) {
  const texture = useMemo(createDialTexture, [])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <Layer base={[0, 0, 0.38]} offset={[0, 0, 1.63]} exploded={exploded} part="dial">
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.82, 1.82, 0.04, 128]} />
        <meshStandardMaterial map={texture} transparent alphaTest={0.04} metalness={0.38} roughness={0.36} />
      </mesh>
      {Array.from({ length: 12 }, (_, index) => {
        const angle = (index / 12) * Math.PI * 2
        const radius = 1.58
        return (
          <group key={index} position={[Math.sin(angle) * radius, Math.cos(angle) * radius, 0.044]} rotation={[0, 0, -angle]}>
            <mesh castShadow>
              <boxGeometry args={[index === 0 ? 0.09 : 0.045, index === 0 ? 0.22 : 0.15, 0.035]} />
              <meshStandardMaterial color="#e2c48c" metalness={0.92} roughness={0.2} />
            </mesh>
            <mesh position={[0, 0, 0.022]}>
              <boxGeometry args={[0.012, index === 0 ? 0.17 : 0.11, 0.008]} />
              <meshStandardMaterial color="#fff0c8" metalness={0.75} roughness={0.18} />
            </mesh>
          </group>
        )
      })}
      <mesh position={[0, -0.62, 0.05]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.26, 0.012, 8, 48]} />
        <meshStandardMaterial color="#c8a56b" metalness={0.85} roughness={0.28} />
      </mesh>
    </Layer>
  )
}

function Hands({ exploded, running, speed }: { exploded: boolean; running: boolean; speed: number }) {
  const hour = useRef<THREE.Group>(null)
  const minute = useRef<THREE.Group>(null)
  const second = useRef<THREE.Group>(null)
  const elapsed = useRef(0)
  const hourGeometry = useMemo(() => handGeometry(1.0, 0.095, 0.18), [])
  const minuteGeometry = useMemo(() => handGeometry(1.39, 0.072, 0.2), [])
  useEffect(() => () => {
    hourGeometry.dispose()
    minuteGeometry.dispose()
  }, [hourGeometry, minuteGeometry])
  useFrame((_, delta) => {
    if (running) elapsed.current += delta * speed
    const seconds = 32 + elapsed.current
    const minutes = 8 + seconds / 60
    const hours = 10 + minutes / 60
    if (hour.current) hour.current.rotation.z = -(hours / 12) * Math.PI * 2
    if (minute.current) minute.current.rotation.z = -(minutes / 60) * Math.PI * 2
    if (second.current) second.current.rotation.z = -(seconds / 60) * Math.PI * 2
  })
  return (
    <Layer base={[0, 0, 0.54]} offset={[0, 0, 2.12]} exploded={exploded} part="dial">
      <group ref={hour} position={[0, 0, 0]}>
        <mesh geometry={hourGeometry} castShadow>
          <meshStandardMaterial color="#d9bd83" metalness={0.94} roughness={0.18} />
        </mesh>
      </group>
      <group ref={minute} position={[0, 0, 0.065]}>
        <mesh geometry={minuteGeometry} castShadow>
          <meshStandardMaterial color="#ead29e" metalness={0.95} roughness={0.17} />
        </mesh>
      </group>
      <group ref={second} position={[0, 0, 0.125]}>
        <mesh position={[0, 0.58, 0]} castShadow>
          <boxGeometry args={[0.018, 1.88, 0.018]} />
          <meshStandardMaterial color="#c78558" metalness={0.88} roughness={0.22} />
        </mesh>
        <mesh position={[0, -0.34, 0]}>
          <torusGeometry args={[0.07, 0.014, 8, 24]} />
          <meshStandardMaterial color="#c78558" metalness={0.88} roughness={0.22} />
        </mesh>
      </group>
      <mesh position={[0, 0, 0.17]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.095, 0.095, 0.07, 32]} />
        <meshStandardMaterial color={GOLD} metalness={0.96} roughness={0.15} />
      </mesh>
      <Jewel position={[0, 0, 0.218]} radius={0.038} />
    </Layer>
  )
}

function GlassAndBezel({ exploded }: { exploded: boolean }) {
  const bezel = useMemo(() => ringGeometry(1.97, 1.81, 0.13, 0.04), [])
  useEffect(() => () => bezel.dispose(), [bezel])
  return (
    <>
      <Layer base={[0, 0, 0.39]} offset={[0, 0, 2.72]} exploded={exploded} part="glass">
        <mesh geometry={bezel} castShadow receiveShadow>
          <meshStandardMaterial color={ROSE} metalness={0.96} roughness={0.17} />
        </mesh>
        <mesh position={[0, 0, 0.142]}>
          <torusGeometry args={[1.89, 0.026, 12, 128]} />
          <meshStandardMaterial color="#e4c394" metalness={0.95} roughness={0.16} />
        </mesh>
      </Layer>
      <Layer base={[0, 0, 0.59]} offset={[0, 0, 3.22]} exploded={exploded} part="glass">
        <mesh rotation={[Math.PI / 2, 0, 0]} receiveShadow>
          <cylinderGeometry args={[1.81, 1.81, 0.055, 128]} />
          <meshPhysicalMaterial color="#e8f5f3" metalness={0} roughness={0.055} transmission={0.92} thickness={0.12} ior={1.5} transparent opacity={0.42} envMapIntensity={1.4} />
        </mesh>
        <mesh position={[0, 0, 0.041]} rotation={[0, 0, 0.52]}>
          <torusGeometry args={[1.69, 0.009, 6, 72, Math.PI * 0.72]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.25} />
        </mesh>
      </Layer>
    </>
  )
}

function CaseAndStrap() {
  const leather = useMemo(createLeatherTexture, [])
  const middle = useMemo(() => ringGeometry(2.15, 1.8, 0.56, 0.075), [])
  const backRing = useMemo(() => ringGeometry(2.08, 1.62, 0.11, 0.035), [])
  useEffect(() => () => {
    leather.dispose()
    middle.dispose()
    backRing.dispose()
  }, [leather, middle, backRing])
  return (
    <>
      <group userData={{ part: 'overview' }}>
        <mesh geometry={middle} position={[0, 0, -0.36]} castShadow receiveShadow>
          <meshStandardMaterial color={ROSE} metalness={0.96} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0, -0.05]}>
          <torusGeometry args={[2.12, 0.055, 12, 128]} />
          <meshStandardMaterial color="#d6ad7f" metalness={0.96} roughness={0.18} />
        </mesh>
        {[-1, 1].flatMap((side) =>
          [-1, 1].map((vertical) => (
            <RoundedBox key={`${side}-${vertical}`} args={[0.42, 0.83, 0.5]} radius={0.09} smoothness={3} position={[side * 1.29, vertical * 2.05, -0.08]} rotation={[0, 0, side * vertical * -0.14]} castShadow>
              <meshStandardMaterial color={ROSE} metalness={0.95} roughness={0.21} />
            </RoundedBox>
          )),
        )}
        <group position={[2.29, 0, -0.08]} rotation={[0, 0, Math.PI / 2]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.235, 0.235, 0.37, 40]} />
            <meshStandardMaterial color={ROSE} metalness={0.95} roughness={0.22} />
          </mesh>
          {Array.from({ length: 12 }, (_, index) => {
            const angle = (index / 12) * Math.PI * 2
            return (
              <mesh key={index} position={[Math.cos(angle) * 0.235, 0, Math.sin(angle) * 0.235]}>
                <boxGeometry args={[0.035, 0.31, 0.025]} />
                <meshStandardMaterial color="#d0a377" metalness={0.9} roughness={0.25} />
              </mesh>
            )
          })}
          <mesh position={[0, 0.2, 0]}>
            <cylinderGeometry args={[0.18, 0.18, 0.025, 32]} />
            <meshStandardMaterial color="#c49a70" metalness={0.95} roughness={0.2} />
          </mesh>
        </group>
      </group>
      {[-1, 1].map((side) => (
        <group key={side} userData={{ part: 'overview' }}>
          {Array.from({ length: 8 }, (_, index) => {
            const distance = 2.38 + index * 0.315
            const z = -0.12 - index * index * 0.033
            const rotationX = -side * index * 0.071
            const width = index === 7 ? 1.42 : 1.57
            return (
              <group key={index} position={[0, side * distance, z]} rotation={[rotationX, 0, 0]}>
                <RoundedBox args={[width, 0.34, 0.145]} radius={0.055} smoothness={3} castShadow receiveShadow>
                  <meshStandardMaterial map={leather} color="#5b4332" roughness={0.72} metalness={0.03} />
                </RoundedBox>
                {[-0.655, 0.655].map((x) => (
                  <mesh key={x} position={[x, 0, 0.08]}>
                    <boxGeometry args={[0.018, 0.255, 0.012]} />
                    <meshStandardMaterial color="#a38461" roughness={0.8} />
                  </mesh>
                ))}
                {side === -1 && index > 1 && index < 7 && (
                  <mesh position={[0, 0, 0.082]} rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.045, 0.045, 0.008, 16]} />
                    <meshStandardMaterial color="#0a0807" roughness={0.9} />
                  </mesh>
                )}
              </group>
            )
          })}
          {side === 1 && (
            <group position={[0, 4.91, -1.37]} rotation={[-0.49, 0, 0]}>
              {[[-0.82, 0, 0], [0.82, 0, 0]].map(([x], index) => (
                <RoundedBox key={index} args={[0.1, 0.66, 0.12]} radius={0.025} smoothness={2} position={[x, 0, 0]} castShadow>
                  <meshStandardMaterial color={ROSE} metalness={0.95} roughness={0.2} />
                </RoundedBox>
              ))}
              {[-0.31, 0.31].map((y) => (
                <RoundedBox key={y} args={[1.72, 0.1, 0.12]} radius={0.025} smoothness={2} position={[0, y, 0]} castShadow>
                  <meshStandardMaterial color={ROSE} metalness={0.95} roughness={0.2} />
                </RoundedBox>
              ))}
              <mesh position={[0, -0.03, 0.08]}>
                <boxGeometry args={[0.045, 0.63, 0.045]} />
                <meshStandardMaterial color="#d2ad7e" metalness={0.96} roughness={0.17} />
              </mesh>
            </group>
          )}
        </group>
      ))}
      <mesh geometry={backRing} position={[0, 0, -0.48]} castShadow>
        <meshStandardMaterial color={ROSE} metalness={0.96} roughness={0.2} />
      </mesh>
    </>
  )
}

function Rotor({ exploded, running, speed }: { exploded: boolean; running: boolean; speed: number }) {
  const ref = useRef<THREE.Group>(null)
  const elapsed = useRef(0)
  const geometry = useMemo(() => {
    const shape = new THREE.Shape()
    const start = -Math.PI * 0.12
    const end = Math.PI * 1.13
    shape.absarc(0, 0, 1.5, start, end, false)
    shape.lineTo(Math.cos(end) * 0.57, Math.sin(end) * 0.57)
    shape.absarc(0, 0, 0.57, end, start, true)
    shape.closePath()
    return new THREE.ExtrudeGeometry(shape, {
      depth: 0.075,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.025,
      bevelThickness: 0.02,
      curveSegments: 64,
    })
  }, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useFrame((_, delta) => {
    if (running) elapsed.current += delta * speed
    if (ref.current) ref.current.rotation.z = elapsed.current * 0.12
  })
  return (
    <Layer base={[0, 0, -0.35]} offset={[0, 0, -0.72]} exploded={exploded} part="caseback">
      <group ref={ref}>
        <mesh geometry={geometry} castShadow>
          <meshStandardMaterial color="#b99662" metalness={0.93} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0, 0.085]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.22, 0.22, 0.08, 40]} />
          <meshStandardMaterial color="#727a7b" metalness={0.92} roughness={0.22} />
        </mesh>
        <Jewel position={[0, 0, 0.142]} radius={0.06} />
      </group>
    </Layer>
  )
}

function Caseback({ exploded }: { exploded: boolean }) {
  const texture = useMemo(createBackTexture, [])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <Layer base={[0, 0, -0.57]} offset={[0, 0, -1.32]} exploded={exploded} part="caseback">
      <mesh rotation={[Math.PI / 2, 0, 0]} receiveShadow>
        <cylinderGeometry args={[1.62, 1.62, 0.06, 96]} />
        <meshPhysicalMaterial color="#b7d4d3" metalness={0.05} roughness={0.08} transmission={0.78} thickness={0.18} transparent opacity={0.55} />
      </mesh>
      <mesh position={[0, 0, -0.045]} rotation={[0, Math.PI, 0]}>
        <circleGeometry args={[1.98, 128]} />
        <meshStandardMaterial map={texture} transparent alphaTest={0.03} metalness={0.75} roughness={0.3} side={THREE.DoubleSide} />
      </mesh>
    </Layer>
  )
}

function WatchModel(props: WatchSceneProps) {
  const handleClick = (event: { object: THREE.Object3D; stopPropagation: () => void }) => {
    event.stopPropagation()
    let object: THREE.Object3D | null = event.object
    while (object) {
      const part = object.userData.part as PartId | undefined
      if (part) {
        props.onSelectPart(part)
        return
      }
      object = object.parent
    }
  }
  return (
    <group rotation={[-0.1, -0.12, -0.16]} position={[0, 0.05, 0]}>
      <group
        onClick={handleClick}
        onPointerOver={(event) => {
          event.stopPropagation()
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'default'
        }}
      >
        <CaseAndStrap />
        <Movement exploded={props.exploded} running={props.running} speed={props.speed} />
        <Rotor exploded={props.exploded} running={props.running} speed={props.speed} />
        <Caseback exploded={props.exploded} />
        <Dial exploded={props.exploded} />
        <Hands exploded={props.exploded} running={props.running} speed={props.speed} />
        <GlassAndBezel exploded={props.exploded} />
      </group>
    </group>
  )
}

const CAMERA_VIEWS: Record<PartId, { position: Vec3; target: Vec3 }> = {
  overview: { position: [5.6, 3.6, 12.9], target: [0, 0.15, 0] },
  glass: { position: [4.7, 2.7, 11.6], target: [0, 0.1, 2.8] },
  dial: { position: [4.1, 2.1, 10.2], target: [0, 0.1, 1.7] },
  gear: { position: [3.8, 1.7, 8.3], target: [0.1, -0.05, 0.7] },
  balance: { position: [-2.8, -0.9, 7.2], target: [-0.65, -0.75, 0.8] },
  caseback: { position: [-4.8, 2.2, -8.6], target: [0, 0.1, -1.15] },
}

function CameraRig({
  autoRotate,
  exploded,
  selectedPart,
  resetKey,
  zoomCommand,
}: Pick<WatchSceneProps, 'autoRotate' | 'exploded' | 'selectedPart' | 'resetKey' | 'zoomCommand'>) {
  const controls = useRef<OrbitControlsImpl>(null)
  const { camera, size } = useThree()
  const destination = useRef(new THREE.Vector3(...CAMERA_VIEWS.overview.position))
  const target = useRef(new THREE.Vector3(...CAMERA_VIEWS.overview.target))
  const moving = useRef(true)

  const setView = (part: PartId) => {
    const view = CAMERA_VIEWS[part]
    const mobileScale = size.width < 560 ? 1.13 : 1
    destination.current.set(...view.position).multiplyScalar(mobileScale)
    target.current.set(...view.target)
    moving.current = true
  }

  useEffect(() => {
    const view = CAMERA_VIEWS[selectedPart === 'overview' ? 'overview' : selectedPart]
    const mobileScale = size.width < 560 ? 1.13 : 1
    destination.current.set(...view.position).multiplyScalar(mobileScale)
    target.current.set(...view.target)
    moving.current = true
  }, [selectedPart, resetKey, size.width])

  useEffect(() => {
    if (selectedPart !== 'overview') return
    if (exploded) {
      const mobileScale = size.width < 560 ? 1.13 : 1
      destination.current.set(8.4, 4.5, 12.2).multiplyScalar(mobileScale)
      target.current.set(0, 0.05, 0.95)
      moving.current = true
    } else {
      setView('overview')
    }
  }, [exploded, selectedPart])

  useEffect(() => {
    if (!zoomCommand.id) return
    const offset = camera.position.clone().sub(controls.current?.target ?? target.current)
    const length = THREE.MathUtils.clamp(offset.length() * (zoomCommand.direction === 'in' ? 0.82 : 1.2), 5.5, 22)
    offset.setLength(length)
    destination.current.copy((controls.current?.target ?? target.current).clone().add(offset))
    moving.current = true
  }, [zoomCommand, camera])

  useFrame((_, delta) => {
    if (!moving.current || !controls.current) return
    camera.position.lerp(destination.current, 1 - Math.exp(-delta * 4.5))
    controls.current.target.lerp(target.current, 1 - Math.exp(-delta * 4.5))
    controls.current.update()
    if (camera.position.distanceTo(destination.current) < 0.015 && controls.current.target.distanceTo(target.current) < 0.015) {
      moving.current = false
    }
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.065}
      enablePan={false}
      minDistance={5.5}
      maxDistance={22}
      minPolarAngle={0.2}
      maxPolarAngle={Math.PI * 0.82}
      autoRotate={autoRotate}
      autoRotateSpeed={0.55}
      rotateSpeed={0.62}
      zoomSpeed={0.72}
      onStart={() => {
        moving.current = false
      }}
    />
  )
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (this.state.failed) {
      return <div className="scene-error">3D 场景暂时无法加载，请刷新页面重试。</div>
    }
    return this.props.children
  }
}

export default function WatchScene(props: WatchSceneProps) {
  return (
    <SceneBoundary>
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ position: CAMERA_VIEWS.overview.position, fov: 33, near: 0.1, far: 80 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping
          gl.toneMappingExposure = 1.14
          gl.outputColorSpace = THREE.SRGBColorSpace
          requestAnimationFrame(props.onReady)
        }}
      >
        <Suspense fallback={null}>
          <ambientLight intensity={0.55} />
          <directionalLight position={[4, 7, 9]} intensity={3.2} color="#fff0d5" castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048} shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={7} shadow-camera-bottom={-7} />
          <directionalLight position={[-6, 1, 4]} intensity={1.8} color="#9fbac8" />
          <pointLight position={[1, -3, 5]} intensity={18} distance={16} color="#c68a4f" />
          <Environment resolution={128}>
            <Lightformer form="rect" intensity={4} color="#fff2da" position={[0, 5, 5]} scale={[8, 3, 1]} rotation={[0, 0, 0]} />
            <Lightformer form="rect" intensity={2.5} color="#b7d2df" position={[-5, 0, 2]} scale={[3, 8, 1]} rotation={[0, Math.PI / 2, 0]} />
            <Lightformer form="rect" intensity={3} color="#d3a56d" position={[5, -1, 1]} scale={[2, 6, 1]} rotation={[0, -Math.PI / 2, 0]} />
          </Environment>
          <WatchModel {...props} />
          <ContactShadows position={[0, -5.12, -0.7]} opacity={0.42} scale={17} blur={3.2} far={12} color="#000000" />
        </Suspense>
        <CameraRig autoRotate={props.autoRotate} exploded={props.exploded} selectedPart={props.selectedPart} resetKey={props.resetKey} zoomCommand={props.zoomCommand} />
      </Canvas>
    </SceneBoundary>
  )
}
