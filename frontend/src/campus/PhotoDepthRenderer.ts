import { DescentSurface } from './DescentSurface'
import { CampusDirector, type DirectorCallbacks } from './director'
import { CAMERA_SHOTS, PHOTO_LAYERS } from './shots'
import type { AuthPanelMode, CampusViewpoint, LayerView, PhotoLayerId } from './types'

const VERT_SRC = `
attribute vec2 aPosition;
varying vec2 vScreenUv;
void main() {
  // Flip Y so vScreenUv = (0,0) is top-left and (1,1) is bottom-right (image space)
  vScreenUv = vec2(aPosition.x * 0.5 + 0.5, 0.5 - aPosition.y * 0.5);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`

const FRAG_SRC = `
precision highp float;

varying vec2 vScreenUv;

uniform sampler2D uPhoto;
uniform sampler2D uDepth;
uniform vec2 uCenter;
uniform vec2 uSpan;
uniform vec2 uPortal;
uniform vec2 uParallax;
uniform float uFocusDepth;
uniform float uDolly;
uniform float uBlur;
uniform float uAlpha;
uniform float uAspect;
uniform float uSunWave;
uniform vec4 uGrade; // x=exposure, y=warmth, z=saturation, w=contrast

vec2 clampUv(vec2 uv) {
  return clamp(uv, vec2(0.0015), vec2(0.9985));
}

vec3 applyGrade(vec3 c, vec2 imgUv) {
  c *= uGrade.x;
  // Subtle warm/cool afternoon white-balance balance
  c.r += uGrade.y * 0.85;
  c.g += uGrade.y * 0.18;
  c.b -= uGrade.y * 0.75;
  // Gentle living sunlight drift across sky & courtyard (very subtle, non-distracting)
  float sunLight = 1.0 + uSunWave * (0.018 * (1.0 - imgUv.y * 0.45));
  c *= sunLight;
  // Contrast around mid-grey
  c = (c - 0.5) * uGrade.w + 0.5;
  // Perceptual saturation
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(luma), c, uGrade.z);
  return clamp(c, 0.0, 1.0);
}

void main() {
  vec2 baseUv = uCenter + (vScreenUv - 0.5) * uSpan;
  float rawDepth = texture2D(uDepth, clampUv(baseUv)).r;
  float relDepth = rawDepth - uFocusDepth;

  // Depth-aware camera parallax (building portal at uFocusDepth stays rock-solid; foreground moves faster)
  vec2 parallaxOffset = uParallax * relDepth;

  // Depth-aware radial dolly expansion during forward/reverse flight
  vec2 radial = baseUv - uPortal;
  vec2 dollyOffset = -radial * relDepth * uDolly * 0.42;

  vec2 uv = clampUv(baseUv + parallaxOffset + dollyOffset);

  // Optical bokeh disc blur (12-tap Golden-Angle Vogel spiral + center)
  float dofFactor = uBlur * (0.72 + 0.55 * abs(relDepth));
  vec3 color = texture2D(uPhoto, uv).rgb;

  if (dofFactor > 0.008) {
    float maxRadius = dofFactor * 0.0145;
    vec2 aspectScale = vec2(1.0, uAspect) * uSpan;
    float weightSum = 1.25;
    color *= 1.25;

    // Unrolled 12-tap Vogel spiral (golden angle = 2.39996323 rad)
    for (int i = 1; i <= 12; i++) {
      float fi = float(i);
      float r = sqrt(fi / 12.5) * maxRadius;
      float theta = fi * 2.39996323;
      vec2 offset = vec2(cos(theta), sin(theta)) * r * aspectScale;
      vec3 sampleCol = texture2D(uPhoto, clampUv(uv + offset)).rgb;
      // Slight highlight bloom weight for realistic camera-lens bokeh
      float lum = dot(sampleCol, vec3(0.299, 0.587, 0.114));
      float w = 1.0 + smoothstep(0.65, 1.0, lum) * 0.35;
      color += sampleCol * w;
      weightSum += w;
    }
    color /= weightSum;
  }

  color = applyGrade(color, uv);

  // Delicate natural lens vignette so UI & sky remain balanced
  vec2 vigUv = vScreenUv - 0.5;
  float vig = 1.0 - dot(vigUv, vigUv) * 0.22;
  color *= clamp(vig, 0.84, 1.0);

  gl_FragColor = vec4(color, uAlpha);
}
`

interface LoadedLayer {
  photoTex: WebGLTexture
  depthTex: WebGLTexture
  ready: boolean
}

