import React, { useState, useCallback, useRef, useEffect } from 'react';
import { 
  Activity, 
  Settings, 
  Zap, 
  LayoutDashboard, 
  Download, 
  Menu, 
  Bell, 
  User, 
  Droplets,
  Maximize2,
  BarChart2,
  Info
} from 'lucide-react';
import JellyfishCanvas from './components/JellyfishCanvas';
import StatCard from './components/StatCard';
import { ColorMapName, AppSettings, AnalyticsDataPoint } from './types';
import { JellyfishEngine } from './utils/engine';

type ViewType = 'dashboard' | 'analytics' | 'settings';

// Default Configuration
const DEFAULT_SETTINGS: AppSettings = {
  colorMode: 'turbo',
  resolutionScale: 1.0,
  antiAliasing: 'medium',
  targetFps: 60
};

// Simple Line Chart Component
const SimpleLineChart: React.FC<{ data: number[], color: string, height?: number, max?: number }> = ({ data, color, height = 64, max }) => {
    if (data.length < 2) return <div className="h-full w-full flex items-center justify-center text-xs text-slate-300">Collecting Data...</div>;

    const width = 300; // viewBox width
    const maxValue = max || Math.max(...data, 1);
    const minValue = 0;
    const range = maxValue - minValue;
    
    const points = data.map((val, i) => {
        const x = (i / (data.length - 1)) * width;
        const y = height - ((val - minValue) / range) * height;
        return `${x},${y}`;
    }).join(' ');

    return (
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible">
            <polyline
                fill="none"
                stroke={color}
                strokeWidth="2"
                points={points}
                vectorEffect="non-scaling-stroke"
            />
        </svg>
    );
};


