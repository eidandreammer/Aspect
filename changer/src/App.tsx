import type { ChangeEvent, DragEvent } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

type FormatOption = {
  id: string
  label: string
  width: number
  height: number
  helper: string
}

type OutputType = 'image/jpeg' | 'image/png' | 'image/webp'

const FORMAT_OPTIONS: FormatOption[] = [
  {
    id: 'desktop',
    label: 'Desktop 16:9',
    width: 2560,
    height: 1440,
    helper: 'Sharp PC wallpapers',
  },
  {
    id: 'laptop',
    label: 'Laptop 3:2',
    width: 2880,
    height: 1920,
    helper: 'MacBook / Surface',
  },
  {
    id: 'mobile',
    label: 'Mobile 9:16',
    width: 1080,
    height: 1920,
    helper: 'Phone lock screens',
  },
  {
    id: 'tablet',
    label: 'Tablet 4:3',
    width: 2048,
    height: 1536,
    helper: 'iPad ready',
  },
]

const OUTPUT_TYPES: OutputType[] = ['image/jpeg', 'image/png', 'image/webp']

const loadImage = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Unable to read the image. Try another file.'))
    img.src = url
  })

const friendlyRatio = (width: number, height: number) => {
  const ratio = width / height
  const known = [
    { label: '16:9', value: 16 / 9 },
    { label: '3:2', value: 1.5 },
    { label: '4:3', value: 4 / 3 },
    { label: '1:1', value: 1 },
    { label: '9:16', value: 9 / 16 },
  ]
  const match = known.find((item) => Math.abs(item.value - ratio) < 0.03)
  return match ? match.label : `${ratio.toFixed(2)}:1`
}

const formatNumber = (value: number) => value.toLocaleString('en-US')

const baseName = (fileName: string | undefined) => {
  if (!fileName) return 'converted-image'
  const parts = fileName.split('.')
  if (parts.length === 1) return fileName
  parts.pop()
  return parts.join('.')
}

