import React, { useEffect, useRef, useState } from 'react';

export type AmbientIntensity = 'vivid' | 'balanced' | 'restrained';

interface AmbientEnergyBackgroundProps {
  intensity?: AmbientIntensity;
  className?: string;
}

interface Particle3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  isLime: boolean;
}

const INTENSITY_CONFIG: Record<
  AmbientIntensity,
  { ribbonAlpha: number; particleAlpha: number; speed: number; glowOpacity: number }
> = {
  vivid: { ribbonAlpha: 0.45, particleAlpha: 0.65, speed: 1.0, glowOpacity: 0.17 },
  balanced: { ribbonAlpha: 0.28, particleAlpha: 0.42, speed: 0.75, glowOpacity: 0.11 },
  restrained: { ribbonAlpha: 0.14, particleAlpha: 0.22, speed: 0.45, glowOpacity: 0.06 },
};

/**
 * VOLTIX "Living Energy Field" — Lightweight 3D-projected Canvas + Volumetric Glow Background.
 * - Sits behind all UI content (z-0, pointer-events-none).
 * - Pauses when tab is hidden and falls back to static volumetric glow for prefers-reduced-motion.
 */
export const AmbientEnergyBackground: React.FC<AmbientEnergyBackgroundProps> = ({
  intensity = 'balanced',
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const cfg = INTENSITY_CONFIG[intensity];

  useEffect(() => {
    if (reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const isMobile = width < 768;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Gentle pointer-responsive parallax on desktop
    let targetPx = 0;
    let targetPy = 0;
    let currentPx = 0;
    let currentPy = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (isMobile || e.pointerType !== 'mouse') return;
      targetPx = (e.clientX / Math.max(1, width) - 0.5) * 28;
      targetPy = (e.clientY / Math.max(1, height) - 0.5) * 18;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    // Initialize bounded 3D particle field
    const particleCount = isMobile ? 22 : 44;
    const particles: Particle3D[] = Array.from({ length: particleCount }, (_, idx) => ({
      x: (Math.random() - 0.5) * width * 1.4,
      y: (Math.random() - 0.5) * height * 1.2,
      z: 120 + Math.random() * 680,
      vx: (Math.random() - 0.5) * 0.18,
      vy: (Math.random() - 0.5) * 0.12 - 0.04,
      vz: (Math.random() - 0.5) * 0.25,
      size: 1.1 + (idx % 3) * 0.6,
      isLime: idx % 3 !== 0,
    }));

    const ribbons = [
      { depth: 260, amp: 54, freq: 0.0042, phase: 0.0, yOffset: -0.1, color: '#B7F34A' },
      { depth: 380, amp: 68, freq: 0.0033, phase: 2.1, yOffset: 0.06, color: '#39D6C0' },
      { depth: 500, amp: 46, freq: 0.0051, phase: 4.2, yOffset: 0.2, color: '#B7F34A' },
    ];

    let t = 0;

    const drawFrame = () => {
      if (document.visibilityState === 'hidden') {
        rafId = requestAnimationFrame(drawFrame);
        return;
      }

      t += 0.008 * cfg.speed;
      currentPx += (targetPx - currentPx) * 0.04;
      currentPy += (targetPy - currentPy) * 0.04;

      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.52;
      const focal = 460;

      // 1. Flowing 3D energy ribbons
      for (const r of ribbons) {
        const scale = focal / (focal + r.depth);
        const parallaxX = currentPx * (1 - scale) * 1.8;
        const parallaxY = currentPy * (1 - scale) * 1.8;

        ctx.beginPath();
        const segments = isMobile ? 36 : 64;
        for (let i = 0; i <= segments; i++) {
          const u = i / segments;
          const worldX = (u - 0.5) * width * 1.35;
          const wave =
            Math.sin(worldX * r.freq + t + r.phase) * r.amp +
            Math.cos(worldX * r.freq * 0.55 - t * 0.7) * (r.amp * 0.45);
          const worldY = height * r.yOffset + wave;

          const sx = cx + worldX * scale + parallaxX;
          const sy = cy + worldY * scale + parallaxY;

          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }

        const grad = ctx.createLinearGradient(0, cy - 120, width, cy + 120);
        grad.addColorStop(0, r.color);
        grad.addColorStop(0.5, r.color);
        grad.addColorStop(1, 'rgba(8, 14, 24, 0)');

        ctx.strokeStyle = grad;
        ctx.globalAlpha = cfg.ribbonAlpha * scale;
        ctx.lineWidth = 2.4 * scale + 0.8;
        ctx.shadowColor = r.color;
        ctx.shadowBlur = 14 * scale;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // 2. Depth-projected particles
      for (const p of particles) {
        p.x += p.vx * cfg.speed;
        p.y += p.vy * cfg.speed;
        p.z += p.vz * cfg.speed;

        if (p.z < 100) p.z = 780;
        if (p.z > 800) p.z = 110;
        if (p.x < -width * 0.8) p.x = width * 0.8;
        if (p.x > width * 0.8) p.x = -width * 0.8;
        if (p.y < -height * 0.7) p.y = height * 0.7;
        if (p.y > height * 0.7) p.y = -height * 0.7;

        const scale = focal / (focal + p.z);
        const sx = cx + p.x * scale + currentPx * (1 - scale) * 1.4;
        const sy = cy + p.y * scale + currentPy * (1 - scale) * 1.4;

        if (sx < -10 || sx > width + 10 || sy < -10 || sy > height + 10) continue;

        ctx.beginPath();
        ctx.arc(sx, sy, p.size * scale + 0.4, 0, Math.PI * 2);
        ctx.fillStyle = p.isLime ? '#B7F34A' : '#39D6C0';
        ctx.globalAlpha = cfg.particleAlpha * scale;
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [reducedMotion, cfg.ribbonAlpha, cfg.particleAlpha, cfg.speed]);

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#080E18] no-print ${className}`}
    >
      {/* Subtle Volumetric Ambient Lighting */}
      <div
        className="absolute -top-24 -left-20 w-[480px] h-[480px] rounded-full blur-[120px] transition-opacity duration-500"
        style={{ background: '#B7F34A', opacity: cfg.glowOpacity * 1.15 }}
      />
      <div
        className="absolute bottom-8 left-4 w-[320px] h-[320px] rounded-full blur-[110px] transition-opacity duration-500"
        style={{ background: '#39D6C0', opacity: cfg.glowOpacity * 0.9 }}
      />
      <div
        className="absolute -bottom-48 -right-32 w-[560px] h-[560px] rounded-full blur-[140px] transition-opacity duration-500"
        style={{ background: '#39D6C0', opacity: cfg.glowOpacity * 0.9 }}
      />

      {!reducedMotion && <canvas ref={canvasRef} className="block w-full h-full" />}
    </div>
  );
};
