import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/overlay.css'
import { SelectionFlow, type Mode } from './selection-flow'
type Point = { sx: number; sy: number; cx: number; cy: number }
type ScreenRect = { x: number; y: number; width: number; height: number }
type RectPx = {
  left: number
  top: number
  width: number
  height: number
  x: number
  y: number
  w: number
  h: number
  kind: 'window' | 'custom'
}

const DRAG_THRESHOLD = 8

function IconShot(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M8 12.5l2.5 2.5L16 9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function IconScroll(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <rect x="6" y="3" width="12" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 7v10M9.5 9.5L12 7l2.5 2.5M9.5 14.5L12 17l2.5-2.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function toClientRect(r: ScreenRect): Pick<RectPx, 'left' | 'top' | 'width' | 'height'> {
  return {
    left: r.x - window.screenX,
    top: r.y - window.screenY,
    width: r.width,
    height: r.height
  }
}

function sameRect(a: ScreenRect | null, b: ScreenRect | null): boolean {
  if (!a || !b) return a === b
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

function OverlayApp(): React.JSX.Element {
  const [hintMode, setHintMode] = useState<Mode>('region')
  const [start, setStart] = useState<Point | null>(null)
  const [current, setCurrent] = useState<Point | null>(null)
  const [finished, setFinished] = useState<RectPx | null>(null)
  const [hoverWindow, setHoverWindow] = useState<ScreenRect | null>(null)
  const flow = useRef(new SelectionFlow()).current
  const dragging = useRef(false)
  const moved = useRef(false)
  const finishedRef = useRef(false)
  const hoverReq = useRef(0)
  const lastHoverKey = useRef('')

  const reset = (): void => {
    setStart(null)
    setCurrent(null)
    setFinished(null)
    finishedRef.current = false
    dragging.current = false
    moved.current = false
  }

  const refreshHover = (sx: number, sy: number): void => {
    if (dragging.current || finishedRef.current) return
    const key = `${Math.round(sx / 4)}_${Math.round(sy / 4)}`
    // 同格不重复请求，但换位置一定刷新（修复“选区卡住”）
    if (key === lastHoverKey.current && hoverReq.current > 0) {
      // 仍允许定时刷新，下面用时间戳
    }
    lastHoverKey.current = key
    const id = ++hoverReq.current
    void window.overlayApi.windowAt({ x: sx, y: sy }).then((rect) => {
      if (id !== hoverReq.current) return
      if (dragging.current || finishedRef.current) return
      setHoverWindow((prev) => (sameRect(prev, rect) ? prev : rect))
    })
  }

  useEffect(() => {
    return window.overlayApi.onStart((p) => {
      setHintMode(p.mode)
      flow.start(p.mode)
      reset()
      hoverReq.current++
      setHoverWindow(null)
      lastHoverKey.current = ''
      const cx = p.cursor?.x ?? window.screenX + window.innerWidth / 2
      const cy = p.cursor?.y ?? window.screenY + window.innerHeight / 2
      // 稍延迟，等遮罩真正盖上再穿透探测
      window.setTimeout(() => refreshHover(cx, cy), 30)
    })
  }, [])

  const cancel = (): void => {
    flow.cancel()
    dragging.current = false
    hoverReq.current++
    void window.overlayApi.cancel()
  }

  const confirm = (mode: Mode): void => {
    if (!finished || !flow.confirmSelected()) return
    void window.overlayApi.confirm(
      { x: finished.x, y: finished.y, width: finished.w, height: finished.h },
      mode
    )
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        cancel()
        return
      }
      if (e.key === 'Enter') confirm('region')
      if (e.key === 's' || e.key === 'S') confirm('scroll')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [finished])

  const pointFromEvent = (e: React.PointerEvent): Point => ({
    sx: e.screenX,
    sy: e.screenY,
    cx: e.clientX,
    cy: e.clientY
  })

  const onPointerDown = (e: React.PointerEvent): void => {
    if (e.button !== 0 || dragging.current) return
    const target = e.target as HTMLElement
    if (target.closest('.action-bar') || !flow.beginSelection()) return
    if (finished) reset()
    dragging.current = true
    moved.current = false
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const p = pointFromEvent(e)
    setStart(p)
    setCurrent(p)
    setFinished(null)
    finishedRef.current = false
  }

  const onPointerMove = (e: React.PointerEvent): void => {
    const p = pointFromEvent(e)
    if (!dragging.current) {
      refreshHover(p.sx, p.sy)
      return
    }
    if (start) {
      const dist = Math.hypot(p.sx - start.sx, p.sy - start.sy)
      if (dist >= DRAG_THRESHOLD) {
        moved.current = true
        setHoverWindow(null)
      }
    }
    setCurrent(p)
  }

  const finishWithScreenRect = (r: ScreenRect, kind: 'window' | 'custom', token: number): void => {
    const action = flow.acceptSelection(token)
    if (action === 'ignore') return
    if (action === 'start-scroll') {
      // In the dedicated long-capture mode, the selection itself starts the session.
      finishedRef.current = true
      void window.overlayApi.confirm(r, 'scroll')
      return
    }
    const client = toClientRect(r)
    finishedRef.current = true
    setFinished({
      ...client,
      x: r.x,
      y: r.y,
      w: r.width,
      h: r.height,
      kind
    })
  }

  const onPointerUp = (e: React.PointerEvent): void => {
    if (!dragging.current || !start) return
    dragging.current = false
    const token = flow.resolveSelection()
    if (token === null) return
    const end = pointFromEvent(e)
    setCurrent(end)

    // 未拖拽：截取鼠标下当前窗口（微信等）
    if (!moved.current) {
      void window.overlayApi.windowAt({ x: end.sx, y: end.sy }).then((rect) => {
        if (!flow.isResolving(token)) return
        if (rect) {
          setHoverWindow(null)
          finishWithScreenRect(rect, 'window', token)
          return
        }
        // 回退：用悬停缓存
        if (hoverWindow) {
          finishWithScreenRect(hoverWindow, 'window', token)
          return
        }
        cancel()
      }).catch(() => {
        if (flow.isResolving(token)) cancel()
      })
      return
    }

    const x = Math.min(start.sx, end.sx)
    const y = Math.min(start.sy, end.sy)
    const w = Math.abs(end.sx - start.sx)
    const h = Math.abs(end.sy - start.sy)

    if (w < DRAG_THRESHOLD || h < DRAG_THRESHOLD) {
      cancel()
      return
    }

    setHoverWindow(null)
    finishWithScreenRect({ x, y, width: w, height: h }, 'custom', token)
  }

  const liveCustom =
    dragging.current && moved.current && start && current
      ? {
          left: Math.min(start.cx, current.cx),
          top: Math.min(start.cy, current.cy),
          width: Math.abs(current.cx - start.cx),
          height: Math.abs(current.cy - start.cy)
        }
      : null

  const hoverClient = !finished && !moved.current && hoverWindow ? toClientRect(hoverWindow) : null
  const rect = finished
    ? { left: finished.left, top: finished.top, width: finished.width, height: finished.height }
    : liveCustom ?? hoverClient

  const barStyle = finished
    ? {
        // 右缘与选区右缘对齐（与第二步完成浮条一致）
        left: Math.min(finished.left + finished.width - 96, window.innerWidth - 100),
        top: Math.min(finished.top + finished.height + 8, window.innerHeight - 48)
      }
    : undefined

  const hint = finished
    ? finished.kind === 'window'
      ? '已选中窗口（可截微信）· 点右下角截图/长截图 · Esc 取消'
      : '自定义选区 · 点右下角截图/长截图 · Esc 取消'
    : hintMode === 'scroll'
      ? '长截图 · 单击窗口或拖拽选区即开始 · 滚动后仅需完成一次 · Esc 取消'
      : '移到微信窗口上应跟随高亮 · 单击截该窗 · 拖拽自定义 · Esc 取消'

  return (
    <div
      className="mask"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { if (dragging.current) cancel() }}
    >
      <div className="hint">{hint}</div>

      {rect ? (
        <div
          className={`selection${finished?.kind === 'window' || (!finished && hoverClient) ? ' window-edge' : ''}`}
          style={{
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height
          }}
        >
          <span className="size">
            {!finished && hoverClient && !moved.current ? '窗口 ' : ''}
            {Math.round(rect.width)} × {Math.round(rect.height)}
          </span>
        </div>
      ) : null}

      {finished && barStyle ? (
        <div className="action-bar" style={barStyle} onPointerDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            className={`icon-btn${hintMode === 'region' ? ' preferred' : ''}`}
            title="区域截图"
            onClick={() => confirm('region')}
          >
            <IconShot />
          </button>
          <button
            type="button"
            className={`icon-btn${hintMode === 'scroll' ? ' preferred' : ''}`}
            title="长截图（开始后可自由滚动，再点一次完成）"
            onClick={() => confirm('scroll')}
          >
            <IconScroll />
          </button>
        </div>
      ) : null}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OverlayApp />
  </StrictMode>
)
