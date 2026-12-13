import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface PopperBlastProps {
  /** Change to any non-null/non-zero value to fire a celebratory popper blast */
  triggerKey: string | number | null;
  /** 'normal' for modal celebrations, 'grand' for booking confirmation */
  intensity?: 'normal' | 'grand';
}

type ConfettiShape = 'rect' | 'ribbon' | 'circle' | 'star';

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  color: string;
  shape: ConfettiShape;
  rotation: number;
  rotationSpeed: number;
  tilt: number;
  tiltSpeed: number;
  wobble: number;
  wobbleSpeed: number;
  gravity: number;
  drag: number;
  life: number;
  maxLife: number;
  delayMs: number;
}

const BRAND_COLORS = [
  '#00D4FF', // JOYSTIQ cyan
  '#38BDF8', // sky glow
  '#6366F1', // electric indigo
  '#E040FB', // neon magenta
  '#FBBF24', // gold trophy
  '#34D399', // confirmed emerald
  '#F472B6', // vibrant pink
  '#FFFFFF', // crisp sparkle
];

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function createCannonParticles(
  originX: number,
  originY: number,
  angleMinDeg: number,
  angleMaxDeg: number,
  speedMin: number,
  speedMax: number,
  count: number,
  delayMs: number
): ConfettiParticle[] {
  const shapes: readonly ConfettiShape[] = ['rect', 'rect', 'ribbon', 'circle', 'star'];
  const particles: ConfettiParticle[] = [];

  for (let i = 0; i < count; i++) {
    const angleRad = (randomBetween(angleMinDeg, angleMaxDeg) * Math.PI) / 180;
    const speed = randomBetween(speedMin, speedMax);
    const shape = pickRandom(shapes);
    const width =
      shape === 'ribbon'
        ? randomBetween(4, 6)
        : shape === 'circle'
          ? randomBetween(5, 8)
          : shape === 'star'
            ? randomBetween(6, 10)
            : randomBetween(7, 12);
    const height =
      shape === 'ribbon'
        ? randomBetween(14, 22)
        : shape === 'rect'
          ? randomBetween(5, 8)
          : width;

    particles.push({
      x: originX + randomBetween(-14, 14),
      y: originY + randomBetween(-10, 10),
      vx: Math.cos(angleRad) * speed,
      vy: Math.sin(angleRad) * speed,
      width,
      height,
      color: pickRandom(BRAND_COLORS),
      shape,
      rotation: randomBetween(0, Math.PI * 2),
      rotationSpeed: randomBetween(-0.16, 0.16),
      tilt: randomBetween(0, Math.PI * 2),
      tiltSpeed: randomBetween(0.08, 0.2),
      wobble: randomBetween(0, Math.PI * 2),
      wobbleSpeed: randomBetween(0.05, 0.12),
      gravity: randomBetween(0.22, 0.34),
      drag: randomBetween(0.978, 0.99),
      life: 0,
      maxLife: randomBetween(1900, 3100),
      delayMs,
    });
  }

  return particles;
}

function drawStar(ctx: CanvasRenderingContext2D, radius: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.42;
    const angle = (i * Math.PI) / 4;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

export function PopperBlast({ triggerKey, intensity = 'normal' }: PopperBlastProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (triggerKey === null || triggerKey === '' || triggerKey === 0) {
      return;
    }

    if (typeof window === 'undefined') return;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    setActive(true);
  }, [triggerKey]);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = window.innerWidth;
    let height = window.innerHeight;

    const syncSize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncSize();
    window.addEventListener('resize', syncSize);

    const isCompact = width < 640;
    const speedScale = isCompact ? 0.78 : 1;
    const isGrand = intensity === 'grand';

    // Multi-wave party popper cannons: bottom-left, bottom-right, and upper-center burst
    const particles: ConfettiParticle[] = [
      // Left popper cannon shooting up-right
      ...createCannonParticles(
        width * 0.06,
        height * 0.86,
        -80,
        -28,
        13 * speedScale,
        24 * speedScale,
        isGrand ? 58 : 40,
        0
      ),
      // Right popper cannon shooting up-left
      ...createCannonParticles(
        width * 0.94,
        height * 0.86,
        -152,
        -100,
        13 * speedScale,
        24 * speedScale,
        isGrand ? 58 : 40,
        0
      ),
      // Center-top celebratory pop right around the modal / confirmed banner
      ...createCannonParticles(
        width * 0.5,
        height * 0.28,
        -165,
        -15,
        7 * speedScale,
        16 * speedScale,
        isGrand ? 46 : 32,
        120
      ),
    ];

    if (isGrand) {
      // Second celebratory popper wave for confirmed bookings
      particles.push(
        ...createCannonParticles(
          width * 0.22,
          height * 0.65,
          -110,
          -45,
          10 * speedScale,
          19 * speedScale,
          28,
          280
        ),
        ...createCannonParticles(
          width * 0.78,
          height * 0.65,
          -135,
          -70,
          10 * speedScale,
          19 * speedScale,
          28,
          280
        )
      );
    }

    let rafId = 0;
    const startTime = performance.now();
    let prevTime = startTime;

    const frame = (now: number) => {
      const elapsedTotal = now - startTime;
      const dtMs = Math.min(now - prevTime, 34);
      prevTime = now;
      const dtScale = dtMs / 16.67;

      ctx.clearRect(0, 0, width, height);

      let aliveCount = 0;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (elapsedTotal < p.delayMs) {
          aliveCount++;
          continue;
        }

        p.life += dtMs;
        if (p.life >= p.maxLife || p.y > height + 40) {
          continue;
        }

        aliveCount++;

        p.vx *= Math.pow(p.drag, dtScale);
        p.vy = p.vy * Math.pow(p.drag, dtScale) + p.gravity * dtScale;
        p.wobble += p.wobbleSpeed * dtScale;
        p.x += (p.vx + Math.sin(p.wobble) * 0.75) * dtScale;
        p.y += p.vy * dtScale;
        p.rotation += p.rotationSpeed * dtScale;
        p.tilt += p.tiltSpeed * dtScale;

        const progress = p.life / p.maxLife;
        const alpha = progress > 0.62 ? Math.max(0, 1 - (progress - 0.62) / 0.38) : 1;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        const flipScaleY = Math.cos(p.tilt);

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.width * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'star') {
          ctx.scale(1, Math.max(0.35, Math.abs(flipScaleY)));
          drawStar(ctx, p.width * 0.55);
        } else {
          ctx.scale(1, Math.max(0.22, Math.abs(flipScaleY)));
          ctx.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
        }

        ctx.restore();
      }

      if (aliveCount > 0 && elapsedTotal < 4200) {
        rafId = window.requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, width, height);
        setActive(false);
      }
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncSize);
    };
  }, [active, intensity, triggerKey]);

  if (!active || typeof document === 'undefined') return null;

  return createPortal(
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-[120]"
    />,
    document.body
  );
}
