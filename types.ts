export type ColorMapName = 'turbo' | 'sunset' | 'ocean' | 'rainbow';

export interface SimulationStats {
  fps: number;
  energy: number;
  maxEnergy: number;
  particleCount: number;
  resolution: string;
  message: string | null;
}

export interface SimState {
    energy: number;
    colorMode: ColorMapName;
    message: string | null;
}

export interface AppSettings {
  colorMode: ColorMapName;
  resolutionScale: number; // 0.5, 0.75, 1.0
  antiAliasing: 'high' | 'medium' | 'low'; // Maps to render style
  targetFps: number; // 30, 60, 120 (max)
}

export interface AnalyticsDataPoint {
  timestamp: number;
  fps: number;
  energy: number;
}