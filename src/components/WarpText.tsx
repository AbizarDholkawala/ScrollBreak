import React, { useEffect, useRef, useState } from 'react';
import { Camera, Mesh, Plane, Program, Renderer, Texture, Transform } from 'ogl';

export type WarpLensType = 'bulge' | 'pinch' | 'swirl';

export interface WarpTextProps {
  text: string;
  className?: string;
  fontSize?: number;
  fontWeight?: number | string;
  letterSpacing?: number;
  color?: string;
  accentColor?: string;
  warpStrength?: number;
  warpScale?: number;
  speed?: number;
  lens?: WarpLensType;
  pointerInfluence?: number;
  pointerStrength?: number;
  idleDrift?: number;
  refraction?: number;
  chromatic?: number;
  ripple?: boolean;
  clickRipple?: boolean;
  align?: 'left' | 'center';
}

const VERTEX_SHADER = /* glsl */ `
  attribute vec2 position;
  attribute vec2 uv;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uTexture;
  uniform float uTime;
  uniform float uAspect;
  uniform vec2 uPointer;
  uniform float uPointerActive;
  uniform float uWarpStrength;
  uniform float uWarpScale;
  uniform float uSpeed;
  uniform float uPointerInfluence;
  uniform float uPointerStrength;
  uniform float uIdleDrift;
  uniform float uRefraction;
  uniform float uChromatic;
  uniform int uLensMode;
  uniform float uRipple;
  uniform float uClickTime;
  uniform vec2 uClickOrigin;

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  vec2 warpField(vec2 uv, float t) {
    vec2 p = vec2(uv.x * uAspect, uv.y) * uWarpScale;
    float nx = noise(p + vec2(t * 0.45, -t * 0.25)) - 0.5;
    float ny = noise(p + vec2(-t * 0.35, t * 0.40) + 17.3) - 0.5;
    return vec2(nx, ny) * uWarpStrength;
  }

  vec4 sampleClamped(vec2 uv) {
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
      return vec4(0.0);
    }
    return texture2D(uTexture, uv);
  }

  void main() {
    float t = uTime * uSpeed;

    // Wandering idle lens center when pointer is inactive
    vec2 idlePos = vec2(
      0.5 + 0.34 * sin(t * 0.65),
      0.5 + 0.16 * cos(t * 0.9)
    );
    vec2 lensCenter = mix(idlePos, uPointer, uPointerActive);
    float lensEnergy = mix(uIdleDrift * 0.55, 1.0, uPointerActive);

    vec2 delta = vUv - lensCenter;
    vec2 deltaAspect = vec2(delta.x * uAspect, delta.y);
    float dist = length(deltaAspect);

    float radius = max(0.16, uPointerInfluence * 1.15);
    float falloff = smoothstep(radius, 0.0, dist);
    float curvedFalloff = pow(falloff, 1.35);
    vec2 lensOffset = vec2(0.0);

    if (falloff > 0.0001) {
      vec2 dir = dist > 0.0001 ? deltaAspect / dist : vec2(0.0);
      if (uLensMode == 0) {
        // bulge
        lensOffset = -dir * curvedFalloff * uPointerStrength * 0.34 * lensEnergy;
      } else if (uLensMode == 1) {
        // pinch
        lensOffset = dir * curvedFalloff * uPointerStrength * 0.34 * lensEnergy;
      } else {
        // swirl
        float angle = curvedFalloff * uPointerStrength * 2.1 * lensEnergy;
        float s = sin(angle);
        float c = cos(angle);
        vec2 rotated = vec2(deltaAspect.x * c - deltaAspect.y * s, deltaAspect.x * s + deltaAspect.y * c);
        lensOffset = rotated - deltaAspect;
      }

      if (uRipple > 0.5) {
        float wave = sin(dist * 28.0 - t * 5.0) * 0.011 * falloff * lensEnergy;
        lensOffset += dir * wave;
      }
      lensOffset.x /= max(0.1, uAspect);
    }

    // Click shockwave ring
    vec2 shockOffset = vec2(0.0);
    if (uClickTime > 0.0) {
      float age = uTime - uClickTime;
      if (age >= 0.0 && age < 1.1) {
        vec2 cDelta = vUv - uClickOrigin;
        vec2 cAspect = vec2(cDelta.x * uAspect, cDelta.y);
        float cDist = length(cAspect);
        float ringRadius = age * 1.25;
        float ring = exp(-pow((cDist - ringRadius) * 10.0, 2.0)) * (1.0 - age / 1.1);
        vec2 cDir = cDist > 0.0001 ? cAspect / cDist : vec2(0.0);
        shockOffset = cDir * ring * 0.025;
        shockOffset.x /= max(0.1, uAspect);
      }
    }

    vec2 baseWarp = warpField(vUv, t);
    vec2 uvMain = vUv + baseWarp + lensOffset + shockOffset;

    // Subtle glass refraction & chromatic fringe around lens/warp
    float chromaAmount = uRefraction * (0.25 + falloff * (0.75 + uChromatic * 1.8));
    vec2 chromaVec = vec2(chromaAmount / max(0.1, uAspect), chromaAmount * 0.25);

    vec4 colR = sampleClamped(uvMain + chromaVec);
    vec4 colG = sampleClamped(uvMain);
    vec4 colB = sampleClamped(uvMain - chromaVec);

    float alpha = max(colG.a, max(colR.a, colB.a) * 0.8);
    vec3 rgb = vec3(colR.r, colG.g, colB.b);

    gl_FragColor = vec4(rgb, alpha);
  }
`;