function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [sourceFile, setSourceFile] = useState<File | null>(null)
  const [sourceUrl, setSourceUrl] = useState<string>('')
  const [sourceSize, setSourceSize] = useState<{ width: number; height: number } | null>(null)

  const [selectedFormat, setSelectedFormat] = useState<string>('mobile')
  const [customSize, setCustomSize] = useState({ width: 1080, height: 1920 })

  const [outputType, setOutputType] = useState<OutputType>('image/jpeg')
  const [quality, setQuality] = useState(0.9)

  const [status, setStatus] = useState<string>('')
  const [error, setError] = useState<string>('')
  const [isConverting, setIsConverting] = useState<boolean>(false)
  const [resultUrl, setResultUrl] = useState<string>('')
  const [resultName, setResultName] = useState<string>('converted-image')

  const targetFormat = useMemo<FormatOption>(() => {
    if (selectedFormat === 'custom') {
      return {
        id: 'custom',
        label: 'Custom',
        width: customSize.width,
        height: customSize.height,
        helper: 'Your dimensions',
      }
    }
    return FORMAT_OPTIONS.find((option) => option.id === selectedFormat) ?? FORMAT_OPTIONS[0]
  }, [selectedFormat, customSize])

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl)
      if (resultUrl) URL.revokeObjectURL(resultUrl)
    }
  }, [sourceUrl, resultUrl])

  const clearResult = () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl)
    setResultUrl('')
  }

  const handleFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file.')
      return
    }

    if (sourceUrl) URL.revokeObjectURL(sourceUrl)
    clearResult()

    const objectUrl = URL.createObjectURL(file)
    setSourceFile(file)
    setSourceUrl(objectUrl)
    setStatus('Image loaded.')
    setError('')

    loadImage(objectUrl)
      .then((img) => {
        setSourceSize({ width: img.naturalWidth, height: img.naturalHeight })
      })
      .catch((err: Error) => setError(err.message))
  }

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) handleFile(file)
    // Allow picking the same file twice
    event.target.value = ''
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    const file = event.dataTransfer.files?.[0]
    if (file) handleFile(file)
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
  }

  const convertImage = async () => {
    if (!sourceUrl || !sourceFile) {
      setError('Add an image first.')
      return
    }

    if (!targetFormat.width || !targetFormat.height) {
      setError('Choose a valid target size.')
      return
    }

    setIsConverting(true)
    setError('')
    setStatus('Converting...')

    try {
      const img = await loadImage(sourceUrl)
      const canvas = document.createElement('canvas')
      canvas.width = targetFormat.width
      canvas.height = targetFormat.height

      const ctx = canvas.getContext('2d')
      if (!ctx) {
        throw new Error('Canvas is not supported in this browser.')
      }

      const targetRatio = targetFormat.width / targetFormat.height
      const sourceRatio = img.naturalWidth / img.naturalHeight

      // Cover the target canvas while keeping the subject centered.
      let sx = 0
      let sy = 0
      let sw = img.naturalWidth
      let sh = img.naturalHeight

      if (sourceRatio > targetRatio) {
        sh = img.naturalHeight
        sw = sh * targetRatio
        sx = (img.naturalWidth - sw) / 2
      } else {
        sw = img.naturalWidth
        sh = sw / targetRatio
        sy = (img.naturalHeight - sh) / 2
      }

      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetFormat.width, targetFormat.height)

      const blob = await new Promise<Blob | null>((resolve) => {
        const qualitySetting = outputType === 'image/jpeg' ? quality : 1
        canvas.toBlob(resolve, outputType, qualitySetting)
      })

      if (!blob) {
        throw new Error('Could not create the new image.')
      }

      clearResult()
      const url = URL.createObjectURL(blob)
      const extension = outputType.replace('image/', '') === 'jpeg' ? 'jpg' : outputType.replace('image/', '')
      const name = `${baseName(sourceFile.name)}-${targetFormat.id}.${extension}`

      setResultUrl(url)
      setResultName(name)
      setStatus('Converted. Ready to download.')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to convert the image.'
      setError(message)
      setStatus('')
    } finally {
      setIsConverting(false)
    }
  }

  const downloadResult = () => {
    if (!resultUrl) return
    const anchor = document.createElement('a')
    anchor.href = resultUrl
    anchor.download = resultName
    anchor.click()
  }

  const metaLine = (size: { width: number; height: number } | null) => {
    if (!size) return '—'
    return `${formatNumber(size.width)} × ${formatNumber(size.height)} • ${friendlyRatio(size.width, size.height)}`
  }

  return (
    <div className="app-shell">
      <header className="hero">
        <div>
          <p className="eyebrow">Format changer</p>
          <h1>
            Convert one image for <span className="accent">every screen</span>.
          </h1>
          <p className="lede">
            Drop a wallpaper or photo and instantly resize it for desktop, mobile, or custom dimensions without
            leaving the browser.
          </p>
        </div>
        <div className="pill">PC → Mobile → Tablet</div>
      </header>

      <div className="layout">
        <div className="panel drop-panel" onDrop={handleDrop} onDragOver={handleDragOver}>
          <div className="drop-header">
            <div>
              <p className="eyebrow">1. Source image</p>
              <h2>Pick a file or drop it here</h2>
              <p className="muted">Supports JPG, PNG, WebP and more. Large files stay on your device.</p>
            </div>
            <div className="actions">
              <button className="ghost" onClick={() => fileInputRef.current?.click()}>
                Choose image
              </button>
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileInput} hidden />
            </div>
          </div>

          <div className={`drop-body ${sourceUrl ? 'has-image' : ''}`}>
            {sourceUrl ? (
              <div className="preview">
                <img src={sourceUrl} alt="Uploaded" />
                <div className="info">
                  <div>
                    <p className="muted">Original</p>
                    <strong>{sourceFile?.name ?? 'Uploaded image'}</strong>
                  </div>
                  <p className="meta">{metaLine(sourceSize)}</p>
                </div>
              </div>
            ) : (
              <div className="placeholder">
                <div className="drop-badge">Drop image</div>
                <p>Drag & drop here or click “Choose image”.</p>
                <p className="muted small">Tip: use your desktop wallpaper to create a mobile lock screen.</p>
              </div>
            )}
          </div>
        </div>

        <div className="panel settings-panel">
          <div className="panel-head">
            <p className="eyebrow">2. Target format</p>
            <h2>Where will this image live?</h2>
          </div>
          <div className="format-grid">
            {FORMAT_OPTIONS.map((option) => (
              <button
                key={option.id}
                className={`format-card ${selectedFormat === option.id ? 'active' : ''}`}
                onClick={() => setSelectedFormat(option.id)}
                type="button"
              >
                <div className="format-title">
                  <span>{option.label}</span>
                  <span className="ratio">{friendlyRatio(option.width, option.height)}</span>
                </div>
                <p className="muted">
                  {formatNumber(option.width)} × {formatNumber(option.height)}
                </p>
                <p className="tag">{option.helper}</p>
              </button>
            ))}
            <button
              className={`format-card ${selectedFormat === 'custom' ? 'active' : ''}`}
              onClick={() => setSelectedFormat('custom')}
              type="button"
            >
              <div className="format-title">
                <span>Custom</span>
                <span className="ratio">{friendlyRatio(customSize.width, customSize.height)}</span>
              </div>
              <div className="custom-inputs">
                <label>
                  W
                  <input
                    type="number"
                    min={320}
                    value={customSize.width}
                    onChange={(e) =>
                      setCustomSize((prev) => ({ ...prev, width: Number(e.target.value) || prev.width }))
                    }
                  />
                </label>
                <label>
                  H
                  <input
                    type="number"
                    min={320}
                    value={customSize.height}
                    onChange={(e) =>
                      setCustomSize((prev) => ({ ...prev, height: Number(e.target.value) || prev.height }))
                    }
                  />
                </label>
              </div>
              <p className="muted">Pick any exact dimensions.</p>
            </button>
          </div>

          <div className="grid-two">
            <div>
              <p className="eyebrow">Output type</p>
              <select value={outputType} onChange={(event) => setOutputType(event.target.value as OutputType)}>
                {OUTPUT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type.replace('image/', '').toUpperCase()}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="row-between">
                <p className="eyebrow">JPEG quality</p>
                <span className="muted small">{Math.round(quality * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1}
                step={0.05}
                value={quality}
                onChange={(event) => setQuality(Number(event.target.value))}
                disabled={outputType !== 'image/jpeg'}
              />
            </div>
          </div>

          <div className="convert-bar">
            <div>
              <p className="muted">Target: {formatNumber(targetFormat.width)} × {formatNumber(targetFormat.height)}</p>
              <p className="muted small">We center-crop to keep the subject framed.</p>
            </div>
            <button className="primary" onClick={convertImage} disabled={isConverting}>
              {isConverting ? 'Working…' : 'Convert image'}
            </button>
          </div>

          {error && <div className="callout error">{error}</div>}
          {status && !error && <div className="callout">{status}</div>}
        </div>
      </div>

      <div className="panel result-panel">
        <div className="panel-head">
          <p className="eyebrow">3. Output</p>
          <h2>Preview & download</h2>
        </div>
        {resultUrl ? (
          <div className="result-grid">
            <div className="result-visual">
              <img src={resultUrl} alt="Converted result" />
            </div>
            <div className="result-details">
              <p className="muted">File name</p>
              <strong>{resultName}</strong>
              <p className="muted">Size</p>
              <p className="meta">{metaLine({ width: targetFormat.width, height: targetFormat.height })}</p>
              <p className="muted">Use it for</p>
              <p>{targetFormat.helper}</p>
              <div className="actions">
                <button className="primary" onClick={downloadResult}>
                  Download
                </button>
                <a className="ghost" href={resultUrl} target="_blank" rel="noreferrer">
                  Open in new tab
                </a>
              </div>
            </div>
          </div>
        ) : (
          <div className="placeholder slim">
            <div className="drop-badge">No export yet</div>
            <p>Run a conversion to see the final image and download it instantly.</p>
          </div>
        )}
      </div>
    </div>
  )
}

export default App
