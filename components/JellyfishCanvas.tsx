import React, { useRef, useEffect, useCallback } from 'react';
import { JellyfishEngine } from '../utils/engine';
import { AppSettings } from '../types';

interface JellyfishCanvasProps {
  settings: AppSettings;
  onStatsUpdate: (stats: { fps: number, energy: number, message: string | null }) => void;
  feedTrigger: number;
  resetTrigger: number;
}

const JellyfishCanvas: React.FC<JellyfishCanvasProps> = ({ settings, onStatsUpdate, feedTrigger, resetTrigger }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<JellyfishEngine | null>(null);
  const requestRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const frameCountRef = useRef<number>(0);
  const lastFpsTimeRef = useRef<number>(0);
  const lastFrameTimeRef = useRef<number>(0);

  // Initialize Engine
  useEffect(() => {
    engineRef.current = new JellyfishEngine();
    engineRef.current.setColorMode(settings.colorMode);
  }, []); // Run once

  // Handle Settings Change
  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.setColorMode(settings.colorMode);
    }
    // Resolution change triggers a canvas resize handled in animate/resize listener
    if (containerRef.current && canvasRef.current) {
       handleResize();
    }
  }, [settings.colorMode, settings.resolutionScale]);

  // Handle Feed Trigger
  useEffect(() => {
    if (feedTrigger > 0 && engineRef.current) {
      engineRef.current.feed();
    }
  }, [feedTrigger]);

  // Handle Reset Trigger
  useEffect(() => {
    if (resetTrigger > 0 && engineRef.current) {
      engineRef.current.reset();
    }
  }, [resetTrigger]);

  const handleResize = useCallback(() => {
    if (containerRef.current && canvasRef.current) {
        const cw = containerRef.current.clientWidth;
        const ch = containerRef.current.clientHeight;
        
        // Apply Resolution Scale
        canvasRef.current.width = cw * settings.resolutionScale;
        canvasRef.current.height = ch * settings.resolutionScale;
    }
  }, [settings.resolutionScale]);

  // Handle Resize Event
  useEffect(() => {
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, [handleResize]);

  const animate = useCallback((time: number) => {
    if (!engineRef.current || !canvasRef.current) return;

    // FPS Limiting
    const fpsInterval = 1000 / settings.targetFps;
    const elapsed = time - lastFrameTimeRef.current;

    // If enough time hasn't passed, skip frame, unless it's the very first frame
    if (elapsed < fpsInterval && lastFrameTimeRef.current !== 0) {
        requestRef.current = requestAnimationFrame(animate);
        return;
    }

    // Adjust lastFrameTime to align with interval (prevents drift)
    lastFrameTimeRef.current = time - (elapsed % fpsInterval);

    const engine = engineRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { alpha: false }); 
    if (!ctx) return;

    // FPS Calculation (Actual render FPS)
    if (time - lastFpsTimeRef.current >= 1000) {
      const currentFps = Math.round((frameCountRef.current * 1000) / (time - lastFpsTimeRef.current));
      onStatsUpdate({ fps: currentFps, energy: engine.energy, message: engine.message });
      frameCountRef.current = 0;
      lastFpsTimeRef.current = time;
    }
    frameCountRef.current++;

    // Update Physics
    engine.update(16);

    // Render
    const w = canvas.width;
    const h = canvas.height;
    
    // Clear
    ctx.fillStyle = '#0f172a'; // matches slate-900
    ctx.fillRect(0, 0, w, h);

    const { points, colors, energy, count } = engine.getRenderData();
    
    // Logical Dimensions for scaling
    const LOGICAL_WIDTH = 400;
    const LOGICAL_HEIGHT = 400;
    
    // Scale factor to fit canvas
    const sx = w / LOGICAL_WIDTH;
    const sy = h / LOGICAL_HEIGHT;

    // Visual Settings
    const baseAlpha = 0.45;
    const alpha = Math.min(0.9, baseAlpha * (1.0 + 0.6 * energy));
    const rBase = 1;
    // Scale radius slightly by resolution scale so dots don't disappear on low res
    const r = (rBase + Math.round(Math.min(1.0, energy * 0.8))) * settings.resolutionScale;
    let brightFactor = 1.0 + 0.6 * energy;
    if (brightFactor > 2.0) brightFactor = 2.0;

    ctx.globalAlpha = alpha;

    // Render Style based on AntiAliasing setting
    const useCircles = settings.antiAliasing === 'high';
    const usePixelSnap = settings.antiAliasing === 'low';

    for (let i = 0; i < count; i++) {
        const lx = points[i * 2 + 0];
        const ly = points[i * 2 + 1];

        // Map to screen
        let x = lx * sx;
        let y = h - ly * sy;

        if (usePixelSnap) {
            x = Math.round(x);
            y = Math.round(y);
        }

        const red = Math.min(255, colors[i * 3 + 0] * brightFactor);
        const green = Math.min(255, colors[i * 3 + 1] * brightFactor);
        const blue = Math.min(255, colors[i * 3 + 2] * brightFactor);

        ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
        
        if (useCircles && r > 1.5) {
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
        } else {
             // For low/medium AA or small radius, use rects
             ctx.fillRect(x - r, y - r, r * 2, r * 2);
        }
    }

    ctx.globalAlpha = 1.0;

    requestRef.current = requestAnimationFrame(animate);
  }, [onStatsUpdate, settings]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(requestRef.current);
  }, [animate]);

  // Handle Mouse Move
  const handleMouseMove = (e: React.MouseEvent) => {
      if (!engineRef.current || !canvasRef.current) return;
      const rect = canvasRef.current.getBoundingClientRect();
      const w = canvasRef.current.width;
      const h = canvasRef.current.height;
      const scaleX = w / 400; // LOGICAL_WIDTH
      const scaleY = h / 400; // LOGICAL_HEIGHT
      
      const clientX = e.clientX - rect.left;
      const clientY = e.clientY - rect.top;

      // Because canvas width/height might be different from clientWidth/Height due to resolutionScale,
      // we need to account for that.
      // clientX is relative to the displayed size (clientWidth).
      // width is the internal resolution.
      
      // Actually simpler: we want to map clientX (0..clientWidth) to (0..400).
      // containerRef gives us the displayed size.
      if (!containerRef.current) return;
      
      const displayW = containerRef.current.clientWidth;
      const displayH = containerRef.current.clientHeight;

      // Map back to logical
      let xLogical = (clientX / displayW) * 400;
      let yLogical = (1.0 - (clientY / displayH)) * 400;

      xLogical = Math.max(0.0, Math.min(400, xLogical));
      yLogical = Math.max(0.0, Math.min(400, yLogical));

      engineRef.current.posX = xLogical;
      engineRef.current.posY = yLogical;
  };

  return (
    <div ref={containerRef} className="w-full h-full relative bg-slate-900 rounded-lg overflow-hidden shadow-inner">
        <canvas 
            ref={canvasRef} 
            className="block cursor-crosshair w-full h-full"
            style={{ width: '100%', height: '100%' }}
            onMouseMove={handleMouseMove}
        />
        {/* Grid Overlay */}
        <div className="absolute inset-0 pointer-events-none opacity-20" 
             style={{ backgroundImage: 'linear-gradient(#334155 1px, transparent 1px), linear-gradient(90deg, #334155 1px, transparent 1px)', backgroundSize: '40px 40px' }}>
        </div>
    </div>
  );
};

export default JellyfishCanvas;