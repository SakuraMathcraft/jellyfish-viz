import { ColorMapName } from '../types';
import { makeGradient, RGB } from './colorMaps';

export class JellyfishEngine {
  // Constants
  private static readonly LOGICAL_WIDTH = 400;
  private static readonly LOGICAL_HEIGHT = 400;
  private static readonly N_COLORS = 256;
  public static readonly MAX_ENERGY = 3.0;

  // State
  public nPoints: number;
  private mi: number[];
  private nSeg: number;

  private k: Float64Array;
  private e: Float64Array;
  private d: Float64Array;

  private bXY: Float64Array; // Stored as [x0, y0, x1, y1...] flattened
  private XY: Float64Array;  // Stored as [x0, y0, x1, y1...] flattened

  private baseT: Float64Array; // [tx0, ty0...]
  private baseM: Float64Array; // [mx0, my0...]
  private baseM0: Float64Array;
  private baseD: Float64Array;
  private theta: Float64Array;

  private yForColor: Float64Array;
  private scalarBase: Float64Array;
  private colorMap: RGB[] = [];
  
  // Current Simulation State
  public pointColors: Uint8ClampedArray; // [r, g, b, r, g, b...]
  public posX = 200.0;
  public posY = 300.0;
  public t = 0.0;
  public energy = 0.0;

  // Message State
  public message: string | null = null;
  private messageTimer: number = 0;

  constructor() {
    const iStart = 12 * 200; // 2400
    const iEnd = 10000;
    this.nPoints = iEnd - iStart + 1; // 7601

    // Arrays
    this.k = new Float64Array(this.nPoints);
    this.e = new Float64Array(this.nPoints);
    this.d = new Float64Array(this.nPoints);
    this.bXY = new Float64Array(this.nPoints * 2);
    this.XY = new Float64Array(this.nPoints * 2);
    this.pointColors = new Uint8ClampedArray(this.nPoints * 3);
    this.yForColor = new Float64Array(this.nPoints);
    this.scalarBase = new Float64Array(this.nPoints);

    // Initialization Loop
    let minY = Infinity;
    let maxY = -Infinity;

    for (let idx = 0; idx < this.nPoints; idx++) {
      const iv = iStart + idx;
      const kv = 5.0 * Math.cos((iv % 200) / 14.0) * Math.cos(iv / 1290.0);
      const ev = iv / 344.0 - 13.0;
      const dv = (kv * kv + ev * ev) / 59.0 + 4.0;

      this.k[idx] = kv;
      this.e[idx] = ev;
      this.d[idx] = dv;

      // Color prep
      const yVal = iv / 345.0;
      this.yForColor[idx] = yVal;
      if (yVal < minY) minY = yVal;
      if (yVal > maxY) maxY = yVal;
    }

    const rangeY = maxY - minY < 1e-9 ? 1.0 : maxY - minY;
    for (let idx = 0; idx < this.nPoints; idx++) {
      const s = (this.yForColor[idx] - minY) / rangeY;
      this.scalarBase[idx] = Math.max(0.0, Math.min(1.0, s));
    }

    // Initialize Base Shape
    this.updateBaseShape(0.0);

    // Construct Segments (mi)
    const miList: number[] = [12 * 200 + 1];
    for (let val = 30 * 200 + 1; val <= 10000 + 1; val += 200) {
      miList.push(val);
    }
    // Convert to relative 0-based indices for our subset array
    this.mi = miList.map(val => (val - 12 * 200) - 1);
    this.nSeg = this.mi.length;

    // Segment Arrays
    this.baseT = new Float64Array(this.nSeg * 2);
    this.baseM = new Float64Array(this.nSeg * 2);
    this.baseM0 = new Float64Array(this.nSeg * 2);
    this.baseD = new Float64Array(this.nSeg - 1);
    this.theta = new Float64Array(this.nSeg);

    // Init Segments
    for (let s = 0; s < this.nSeg; s++) {
      this.baseT[s * 2 + 0] = 0.0;
      this.baseT[s * 2 + 1] = 1.0;
    }

    let meanX = 0.0;
    for (let idx = 0; idx < this.nPoints; idx++) {
      meanX += this.XY[idx * 2 + 0];
    }
    meanX /= this.nPoints;

    for (let s = 0; s < this.nSeg; s++) {
      this.baseM[s * 2 + 0] = meanX;
      this.baseM[s * 2 + 1] = 0.0;
    }

    // Find Max Y in segments
    for (let s = 0; s < this.nSeg - 1; s++) {
      const start = this.mi[s];
      const end = this.mi[s + 1];
      let segMaxY = -Infinity;
      for (let idx = start; idx < end; idx++) {
        const yVal = this.XY[idx * 2 + 1];
        if (yVal > segMaxY) segMaxY = yVal;
      }
      this.baseM[s * 2 + 1] = segMaxY;
    }

    // Special case for baseM[0][1]
    let maxAllY = -Infinity;
    for (let idx = 0; idx < this.nPoints; idx++) {
       const yVal = this.XY[idx * 2 + 1];
       if (yVal > maxAllY) maxAllY = yVal;
    }
    let maxSeg2 = -Infinity;
    const s2start = this.mi[1];
    const s2end = this.mi[2];
    for(let idx = s2start; idx < s2end; idx++) {
         const yVal = this.XY[idx * 2 + 1];
         if (yVal > maxSeg2) maxSeg2 = yVal;
    }
    this.baseM[0 * 2 + 1] = 0.1 * maxAllY + 0.9 * maxSeg2;

    // Copy to M0
    for(let i=0; i<this.nSeg * 2; i++) {
        this.baseM0[i] = this.baseM[i];
    }

    // BaseD
    for (let s = 0; s < this.nSeg - 1; s++) {
        this.baseD[s] = this.baseM[(s+1)*2 + 1] - this.baseM[s*2 + 1];
    }

    // Initial Colors
    this.setColorMode('turbo');
  }

