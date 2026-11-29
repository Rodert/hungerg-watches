import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity,
  ArrowDown,
  ArrowUpRight,
  Box,
  ChevronRight,
  CircleDot,
  Cog,
  Disc3,
  Focus,
  Gauge,
  Gem,
  Github,
  Layers3,
  Maximize2,
  Minus,
  MousePointer2,
  Pause,
  Play,
  Rotate3D,
  RotateCcw,
  Settings2,
  Watch,
  X,
  ZoomIn,
} from 'lucide-react'
import WatchScene from './WatchScene'
import type { PartId, ZoomCommand } from './WatchScene'

const SOURCE_URL = 'https://github.com/Rodert/hungerg-watches'
const INTRO_SEEN_KEY = 'aurel-calibre-01-intro-seen'

const PARTS: { id: Exclude<PartId, 'overview'>; index: string; name: string; english: string; description: string }[] = [
  { id: 'glass', index: '01', name: '蓝宝石表镜', english: 'SAPPHIRE CRYSTAL', description: '双面防眩处理，让每一道机芯光影清晰呈现。' },
  { id: 'dial', index: '02', name: '镂空表盘', english: 'OPENWORKED DIAL', description: '放射纹表盘与开放式中心，将机械层次尽收眼底。' },
  { id: 'gear', index: '03', name: '传动轮系', english: 'GEAR TRAIN', description: '精密齿牙相互咬合，将发条能量转化为时间的节奏。' },
  { id: 'balance', index: '04', name: '摆轮游丝', english: 'BALANCE & HAIRSPRING', description: '每小时 21,600 次往复振荡，稳定机械时计的脉搏。' },
  { id: 'caseback', index: '05', name: '自动摆陀', english: 'AUTOMATIC ROTOR', description: '透过蓝宝石底盖，观察摆陀与内部结构的律动。' },
]

function AurelMark() {
  return (
    <svg viewBox="0 0 42 42" fill="none" aria-hidden="true">
      <circle cx="21" cy="21" r="18.5" stroke="currentColor" strokeWidth="1" />
      <circle cx="21" cy="21" r="13.5" stroke="currentColor" strokeWidth="0.6" opacity="0.45" />
      <path d="M13 29 21 12l8 17M16.3 23h9.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M21 5.5v3M21 33.5v3M5.5 21h3M33.5 21h3" stroke="currentColor" strokeWidth="1" />
    </svg>
  )
}

function PartIcon({ id, size = 16 }: { id: PartId; size?: number }) {
  if (id === 'glass') return <Gem size={size} />
  if (id === 'dial') return <CircleDot size={size} />
  if (id === 'gear') return <Cog size={size} />
  if (id === 'balance') return <Activity size={size} />
  if (id === 'caseback') return <Disc3 size={size} />
  return <Watch size={size} />
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button className={`switch ${checked ? 'is-on' : ''}`} type="button" role="switch" aria-checked={checked} aria-label={label} onClick={onChange}>
      <span />
    </button>
  )
}

function IntroGate({ onEnter }: { onEnter: () => void }) {
  const startRef = useRef<HTMLButtonElement>(null)
  const gateRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    startRef.current?.focus()
  }, [])

  const trapFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') onEnter()
    if (event.key !== 'Tab') return
    const focusable = gateRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')
    if (!focusable?.length) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <div className="intro-gate" ref={gateRef} role="dialog" aria-modal="true" aria-labelledby="intro-title" aria-describedby="intro-description" onKeyDown={trapFocus}>
      <div className="intro-orbits" aria-hidden="true"><i /><i /><i /></div>
      <div className="intro-content">
        <div className="intro-brand"><span className="brand-mark"><AurelMark /></span><span>AUREL <small>GENÈVE</small></span></div>
        <div className="intro-kicker"><span /> CALIBRE 01 · INTERACTIVE EXPERIENCE</div>
        <h1 id="intro-title">让时间，<em>始于机械。</em></h1>
        <p id="intro-description">进入一枚机械时计的内在宇宙，<br />亲手拆解、组装，感受每一枚齿轮的呼吸。</p>
        <div className="intro-actions">
          <a className="intro-source" href={SOURCE_URL} target="_blank" rel="noreferrer"><Github size={17} />查看源码<ArrowUpRight size={15} /></a>
          <button className="intro-start" ref={startRef} type="button" onClick={onEnter}><Play size={16} fill="currentColor" />开始体验<ArrowUpRight size={16} /></button>
        </div>
      </div>
      <div className="intro-footer"><span>REAL-TIME 3D</span><i /><span>MECHANICAL POETRY</span><i /><span>21,600 VPH</span></div>
    </div>
  )
}