export interface PhotoDepthRendererOptions extends DirectorCallbacks {
  container: HTMLElement
  initialViewpoint: CampusViewpoint
  initialAuthMode: AuthPanelMode
  reducedMotion: boolean
  onFirstPaint?: () => void
  onUnavailable?: () => void
}

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('Failed to create WebGL shader')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader)
    gl.deleteShader(shader)
    throw new Error(`Shader compile error: ${info ?? 'unknown'}`)
  }
  return shader
}

function loadImageWithFallback(primarySrc: string, fallbackSrc?: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => {
      if (fallbackSrc && fallbackSrc !== primarySrc) {
        const fb = new Image()
        fb.decoding = 'async'
        fb.onload = () => resolve(fb)
        fb.onerror = () => reject(new Error(`Failed to load ${fallbackSrc}`))
        fb.src = fallbackSrc
      } else {
        reject(new Error(`Failed to load ${primarySrc}`))
      }
    }
    img.src = primarySrc
  })
}

export class PhotoDepthRenderer {
  private container: HTMLElement
  private canvas: HTMLCanvasElement
  private gl: WebGLRenderingContext
  private program: WebGLProgram
  private quadBuf: WebGLBuffer
  private descent: DescentSurface
  private director: CampusDirector

  private layers = new Map<PhotoLayerId, LoadedLayer>()
  private placeholderPhotoTex: WebGLTexture
  private neutralDepthTex: WebGLTexture

  private uniforms: Record<string, WebGLUniformLocation | null> = {}

  private rafId: number | null = null
  private lastTime = 0
  private elapsed = 0
  private disposed = false
  private paused = false
  private reducedMotion: boolean
  private firstPainted = false

  private pointerTarget = { x: 0, y: 0 }
  private pointerSmooth = { x: 0, y: 0 }
  private authShiftTarget = 0
  private authShiftSmooth = 0

  // Adaptive DPR for integrated GPUs (e.g. AMD Ryzen 5 5500U)
  private currentDpr: number
  private fpsFrames = 0
  private fpsElapsed = 0
  private resizeObserver: ResizeObserver | null = null
  private onFirstPaintCb?: () => void
  private onUnavailableCb?: () => void

