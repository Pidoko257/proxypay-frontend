import { afterEach, describe, expect, it, vi } from 'vitest'
import { captureScreenshot } from '../screenshotCapture'

const mockCanvas = () => {
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    fillText: vi.fn(),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(
    function (this: HTMLCanvasElement) {
      return `data:image/png;${this.width}x${this.height}`
    },
  )
  return ctx
}

const rect = (left: number, top: number, width: number, height: number) =>
  ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  }) as DOMRect

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('captureScreenshot (#1108)', () => {
  it('returns empty instead of capturing the whole page when no transaction element exists', async () => {
    mockCanvas()
    document.body.innerHTML = '<main>Unrelated user data</main>'

    await expect(captureScreenshot()).resolves.toBe('')
  })

  it('crops the canvas to the transaction element bounding rect', async () => {
    mockCanvas()
    const drawer = document.createElement('aside')
    drawer.className = 'transaction-drawer open'
    drawer.innerHTML = '<section>Transaction</section>'
    document.body.appendChild(drawer)
    vi.spyOn(drawer, 'getBoundingClientRect').mockReturnValue(rect(100, 50, 320, 200))
    const section = drawer.querySelector('section') as Element
    vi.spyOn(section, 'getBoundingClientRect').mockReturnValue(rect(110, 60, 300, 180))

    // Canvas matches the transaction element (320x200), not the viewport.
    await expect(captureScreenshot()).resolves.toBe('data:image/png;320x200')
  })

  it('captures an explicitly supplied transaction element only', async () => {
    const ctx = mockCanvas()
    const row = document.createElement('div')
    document.body.appendChild(row)
    vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(rect(0, 400, 640, 80))

    await expect(captureScreenshot(row)).resolves.toBe('data:image/png;640x80')
    expect(ctx.clip).toHaveBeenCalled()
  })
})
