import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/scroll-bar.css'

/** 明确区分开始与完成 */
function IconScrollDone(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <rect x="6" y="3" width="12" height="18" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M8.7 12.2l2.4 2.4 4.4-5.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function ScrollBarApp(): React.JSX.Element {
  const [frames, setFrames] = useState(1)

  useEffect(() => {
    return window.scrollBarApi.onFrameCount(setFrames)
  }, [])

  return (
    <div className="action-bar" title="完成长截图（或再按截图快捷键）">
      <span className="count" title="已捕获帧数">
        {frames}
      </span>
      <button
        type="button"
        className="icon-btn preferred"
        title="完成长截图"
        aria-label="完成长截图"
        onClick={() => void window.scrollBarApi.finish()}
      >
        <IconScrollDone />
      </button>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ScrollBarApp />
  </StrictMode>
)