export default function App() {
  const [exploded, setExploded] = useState(false)
  const [autoRotate, setAutoRotate] = useState(false)
  const [running, setRunning] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [selectedPart, setSelectedPart] = useState<PartId>('overview')
  const [resetKey, setResetKey] = useState(0)
  const [zoomCommand, setZoomCommand] = useState<ZoomCommand>({ id: 0, direction: 'in' })
  const [ready, setReady] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [genevaTime, setGenevaTime] = useState('')
  const [showIntro, setShowIntro] = useState(() => {
    try {
      return window.localStorage.getItem(INTRO_SEEN_KEY) !== '1'
    } catch {
      return true
    }
  })
  const stageRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    document.body.style.overflow = showIntro ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [showIntro])

  useEffect(() => {
    const updateTime = () => {
      setGenevaTime(new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Zurich',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date()))
    }
    updateTime()
    const interval = window.setInterval(updateTime, 1000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    const onFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFullscreen)
    return () => document.removeEventListener('fullscreenchange', onFullscreen)
  }, [])

  const enterExperience = useCallback(() => {
    try {
      window.localStorage.setItem(INTRO_SEEN_KEY, '1')
    } catch {}
    setShowIntro(false)
  }, [])

  const toggleExploded = useCallback(() => {
    setExploded((value) => !value)
    setSelectedPart('overview')
  }, [])

  const resetView = useCallback(() => {
    setExploded(false)
    setSelectedPart('overview')
    setAutoRotate(false)
    setResetKey((value) => value + 1)
  }, [])

  const zoom = useCallback((direction: 'in' | 'out') => {
    setZoomCommand((value) => ({ id: value.id + 1, direction }))
  }, [])

  const selectPart = useCallback((part: PartId) => {
    setSelectedPart(part)
    if (part !== 'overview') setExploded(true)
  }, [])

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await stageRef.current?.requestFullscreen()
    } catch {
      setIsFullscreen(false)
    }
  }, [])

  useEffect(() => {
    if (showIntro) return
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return
      if (event.key.toLowerCase() === 'e') toggleExploded()
      if (event.key.toLowerCase() === 'r') resetView()
      if (event.key === ' ') {
        event.preventDefault()
        setRunning((value) => !value)
      }
      if (event.key === '+' || event.key === '=') zoom('in')
      if (event.key === '-') zoom('out')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showIntro, toggleExploded, resetView, zoom])

  const activePart = PARTS.find((part) => part.id === selectedPart)

  return (
    <div className="app-shell">
      {showIntro && <IntroGate onEnter={enterExperience} />}
      <header className="site-header">
        <a className="brand" href="#atelier" aria-label="AUREL 首页">
          <span className="brand-mark"><AurelMark /></span>
          <span className="brand-word">AUREL<span>GENÈVE</span></span>
        </a>
        <nav className="main-nav" aria-label="主导航">
          <a className="is-active" href="#atelier">时计工坊</a>
          <a href="#craft">机械工艺</a>
          <button type="button" onClick={() => selectPart('gear')}>机芯结构</button>
        </nav>
        <div className="header-right">
          <div className="geneva-time"><span>GENÈVE</span><strong>{genevaTime}</strong></div>
          <button className="header-action" type="button" onClick={toggleExploded}>
            {exploded ? '组装时计' : '探索机芯'}
            <ArrowUpRight size={15} />
          </button>
        </div>
      </header>

      <main>
        <section className="hero" id="atelier">
          <div className="hero-copy">
            <div className="eyebrow"><span /> THE ART OF MECHANICS</div>
            <h1>时间的<br /><em>机械诗篇。</em></h1>
            <p className="hero-description">一枚齿轮，一次振荡，一分精准。<br />走进 AUREL Calibre 01，亲手探索机械时计的内在秩序。</p>
            <div className="hero-actions">
              <button className="primary-button" type="button" onClick={toggleExploded}>
                {exploded ? '重新组装' : '拆解机芯'} <ArrowUpRight size={17} />
              </button>
              <a className="text-link" href="#craft">工艺细节 <ArrowDown size={14} /></a>
            </div>
            <div className="hero-specs">
              <div><strong>21,600</strong><span>VPH · 振频</span></div>
              <div><strong>46<span className="unit">H</span></strong><span>动力储存</span></div>
              <div><strong>40.5</strong><span>MM · 表径</span></div>
            </div>
          </div>

          <div className="watch-stage" ref={stageRef}>
            <div className="stage-aura" />
            <div className="stage-grid" />
            <div className="stage-topline">
              <span><i className={running ? 'live-dot' : 'live-dot is-paused'} /> {running ? 'LIVE MOVEMENT' : 'MOVEMENT PAUSED'}</span>
              <span>{exploded ? 'EXPLODED VIEW' : 'ASSEMBLED VIEW'}</span>
            </div>
            <div className="canvas-wrap">
              <WatchScene
                exploded={exploded}
                autoRotate={autoRotate}
                running={running}
                speed={speed}
                selectedPart={selectedPart}
                resetKey={resetKey}
                zoomCommand={zoomCommand}
                onSelectPart={selectPart}
                onReady={() => setReady(true)}
              />
            </div>

            {!exploded && selectedPart === 'overview' && (
              <>
                <div className="callout callout-left"><span>手动上链机芯</span><small>CALIBRE 01</small></div>
                <div className="callout callout-right"><span>蓝宝石底盖</span><small>TRANSPARENT CASEBACK</small></div>
              </>
            )}

            {activePart && (
              <div className="focus-badge">
                <Focus size={13} />
                <span>{activePart.english}</span>
                <button type="button" aria-label="退出零件聚焦" onClick={() => setSelectedPart('overview')}><X size={13} /></button>
              </div>
            )}

            <div className="view-toolbar" aria-label="3D 视角控制">
              <button className={autoRotate ? 'is-active' : ''} type="button" title="自动旋转" aria-label="自动旋转" aria-pressed={autoRotate} onClick={() => setAutoRotate((value) => !value)}>
                <Rotate3D size={17} />
              </button>
              <span className="toolbar-divider" />
              <button type="button" title="缩小" aria-label="缩小" onClick={() => zoom('out')}><ZoomOutIcon /></button>
              <button type="button" title="放大" aria-label="放大" onClick={() => zoom('in')}><ZoomIn size={17} /></button>
              <button type="button" title="复位视角 (R)" aria-label="复位视角" onClick={resetView}><RotateCcw size={16} /></button>
              <span className="toolbar-divider" />
              <button className={isFullscreen ? 'is-active' : ''} type="button" title={isFullscreen ? '退出全屏' : '全屏查看'} aria-label={isFullscreen ? '退出全屏' : '全屏查看'} onClick={toggleFullscreen}>
                {isFullscreen ? <X size={17} /> : <Maximize2 size={16} />}
              </button>
            </div>
            <div className="stage-hints"><MousePointer2 size={12} /><span>拖拽旋转</span><i /><span>滚轮缩放</span><i /><span>E 拆解</span></div>

            <div className={`loading-screen ${ready ? 'is-hidden' : ''}`}>
              <div className="loading-mark"><AurelMark /></div>
              <span>正在装配 Calibre 01</span>
              <div className="loading-line"><i /></div>
            </div>
          </div>

          <aside className="control-panel">
            <div className="panel-heading">
              <div><span>INTERACTIVE ATELIER</span><h2>机芯控制</h2></div>
              <Settings2 size={18} />
            </div>

            <div className="movement-status">
              <div className={`status-icon ${running ? 'is-running' : ''}`}><Cog size={20} /></div>
              <div><strong>CALIBRE 01</strong><span><i /> {running ? '机芯运行中' : '机芯已暂停'}</span></div>
              <button type="button" aria-label={running ? '暂停机芯' : '启动机芯'} title={running ? '暂停机芯' : '启动机芯'} onClick={() => setRunning((value) => !value)}>
                {running ? <Pause size={15} /> : <Play size={15} />}
              </button>
            </div>

            <button className={`explode-button ${exploded ? 'is-exploded' : ''}`} type="button" onClick={toggleExploded}>
              <Layers3 size={18} />
              <span>{exploded ? '组装机芯' : '一键拆解'}</span>
              <ArrowUpRight size={16} />
            </button>

            <div className="panel-control-row">
              <div><Rotate3D size={15} /><span>自动旋转</span></div>
              <Switch checked={autoRotate} onChange={() => setAutoRotate((value) => !value)} label="自动旋转" />
            </div>

            <div className="speed-control">
              <label htmlFor="movement-speed"><span><Gauge size={14} /> 机芯速率</span><strong>{speed.toFixed(2).replace(/0$/, '')}×</strong></label>
              <input id="movement-speed" type="range" min="0.25" max="2" step="0.25" value={speed} onChange={(event) => setSpeed(Number(event.target.value))} style={{ '--range-progress': `${((speed - 0.25) / 1.75) * 100}%` } as React.CSSProperties} />
              <div className="range-labels"><span>0.25×</span><span>2.00×</span></div>
            </div>

            <div className="parts-heading"><span>结构浏览</span><small>05 COMPONENTS</small></div>
            <div className="part-list">
              {PARTS.map((part) => (
                <button key={part.id} className={selectedPart === part.id ? 'is-selected' : ''} type="button" onClick={() => selectPart(part.id)}>
                  <span className="part-index">{part.index}</span>
                  <span className="part-icon"><PartIcon id={part.id} /></span>
                  <span className="part-name">{part.name}<small>{part.english}</small></span>
                  <ChevronRight size={14} />
                </button>
              ))}
            </div>
            <div className="panel-note"><Box size={13} /><span>{activePart ? activePart.description : '点击零件，聚焦探索机械细节'}</span></div>
          </aside>
        </section>

        <section className="craft-section" id="craft">
          <div className="section-heading">
            <div><div className="eyebrow"><span /> THE MOVEMENT</div><h2>精密，不止于所见。</h2></div>
            <p>从发条的蓄能，到摆轮的每一次呼吸，<br />数百枚零件协同工作，让抽象的时间拥有触感。</p>
          </div>
          <div className="craft-cards">
            <article className="craft-card">
              <span className="card-number">01</span>
              <div className="card-icon"><Cog size={23} /></div>
              <h3>轮系，精密咬合</h3>
              <p>五组轮系以精确比例传递动力，在有限空间内构建出井然有序的机械宇宙。</p>
              <span className="card-tag">GEAR TRAIN</span>
            </article>
            <article className="craft-card">
              <span className="card-number">02</span>
              <div className="card-icon"><Activity size={23} /></div>
              <h3>振荡，稳定脉搏</h3>
              <p>摆轮与游丝以每小时 21,600 次频率往复，将时间的误差收束于分毫之间。</p>
              <span className="card-tag">21,600 VPH</span>
            </article>
            <article className="craft-card">
              <span className="card-number">03</span>
              <div className="card-icon"><Gem size={23} /></div>
              <h3>通透，尽览内在</h3>
              <p>双面防眩蓝宝石与镂空表盘，让光线穿过表面，照亮每一处打磨与装饰。</p>
              <span className="card-tag">SAPPHIRE</span>
            </article>
          </div>
          <div className="metrics-strip">
            <div><span>表壳直径</span><strong>40.5 <small>MM</small></strong></div>
            <div><span>机芯厚度</span><strong>10.2 <small>MM</small></strong></div>
            <div><span>动力储存</span><strong>46 <small>HOURS</small></strong></div>
            <div><span>零件数量</span><strong>217 <small>PIECES</small></strong></div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <a className="brand footer-brand" href="#atelier"><span className="brand-mark"><AurelMark /></span><span className="brand-word">AUREL<span>GENÈVE</span></span></a>
        <p>Calibre 01 · 概念机械时计 / 实时 3D 交互体验</p>
        <a href="#atelier">回到顶部 <ArrowUpRight size={13} /></a>
      </footer>
    </div>
  )
}

function ZoomOutIcon() {
  return <span className="zoom-out-icon"><Minus size={17} /></span>
}