export const WarpText: React.FC<WarpTextProps> = ({
  text,
  className = '',
  fontSize = 36,
  fontWeight = 800,
  letterSpacing = 0.08,
  color = '#F4F4F5',
  accentColor,
  warpStrength = 0.028,
  warpScale = 2.0,
  speed = 0.65,
  lens = 'bulge',
  pointerInfluence = 0.85,
  pointerStrength = 0.68,
  idleDrift = 0.24,
  refraction = 0.011,
  chromatic = 0.42,
  ripple = true,
  clickRipple = true,
  align = 'left',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || reducedMotion) return;

    let disposed = false;
    let rafId = 0;
    let renderer: Renderer | null = null;

    try {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer = new Renderer({
        alpha: true,
        antialias: true,
        dpr,
        premultipliedAlpha: false,
      });

      const gl = renderer.gl;
      gl.clearColor(0, 0, 0, 0);
      gl.canvas.style.width = '100%';
      gl.canvas.style.height = '100%';
      gl.canvas.style.display = 'block';

      container.innerHTML = '';
      container.appendChild(gl.canvas);

      const camera = new Camera(gl);
      camera.position.z = 1;
      const scene = new Transform();

      // Render crisp text onto offscreen 2D canvas
      const textCanvas = document.createElement('canvas');
      const ctx = textCanvas.getContext('2d');
      if (!ctx) {
        setWebglFailed(true);
        return;
      }

      const texture = new Texture(gl, {
        generateMipmaps: false,
        minFilter: gl.LINEAR,
        magFilter: gl.LINEAR,
        wrapS: gl.CLAMP_TO_EDGE,
        wrapT: gl.CLAMP_TO_EDGE,
        premultiplyAlpha: false,
      });

      const paintTextTexture = (w: number, h: number) => {
        const texW = Math.max(2, Math.round(w * dpr));
        const texH = Math.max(2, Math.round(h * dpr));
        textCanvas.width = texW;
        textCanvas.height = texH;
        ctx.clearRect(0, 0, texW, texH);

        const scaledFont = fontSize * dpr;
        ctx.font = `${fontWeight} ${scaledFont}px Inter, ui-sans-serif, system-ui, -apple-system, sans-serif`;
        ctx.textBaseline = 'middle';

        const chars = text.split('');
        const trackingPx = scaledFont * letterSpacing;
        const widths = chars.map((ch) => ctx.measureText(ch).width);
        const totalWidth =
          widths.reduce((acc, cw) => acc + cw, 0) +
          Math.max(0, chars.length - 1) * trackingPx;

        let cursorX =
          align === 'center'
            ? Math.max(4 * dpr, (texW - totalWidth) / 2)
            : 2 * dpr;
        const centerY = texH / 2 + 1 * dpr;

        for (let i = 0; i < chars.length; i++) {
          const ch = chars[i];
          // Highlight "BREAK" in accentColor when provided for industrial two-tone brand mark
          const isBreakPart =
            accentColor &&
            text.toUpperCase() === 'SCROLLBREAK' &&
            i >= 6;
          ctx.fillStyle = isBreakPart ? accentColor : color;
          ctx.fillText(ch, cursorX, centerY);
          cursorX += widths[i] + trackingPx;
        }

        texture.image = textCanvas;
        texture.needsUpdate = true;
      };

      const lensInt = lens === 'bulge' ? 0 : lens === 'pinch' ? 1 : 2;
      const program = new Program(gl, {
        vertex: VERTEX_SHADER,
        fragment: FRAGMENT_SHADER,
        transparent: true,
        uniforms: {
          uTexture: { value: texture },
          uTime: { value: 0 },
          uAspect: { value: 4 },
          uPointer: { value: [0.5, 0.5] },
          uPointerActive: { value: 0 },
          uWarpStrength: { value: warpStrength },
          uWarpScale: { value: warpScale },
          uSpeed: { value: speed },
          uPointerInfluence: { value: pointerInfluence },
          uPointerStrength: { value: pointerStrength },
          uIdleDrift: { value: idleDrift },
          uRefraction: { value: refraction },
          uChromatic: { value: chromatic },
          uLensMode: { value: lensInt },
          uRipple: { value: ripple ? 1 : 0 },
          uClickTime: { value: -10 },
          uClickOrigin: { value: [0.5, 0.5] },
        },
      });

      const geometry = new Plane(gl, { width: 2, height: 2 });
      const mesh = new Mesh(gl, { geometry, program });
      mesh.setParent(scene);

      const updateSize = () => {
        if (!container || !renderer) return;
        const rect = container.getBoundingClientRect();
        const w = Math.max(120, Math.round(rect.width));
        const h = Math.max(24, Math.round(rect.height));
        renderer.setSize(w, h);
        program.uniforms.uAspect.value = w / h;
        paintTextTexture(w, h);
      };

      updateSize();
      const ro = new ResizeObserver(updateSize);
      ro.observe(container);

      const targetPointer = [0.5, 0.5];
      const currentPointer = [0.5, 0.5];
      let targetActive = 0;
      let currentActive = 0;
      let startTs = performance.now();

      const updatePointerFromEvent = (e: PointerEvent) => {
        const rect = container.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        targetPointer[0] = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
        targetPointer[1] = Math.min(
          1,
          Math.max(0, 1 - (e.clientY - rect.top) / rect.height),
        );
      };

      const onWindowPointerMove = (e: PointerEvent) => {
        const rect = container.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const padX = 28;
        const padY = 40;
        const insideProximity =
          e.clientX >= rect.left - padX &&
          e.clientX <= rect.right + padX &&
          e.clientY >= rect.top - padY &&
          e.clientY <= rect.bottom + padY;

        if (insideProximity) {
          targetActive = 1;
          updatePointerFromEvent(e);
        } else {
          targetActive = 0;
        }
      };
      const onPointerLeaveWindow = () => {
        targetActive = 0;
      };
      const onPointerDown = (e: PointerEvent) => {
        if (!clickRipple) return;
        updatePointerFromEvent(e);
        program.uniforms.uClickOrigin.value = [targetPointer[0], targetPointer[1]];
        program.uniforms.uClickTime.value = (performance.now() - startTs) / 1000;
      };

      window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
      document.addEventListener('pointerleave', onPointerLeaveWindow);
      container.addEventListener('pointerdown', onPointerDown);

      const tick = (now: number) => {
        if (disposed) return;
        const elapsed = (now - startTs) / 1000;
        currentPointer[0] += (targetPointer[0] - currentPointer[0]) * 0.26;
        currentPointer[1] += (targetPointer[1] - currentPointer[1]) * 0.26;
        currentActive += (targetActive - currentActive) * 0.22;

        program.uniforms.uTime.value = elapsed;
        program.uniforms.uPointer.value = [currentPointer[0], currentPointer[1]];
        program.uniforms.uPointerActive.value = currentActive;

        renderer?.render({ scene, camera });
        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);

      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        ro.disconnect();
        window.removeEventListener('pointermove', onWindowPointerMove);
        document.removeEventListener('pointerleave', onPointerLeaveWindow);
        container.removeEventListener('pointerdown', onPointerDown);
        try {
          gl.getExtension('WEBGL_LOST_CONTEXT')?.loseContext();
        } catch {
          // Ignore cleanup errors
        }
        container.innerHTML = '';
      };
    } catch {
      setWebglFailed(true);
      return undefined;
    }
  }, [
    text,
    fontSize,
    fontWeight,
    letterSpacing,
    color,
    accentColor,
    warpStrength,
    warpScale,
    speed,
    lens,
    pointerInfluence,
    pointerStrength,
    idleDrift,
    refraction,
    chromatic,
    ripple,
    clickRipple,
    align,
    reducedMotion,
  ]);

  if (reducedMotion || webglFailed) {
    const isBrand = accentColor && text.toUpperCase() === 'SCROLLBREAK';
    return (
      <div
        className={`select-none flex items-center ${
          align === 'center' ? 'justify-center' : 'justify-start'
        } ${className}`}
        style={{
          fontSize: `${fontSize}px`,
          fontWeight,
          letterSpacing: `${letterSpacing}em`,
          color,
          lineHeight: 1,
        }}
      >
        {isBrand ? (
          <span>
            SCROLL<span style={{ color: accentColor }}>BREAK</span>
          </span>
        ) : (
          <span>{text}</span>
        )}
      </div>
    );
  }

  return (
    <div className={`relative select-none ${className}`} aria-label={text}>
      <span className="sr-only">{text}</span>
      <div ref={containerRef} className="w-full h-full cursor-crosshair" />
    </div>
  );
};