  constructor(options: PhotoDepthRendererOptions) {
    this.container = options.container
    this.reducedMotion = options.reducedMotion
    this.onFirstPaintCb = options.onFirstPaint
    this.onUnavailableCb = options.onUnavailable

    this.canvas = document.createElement('canvas')
    this.canvas.style.display = 'block'
    this.canvas.style.width = '100%'
    this.canvas.style.height = '100%'
    this.canvas.setAttribute('aria-hidden', 'true')

    const gl =
      (this.canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'default',
      }) as WebGLRenderingContext | null) ||
      (this.canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
      }) as WebGLRenderingContext | null)

    if (!gl) {
      throw new Error('WebGL unavailable')
    }
    this.gl = gl
    this.container.appendChild(this.canvas)

    const isMobile = window.innerWidth < 768
    const maxDpr = isMobile ? 1.35 : 1.75
    this.currentDpr = Math.min(window.devicePixelRatio || 1, maxDpr)

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC)
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC)
    const prog = gl.createProgram()
    if (!prog) throw new Error('Failed to create WebGL program')
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('WebGL program link failed')
    }
    this.program = prog
    gl.useProgram(prog)

    const buf = gl.createBuffer()
    if (!buf) throw new Error('Failed to allocate quad buffer')
    this.quadBuf = buf
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    )

    const posLoc = gl.getAttribLocation(prog, 'aPosition')
    gl.enableVertexAttribArray(posLoc)
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0)

    const uniformNames = [
      'uPhoto',
      'uDepth',
      'uCenter',
      'uSpan',
      'uPortal',
      'uParallax',
      'uFocusDepth',
      'uDolly',
      'uBlur',
      'uAlpha',
      'uAspect',
      'uSunWave',
      'uGrade',
    ]
    for (const name of uniformNames) {
      this.uniforms[name] = gl.getUniformLocation(prog, name)
    }

    this.placeholderPhotoTex = this.createSolidTexture(14, 24, 38)
    this.neutralDepthTex = this.createSolidTexture(96, 96, 96)

    this.director = new CampusDirector(options.initialViewpoint, this.reducedMotion, {
      onFlightChange: options.onFlightChange,
      onApproach: options.onApproach,
      onArrive: options.onArrive,
    })
    this.setAuthMode(options.initialAuthMode)

    this.handleResize()

    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false)
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true })
    document.addEventListener('visibilitychange', this.handleVisibilityChange)

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize())
      this.resizeObserver.observe(this.container)
    } else {
      window.addEventListener('resize', this.handleResize)
    }

    this.descent = new DescentSurface(this.container)
    this.preloadAssets(options.initialViewpoint)

    this.lastTime = performance.now()
    this.loop(this.lastTime)
  }

  private createSolidTexture(r: number, g: number, b: number): WebGLTexture {
    const { gl } = this
    const tex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([r, g, b, 255]),
    )
    return tex
  }

  private createImageTexture(img: HTMLImageElement): WebGLTexture {
    const { gl } = this
    const tex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    return tex
  }

  private async loadLayer(id: PhotoLayerId): Promise<void> {
    if (this.disposed || this.layers.has(id)) return
    const spec = PHOTO_LAYERS[id]
    try {
      const [photoImg, depthImg] = await Promise.all([
        loadImageWithFallback(spec.src, spec.fallbackSrc),
        loadImageWithFallback(spec.depthSrc).catch(() => null),
      ])
      if (this.disposed) return
      const photoTex = this.createImageTexture(photoImg)
      const depthTex = depthImg ? this.createImageTexture(depthImg) : this.neutralDepthTex
      this.layers.set(id, { photoTex, depthTex, ready: true })

      if (!this.firstPainted) {
        this.firstPainted = true
        this.renderCurrentFrame()
        this.onFirstPaintCb?.()
      }
    } catch {
      // If primary asset load fails, fall back cleanly to HTML picture layer
      if (!this.firstPainted) {
        this.onUnavailableCb?.()
      }
    }
  }

  private preloadAssets(initialViewpoint: CampusViewpoint) {
    const initialLayer = CAMERA_SHOTS[initialViewpoint].layer

    // Load the immediately visible photograph first for instant arrival, then warm up transition layers
    this.loadLayer(initialLayer).then(() => {
      if (this.disposed) return
      for (const id of Object.keys(PHOTO_LAYERS) as PhotoLayerId[]) {
        if (id === initialLayer) continue
        void this.loadLayer(id)
      }
    })
  }

  public goTo(viewpoint: CampusViewpoint) {
    if (this.disposed) return
    this.director.goTo(viewpoint)
  }

  public setAuthMode(mode: AuthPanelMode) {
    // Subtle micro-framing shift when toggling Login <-> Sign Up without replaying camera flight
    this.authShiftTarget = mode === 'register' ? 0.008 : mode === 'login' ? -0.006 : 0
  }

  public setReducedMotion(value: boolean) {
    this.reducedMotion = value
    this.director.setReducedMotion(value)
  }

  public hurry() {
    this.director.hurry()
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault()
    this.paused = true
    this.onUnavailableCb?.()
  }

  private handlePointerMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || this.reducedMotion) return
    const w = window.innerWidth || 1
    const h = window.innerHeight || 1
    this.pointerTarget.x = Math.max(-1, Math.min(1, (e.clientX / w) * 2 - 1))
    this.pointerTarget.y = Math.max(-1, Math.min(1, (e.clientY / h) * 2 - 1))
  }

  private handleVisibilityChange = () => {
    this.paused = document.hidden
    if (!this.paused && !this.disposed) {
      this.lastTime = performance.now()
    }
  }

  private handleResize = () => {
    if (this.disposed) return
    const cssW = Math.max(1, this.container.clientWidth || window.innerWidth)
    const cssH = Math.max(1, this.container.clientHeight || window.innerHeight)
    this.director.viewAspect = cssW / cssH
    const pxW = Math.round(cssW * this.currentDpr)
    const pxH = Math.round(cssH * this.currentDpr)
    if (this.canvas.width !== pxW || this.canvas.height !== pxH) {
      this.canvas.width = pxW
      this.canvas.height = pxH
      this.gl.viewport(0, 0, pxW, pxH)
    }
  }

  private adaptResolution(dt: number) {
    this.fpsFrames++
    this.fpsElapsed += dt
    if (this.fpsElapsed >= 2.0) {
      const fps = this.fpsFrames / this.fpsElapsed
      if (fps < 44 && this.currentDpr > 0.9) {
        this.currentDpr = Math.max(0.9, Number((this.currentDpr - 0.25).toFixed(2)))
        this.handleResize()
      }
      this.fpsFrames = 0
      this.fpsElapsed = 0
    }
  }

  private drawLayerView(view: LayerView, parallaxX: number, parallaxY: number, sunWave: number) {
    const { gl, uniforms } = this
    const spec = PHOTO_LAYERS[view.layer]
    const loaded = this.layers.get(view.layer)

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, loaded?.photoTex ?? this.placeholderPhotoTex)
    gl.uniform1i(uniforms.uPhoto, 0)

    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, loaded?.depthTex ?? this.neutralDepthTex)
    gl.uniform1i(uniforms.uDepth, 1)

    gl.uniform2f(uniforms.uCenter, view.cx + this.authShiftSmooth, view.cy)
    gl.uniform2f(uniforms.uSpan, view.spanX, view.spanY)
    gl.uniform2f(uniforms.uPortal, spec.portal.x, spec.portal.y)
    gl.uniform2f(uniforms.uParallax, parallaxX, parallaxY)
    gl.uniform1f(uniforms.uFocusDepth, spec.focusDepth)
    gl.uniform1f(uniforms.uDolly, view.dolly)
    gl.uniform1f(uniforms.uBlur, view.blur)
    gl.uniform1f(uniforms.uAlpha, view.alpha)
    gl.uniform1f(uniforms.uAspect, spec.aspect)
    gl.uniform1f(uniforms.uSunWave, sunWave)
    gl.uniform4f(
      uniforms.uGrade,
      spec.grade.exposure,
      spec.grade.warmth,
      spec.grade.saturation,
      spec.grade.contrast,
    )

    gl.drawArrays(gl.TRIANGLES, 0, 6)
  }

  private renderCurrentFrame() {
    const { gl } = this
    const frame = this.director.frame()

    if (frame.descent !== undefined && this.descent.ready) {
      this.descent.draw(frame.descent)
      return
    }
    this.descent.hide()

    // Subtle multi-harmonic cinema-drone hover + mouse depth parallax
    let parallaxX = 0
    let parallaxY = 0
    let sunWave = 0

    if (!this.reducedMotion) {
      const driftAmt = frame.drift
      const droneX =
        (Math.sin(this.elapsed * 0.26) * 0.65 + Math.sin(this.elapsed * 0.11 + 1.3) * 0.35) *
        0.011 *
        driftAmt
      const droneY =
        (Math.cos(this.elapsed * 0.21 + 0.6) * 0.65 + Math.sin(this.elapsed * 0.14) * 0.35) *
        0.0075 *
        driftAmt
      parallaxX = droneX + this.pointerSmooth.x * 0.018 * driftAmt
      parallaxY = droneY + this.pointerSmooth.y * 0.012 * driftAmt
      sunWave = Math.sin(this.elapsed * 0.32)
    }

    gl.disable(gl.BLEND)
    this.drawLayerView(frame.base, parallaxX, parallaxY, sunWave)

    if (frame.overlay && this.layers.has(frame.overlay.layer)) {
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      this.drawLayerView(frame.overlay, parallaxX, parallaxY, sunWave)
    }
  }

  private loop = (now: number) => {
    if (this.disposed) return
    this.rafId = window.requestAnimationFrame(this.loop)
    if (this.paused) return

    const dt = Math.min((now - this.lastTime) / 1000, 0.05)
    this.lastTime = now
    this.elapsed += dt

    const damp = 1 - Math.exp(-3.4 * dt)
    this.pointerSmooth.x += (this.pointerTarget.x - this.pointerSmooth.x) * damp
    this.pointerSmooth.y += (this.pointerTarget.y - this.pointerSmooth.y) * damp
    this.authShiftSmooth += (this.authShiftTarget - this.authShiftSmooth) * damp

    // Hold the current pose while the intermediate texture decodes on slow connections.
    const waiting = this.director.isFlying && !this.descent.ready && !this.descent.failed &&
      this.director.frame().descent !== undefined
    if (!waiting) this.director.update(dt)
    if (this.firstPainted) {
      this.adaptResolution(dt)
      this.renderCurrentFrame()
    }
  }

  public dispose() {
    if (this.disposed) return
    this.disposed = true

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId)
      this.rafId = null
    }

    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost)
    window.removeEventListener('pointermove', this.handlePointerMove)
    document.removeEventListener('visibilitychange', this.handleVisibilityChange)

    if (this.resizeObserver) {
      this.resizeObserver.disconnect()
      this.resizeObserver = null
    } else {
      window.removeEventListener('resize', this.handleResize)
    }

    const { gl } = this
    for (const entry of this.layers.values()) {
      gl.deleteTexture(entry.photoTex)
      if (entry.depthTex !== this.neutralDepthTex) {
        gl.deleteTexture(entry.depthTex)
      }
    }
    this.descent.dispose()
    this.layers.clear()
    gl.deleteTexture(this.placeholderPhotoTex)
    gl.deleteTexture(this.neutralDepthTex)
    gl.deleteBuffer(this.quadBuf)
    gl.deleteProgram(this.program)

    if (this.canvas.parentElement === this.container) {
      this.container.removeChild(this.canvas)
    }
  }
}