  public reset() {
    this.t = 0.0;
    this.energy = 0.0;
    this.message = null;
    this.messageTimer = 0;
    this.posX = 200.0;
    this.posY = 300.0;
    this.updateBaseShape(0.0);
    // Reset position logic if needed, currently pos is set by mouse, but we can reset the head physics
    // Re-initialize baseM from baseM0
    for(let i=0; i<this.nSeg * 2; i++) {
        this.baseM[i] = this.baseM0[i];
    }
    // Re-initialize baseT
    for (let s = 0; s < this.nSeg; s++) {
      this.baseT[s * 2 + 0] = 0.0;
      this.baseT[s * 2 + 1] = 1.0;
    }
    this.updateColors(0);
  }

  public setColorMode(mode: ColorMapName) {
    this.colorMap = makeGradient(mode, JellyfishEngine.N_COLORS);
    this.updateColors(this.t);
  }

  public feed() {
    // If we are already full or near full, trigger the message
    if (this.energy >= JellyfishEngine.MAX_ENERGY - 0.5) {
        this.energy = JellyfishEngine.MAX_ENERGY;
        this.message = "The jellyfish is full!";
        this.messageTimer = 120; // Show for ~2 seconds at 60fps
    } else {
        this.energy = Math.min(this.energy + 0.8, JellyfishEngine.MAX_ENERGY);
        this.message = null;
        this.messageTimer = 0;
    }
  }