const App: React.FC = () => {
  // Global Settings State
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [stats, setStats] = useState<{ fps: number; energy: number; message: string | null }>({ fps: 0, energy: 0, message: null });
  const [feedTrigger, setFeedTrigger] = useState(0);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [currentView, setCurrentView] = useState<ViewType>('dashboard');

  // Analytics History
  const [analyticsHistory, setAnalyticsHistory] = useState<AnalyticsDataPoint[]>([]);
  // Keep last 60 points (e.g., 60 seconds if updated once per sec, or 60 samples)
  const MAX_HISTORY = 60; 

  // Handlers
  const handleStatsUpdate = useCallback((newStats: { fps: number; energy: number; message: string | null }) => {
    setStats(newStats);
    
    // Update history
    setAnalyticsHistory(prev => {
        const now = Date.now();
        // Add new point
        const newHistory = [...prev, { timestamp: now, fps: newStats.fps, energy: newStats.energy }];
        // Trim
        if (newHistory.length > MAX_HISTORY) return newHistory.slice(newHistory.length - MAX_HISTORY);
        return newHistory;
    });
  }, []);

  const handleFeed = () => {
    setFeedTrigger(prev => prev + 1);
  };

  const handleReset = () => {
    setResetTrigger(prev => prev + 1);
    setAnalyticsHistory([]); // Clear history on reset
    setSettings(DEFAULT_SETTINGS); // Restore default settings
  };

  const handleDownloadSnapshot = () => {
    const canvas = document.querySelector('canvas');
    if (canvas) {
      const link = document.createElement('a');
      link.download = `jellyfish_report_${Date.now()}.png`;
      link.href = canvas.toDataURL();
      link.click();
    }
  };

  // Helper for Settings
  const updateSetting = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      setSettings(prev => ({ ...prev, [key]: value }));
  };

  // Derived UI values
  const energyPercent = Math.min(100, (stats.energy / JellyfishEngine.MAX_ENERGY) * 100);
  
  const renderContent = () => {
    switch(currentView) {
      case 'analytics':
        const fpsData = analyticsHistory.map(d => d.fps);
        const energyData = analyticsHistory.map(d => d.energy);
        // Calculate averages
        const avgFps = fpsData.length ? Math.round(fpsData.reduce((a, b) => a + b, 0) / fpsData.length) : 0;
        const avgEnergy = energyData.length ? (energyData.reduce((a, b) => a + b, 0) / energyData.length).toFixed(2) : "0.00";

        return (
          <div className="p-8 space-y-8">
            <h2 className="text-2xl font-bold text-slate-800">System Analytics</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
               
               {/* Performance Chart */}
               <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col">
                  <h3 className="text-lg font-semibold mb-4 flex items-center text-slate-700">
                    <Activity className="mr-2 text-blue-500" size={20} /> Performance History
                  </h3>
                  <div className="h-64 bg-slate-50 rounded border border-slate-100 p-4 relative">
                     <SimpleLineChart data={fpsData} color="#3b82f6" height={200} max={120} />
                     <div className="absolute top-2 right-4 text-xs font-bold text-blue-500">FPS</div>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-4 text-center">
                    <div>
                      <p className="text-xs text-slate-500">Current FPS</p>
                      <p className="font-mono font-bold text-slate-700">{stats.fps}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Avg FPS</p>
                      <p className="font-mono font-bold text-slate-700">{avgFps}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Target</p>
                      <p className="font-mono font-bold text-slate-700">{settings.targetFps}</p>
                    </div>
                  </div>
               </div>

               {/* Energy Chart */}
               <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col">
                  <h3 className="text-lg font-semibold mb-4 flex items-center text-slate-700">
                    <Zap className="mr-2 text-amber-500" size={20} /> Energy Consumption
                  </h3>
                  <div className="h-64 bg-slate-50 rounded border border-slate-100 p-4 relative">
                     <SimpleLineChart data={energyData} color="#f59e0b" height={200} max={3.5} />
                     <div className="absolute top-2 right-4 text-xs font-bold text-amber-500">Energy (J)</div>
                  </div>
                  <div className="mt-4 flex justify-between px-8">
                     <div className="text-center">
                         <p className="text-xs text-slate-500">Current Level</p>
                         <p className="font-mono font-bold text-slate-700">{stats.energy.toFixed(2)}</p>
                     </div>
                     <div className="text-center">
                         <p className="text-xs text-slate-500">Avg Level</p>
                         <p className="font-mono font-bold text-slate-700">{avgEnergy}</p>
                     </div>
                  </div>
               </div>
            </div>

            <div className="bg-blue-50 p-6 rounded-xl border border-blue-100 flex items-start">
              <Info className="text-blue-500 mt-1 mr-4 flex-shrink-0" />
              <div>
                <h4 className="font-semibold text-blue-800">Simulation Metrics</h4>
                <p className="text-blue-600 text-sm mt-1">
                  The system is running 7,601 active particle nodes. Real-time monitoring enabled. 
                  Data is sampled every frame update.
                </p>
              </div>
            </div>
          </div>
        );

      case 'settings':
        return (
          <div className="p-8 space-y-8 max-w-4xl">
            <h2 className="text-2xl font-bold text-slate-800">Settings & Configuration</h2>
            
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-slate-100">
                 <h3 className="text-lg font-semibold text-slate-800">Visual Parameters</h3>
                 <p className="text-sm text-slate-500">Adjust the rendering pipeline settings.</p>
              </div>
              <div className="p-6 space-y-6">
                 <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Color Palette Mode</label>
                    <div className="flex flex-wrap gap-3">
                        {['turbo', 'sunset', 'ocean', 'rainbow'].map((mode) => (
                          <button
                            key={mode}
                            onClick={() => updateSetting('colorMode', mode as ColorMapName)}
                            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all capitalize border ${
                              settings.colorMode === mode 
                              ? 'bg-blue-600 text-white border-blue-600 shadow-md' 
                              : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                            }`}
                          >
                            {mode}
                          </button>
                        ))}
                    </div>
                 </div>
                 
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                       <label className="block text-sm font-medium text-slate-700 mb-2">Resolution Scale</label>
                       <select 
                            value={settings.resolutionScale}
                            onChange={(e) => updateSetting('resolutionScale', parseFloat(e.target.value))}
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
                        >
                          <option value={1.0}>100% (Native)</option>
                          <option value={0.75}>75% (Performance)</option>
                          <option value={0.5}>50% (Eco)</option>
                       </select>
                    </div>
                    <div>
                       <label className="block text-sm font-medium text-slate-700 mb-2">Render Quality (Anti-Aliasing)</label>
                       <select 
                            value={settings.antiAliasing}
                            onChange={(e) => updateSetting('antiAliasing', e.target.value as any)}
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"
                        >
                          <option value="high">High (Circles)</option>
                          <option value="medium">Medium (Sub-pixels)</option>
                          <option value="low">Low (Snapped Pixels)</option>
                       </select>
                    </div>
                    <div>
                       <label className="block text-sm font-medium text-slate-700 mb-2">Target Frame Rate</label>
                       <div className="flex bg-slate-100 rounded-lg p-1">
                           {[30, 60, 120].map(fps => (
                               <button
                                key={fps}
                                onClick={() => updateSetting('targetFps', fps)}
                                className={`flex-1 py-1 text-sm font-medium rounded ${
                                    settings.targetFps === fps 
                                    ? 'bg-white text-blue-600 shadow-sm' 
                                    : 'text-slate-500 hover:text-slate-700'
                                }`}
                               >
                                   {fps} FPS
                               </button>
                           ))}
                       </div>
                    </div>
                 </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-slate-100">
                 <h3 className="text-lg font-semibold text-slate-800">System Management</h3>
              </div>
              <div className="p-6 flex items-center justify-between">
                 <div>
                    <p className="font-medium text-slate-900">Restore Defaults</p>
                    <p className="text-sm text-slate-500">Reset all visual settings and restart simulation.</p>
                 </div>
                 <button 
                    onClick={handleReset}
                    className="px-4 py-2 border border-red-200 text-red-600 hover:bg-red-50 rounded-lg transition-colors text-sm font-medium"
                 >
                    Reset Everything
                 </button>
              </div>
            </div>
          </div>
        );

      case 'dashboard':
      default:
        return (
          <div className="p-8">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
             <StatCard 
               label="System Load (FPS)" 
               value={stats.fps} 
               subValue={`Target: ${settings.targetFps} FPS`} 
               icon={Activity} 
               color="blue"
             />
             <StatCard 
               label="Kinetic Energy" 
               value={`${stats.energy.toFixed(2)} J`} 
               subValue={`${energyPercent.toFixed(0)}% Capacity`} 
               icon={Zap} 
               color={stats.energy > 2.5 ? "green" : "amber"}
             />
             <StatCard 
               label="Particle Count" 
               value="7,601" 
               subValue="Active Nodes" 
               icon={Droplets} 
               color="purple"
             />
             <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between">
               <div className="flex justify-between items-start">
                  <div>
                    <p className="text-sm font-medium text-slate-500 mb-1">Status</p>
                    <h3 className="text-xl font-bold text-slate-900">
                      {stats.energy >= JellyfishEngine.MAX_ENERGY - 0.1 ? "Saturated" : "Operational"}
                    </h3>
                  </div>
                  <div className={`w-3 h-3 rounded-full mt-2 ${stats.energy >= JellyfishEngine.MAX_ENERGY - 0.1 ? 'bg-red-500 animate-pulse' : 'bg-emerald-500'}`}></div>
               </div>
               <div className="mt-4 w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                 <div 
                   className={`h-full transition-all duration-500 ${stats.energy > 2.5 ? 'bg-emerald-500' : 'bg-blue-500'}`} 
                   style={{ width: `${energyPercent}%` }}
                 ></div>
               </div>
             </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 h-[600px]">
            {/* Simulation Viewport */}
            <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col overflow-hidden relative">
              <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50 z-10 relative">
                <h3 className="font-semibold text-slate-700 flex items-center">
                  <Maximize2 size={16} className="mr-2 text-slate-400" />
                  Live Viewport
                </h3>
                <div className="flex space-x-2">
                   <span className="px-2 py-1 bg-slate-200 text-slate-600 text-xs rounded font-mono">
                       {settings.resolutionScale * 100}% Res
                   </span>
                   <span className="px-2 py-1 bg-slate-200 text-slate-600 text-xs rounded font-mono">Real-time</span>
                </div>
              </div>
              <div className="flex-1 relative p-1 bg-slate-100 z-0">
                <JellyfishCanvas 
                   settings={settings}
                   onStatsUpdate={handleStatsUpdate} 
                   feedTrigger={feedTrigger}
                   resetTrigger={resetTrigger}
                />
                
                {/* Overlay Message */}
                {stats.message && (
                   <div className="absolute top-6 left-1/2 transform -translate-x-1/2 bg-slate-800/90 text-white px-6 py-3 rounded-lg shadow-xl text-base font-medium backdrop-blur-sm animate-bounce border border-slate-700">
                      {stats.message}
                   </div>
                )}
              </div>
            </div>

            {/* Control Panel */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col">
              <div className="p-5 border-b border-slate-200">
                 <h3 className="font-bold text-slate-800 text-lg">Control Center</h3>
                 <p className="text-slate-500 text-sm mt-1">Manage simulation parameters</p>
              </div>
              
              <div className="p-6 space-y-8 flex-1">
                
                {/* Actions */}
                <div className="space-y-4">
                  <label className="text-sm font-semibold text-slate-700 uppercase tracking-wider block">Actions</label>
                  <button 
                    onClick={handleFeed}
                    disabled={!!stats.message}
                    className={`w-full py-3 px-4 rounded-lg shadow-sm transition-all flex items-center justify-center font-medium group ${
                        stats.message 
                        ? 'bg-slate-200 text-slate-400 cursor-not-allowed' 
                        : 'bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white'
                    }`}
                  >
                    <Zap className={`mr-2 transition-colors ${!stats.message && 'group-hover:text-yellow-300'}`} size={18} />
                    {stats.message ? 'Max Capacity' : 'Inject Energy'}
                  </button>
                  <button 
                    onClick={handleDownloadSnapshot}
                    className="w-full py-3 px-4 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg shadow-sm transition-all flex items-center justify-center font-medium"
                  >
                    <Download className="mr-2 text-slate-500" size={18} />
                    Export Report
                  </button>
                </div>

                {/* Configuration */}
                <div className="space-y-4">
                  <label className="text-sm font-semibold text-slate-700 uppercase tracking-wider block">Visualization Mode</label>
                  <div className="grid grid-cols-2 gap-3">
                    {['turbo', 'sunset', 'ocean', 'rainbow'].map((mode) => (
                      <button
                        key={mode}
                        onClick={() => updateSetting('colorMode', mode as ColorMapName)}
                        className={`py-2 px-3 rounded-md text-sm font-medium transition-all capitalize border ${
                          settings.colorMode === mode 
                          ? 'bg-slate-800 text-white border-slate-800 ring-2 ring-slate-300 ring-offset-1' 
                          : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-6 border-t border-slate-100">
                  <div className="flex justify-between items-center text-xs text-slate-400">
                     <span>Client v2.5.1</span>
                     <span className="flex items-center"><div className="w-2 h-2 bg-green-500 rounded-full mr-1"></div> Connected</span>
                  </div>
                </div>

              </div>
            </div>
          </div>
          </div>
        );
    }
  };
  
  return (
    <div className="flex h-screen bg-slate-50 font-sans">
      {/* Sidebar */}
      <aside 
        className={`${sidebarOpen ? 'w-64' : 'w-20'} bg-slate-900 text-white flex-shrink-0 transition-all duration-300 ease-in-out flex flex-col`}
      >
        <div className="h-16 flex items-center justify-center border-b border-slate-800 cursor-pointer" onClick={() => setCurrentView('dashboard')}>
          <Droplets className="text-blue-400" size={28} />
          {sidebarOpen && <span className="ml-3 font-bold text-lg tracking-wide">OceanVis<span className="text-blue-400">Ent</span></span>}
        </div>

        <nav className="flex-1 py-6 space-y-2 px-3">
          <NavItem 
            icon={LayoutDashboard} 
            label="Dashboard" 
            active={currentView === 'dashboard'} 
            isOpen={sidebarOpen} 
            onClick={() => setCurrentView('dashboard')} 
          />
          <NavItem 
            icon={BarChart2} 
            label="Analytics" 
            active={currentView === 'analytics'} 
            isOpen={sidebarOpen} 
            onClick={() => setCurrentView('analytics')} 
          />
          <NavItem 
            icon={Settings} 
            label="Settings" 
            active={currentView === 'settings'} 
            isOpen={sidebarOpen} 
            onClick={() => setCurrentView('settings')} 
          />
        </nav>

        <div className="p-4 border-t border-slate-800">
          <button 
             onClick={() => setSidebarOpen(!sidebarOpen)}
             className="w-full flex items-center justify-center p-2 rounded-lg hover:bg-slate-800 transition-colors text-slate-400 hover:text-white"
          >
             <Menu size={20} />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        
        {/* Header */}
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-8 shadow-sm z-10 flex-shrink-0">
          <h1 className="text-xl font-semibold text-slate-800">Jellyfish Dynamics Simulator</h1>
          <div className="flex items-center space-x-6">
            <button className="text-slate-400 hover:text-slate-600 transition-colors relative">
              <Bell size={20} />
              {stats.message && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white"></span>
              )}
            </button>
            <div className="flex items-center space-x-3 pl-6 border-l border-slate-200">
               <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-slate-500">
                 <User size={16} />
               </div>
               <span className="text-sm font-medium text-slate-700">Admin User</span>
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 overflow-auto">
          {renderContent()}
        </main>
      </div>
    </div>
  );
};

// Subcomponent for NavItem to keep things clean
const NavItem: React.FC<{ icon: any, label: string, active?: boolean, isOpen: boolean, onClick: () => void }> = ({ icon: Icon, label, active, isOpen, onClick }) => (
  <button 
    onClick={onClick}
    className={`w-full flex items-center px-4 py-3 mb-1 rounded-lg transition-colors ${
      active 
      ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/20' 
      : 'text-slate-400 hover:bg-slate-800 hover:text-white'
    }`}
  >
    <Icon size={20} className={active ? 'text-white' : 'text-slate-400'} />
    {isOpen && <span className="ml-3 font-medium text-sm">{label}</span>}
  </button>
);

export default App;