  public update(dt: number) {
    // Slowed down t increment for 60FPS: PI/20 instead of PI/10
    this.t += Math.PI / 20.0; 

    this.updateBaseShape(this.t);

    // Direction Calculation
    let dirX = this.posX - this.baseM[0];
    let dirY = this.posY - this.baseM[1];
    const normDir = Math.hypot(dirX, dirY);
    if (normDir > 1e-9) {
        dirX /= normDir;
        dirY /= normDir;
    } else {
        dirX = 0.0;
        dirY = 1.0;
    }

    // New BaseT calculation
    const newBaseT = new Float64Array(this.nSeg * 2);
    for (let s = 0; s < this.nSeg; s++) {
        let nx: number, ny: number;
        if (s === 0) {
            nx = (this.baseT[0] + dirX) / 2.0;
            ny = (this.baseT[1] + dirY) / 2.0;
        } else {
            nx = (this.baseT[s*2+0] + this.baseT[(s-1)*2+0]) / 2.0;
            ny = (this.baseT[s*2+1] + this.baseT[(s-1)*2+1]) / 2.0;
        }
        newBaseT[s*2+0] = nx;
        newBaseT[s*2+1] = ny;
    }

    // Normalize and Update BaseT
    for (let s = 0; s < this.nSeg; s++) {
        let n = Math.hypot(newBaseT[s*2+0], newBaseT[s*2+1]);
        if (n > 1e-9) {
            newBaseT[s*2+0] /= n;
            newBaseT[s*2+1] /= n;
        } else {
            newBaseT[s*2+0] = 0.0;
            newBaseT[s*2+1] = 1.0;
        }
        this.baseT[s*2+0] = newBaseT[s*2+0];
        this.baseT[s*2+1] = newBaseT[s*2+1];
        
        // Theta
        this.theta[s] = Math.atan2(this.baseT[s*2+1], this.baseT[s*2+0]) - Math.PI / 2.0;
    }

    // Move Head (BaseM[0])
    this.baseM[0] += (this.posX - this.baseM[0]) / 30.0;
    this.baseM[1] += (this.posY - this.baseM[1]) / 30.0;

    // Propagate Movement
    let cumX = 0.0;
    let cumY = 0.0;
    for(let s=1; s < this.nSeg; s++) {
        cumX += this.baseD[s-1] * this.baseT[s*2+0];
        cumY += this.baseD[s-1] * this.baseT[s*2+1];
        this.baseM[s*2+0] = this.baseM[0] + cumX;
        this.baseM[s*2+1] = this.baseM[1] + cumY;
    }

    // Deform Points
    for(let s=0; s < this.nSeg - 1; s++) {
        const start = this.mi[s];
        const end = this.mi[s+1];
        
        const cx0 = this.baseM0[s*2+0];
        const cy0 = this.baseM0[s*2+1];
        const cx = this.baseM[s*2+0];
        const cy = this.baseM[s*2+1];

        const th = this.theta[s];
        const cosT = Math.cos(th);
        const sinT = Math.sin(th);

        for(let idx = start; idx < end; idx++) {
            const x0 = this.bXY[idx*2+0] - cx0;
            const y0 = this.bXY[idx*2+1] - cy0;

            const xr = x0 * cosT - y0 * sinT;
            const yr = x0 * sinT + y0 * cosT;

            this.XY[idx*2+0] = xr + cx;
            this.XY[idx*2+1] = yr + cy;
        }
    }

    this.updateColors(this.t);
    
    // Slowed down decay (0.99) so it's possible to fill up the bar at 60FPS
    this.energy *= 0.99;

    // Handle Message Timer
    if (this.messageTimer > 0) {
        this.messageTimer--;
        if (this.messageTimer <= 0) {
            this.message = null;
        }
    }
  }

  private updateBaseShape(tVal: number) {
    for (let idx = 0; idx < this.nPoints; idx++) {
      const kv = this.k[idx];
      const ev = this.e[idx];
      const dv = this.d[idx];

      const x = 200.0
              - 3.0 * Math.sin(Math.atan2(kv, ev) * ev)
              + kv * (3.0 + 4.0 / dv * Math.sin(dv * dv - tVal * 2.0));
      const y = 400.0 - (dv / 2.0 + ev / 99.0) * 80.0;
      
      this.bXY[idx * 2 + 0] = x;
      this.bXY[idx * 2 + 1] = y;
    }
    if (tVal === 0) {
        for(let i=0; i<this.nPoints * 2; i++) this.XY[i] = this.bXY[i];
    }
  }

  private updateColors(tVal: number) {
    const N = JellyfishEngine.N_COLORS;
    for (let idx = 0; idx < this.nPoints; idx++) {
      let scalar = this.scalarBase[idx] + 0.15 * Math.sin(tVal + this.yForColor[idx] / 5.0);
      scalar = Math.max(0.0, Math.min(1.0, scalar));
      
      let ci = Math.round(scalar * (N - 1));
      if (ci < 0) ci = 0;
      if (ci >= N) ci = N - 1;
      
      const c = this.colorMap[ci];
      this.pointColors[idx * 3 + 0] = c.r;
      this.pointColors[idx * 3 + 1] = c.g;
      this.pointColors[idx * 3 + 2] = c.b;
    }
  }

  public getRenderData() {
      return {
          points: this.XY,
          colors: this.pointColors,
          energy: this.energy,
          count: this.nPoints,
          message: this.message
      };
  }
}