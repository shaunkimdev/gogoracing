// GOGO RACING v3.0 — Hero Car Catalog (McLaren-Style Active Aero vs. Porsche-Style Widebody)
// 100% Procedural Original 3D Geometry & Simcade Physics Profiles (MIT License)

export const PAINT_SWATCHES = [
  { id: 'papaya', name: 'Papaya Spark', hex: 0xf97316, css: '#f97316' },
  { id: 'riviera', name: 'Riviera Turquoise', hex: 0x06b6d4, css: '#06b6d4' },
  { id: 'gtsilver', name: 'GT Liquid Silver', hex: 0xcbd5e1, css: '#cbd5e1' },
  { id: 'guards', name: 'Guards Crimson', hex: 0xdc2626, css: '#dc2626' },
  { id: 'python', name: 'Python Emerald', hex: 0x10b981, css: '#10b981' },
  { id: 'miami', name: 'Miami Ultraviolet', hex: 0x8b5cf6, css: '#8b5cf6' },
  { id: 'sunburst', name: 'Racing Sunburst', hex: 0xeab308, css: '#eab308' },
  { id: 'obsidian', name: 'Stealth Carbon', hex: 0x1e293b, css: '#334155' }
];

export const CAR_CATALOG = [
  {
    id: 'mclaren-aero',
    heroBadge: 'CAR A · McLAREN STYLE',
    name: 'SOLARIS 765 AERO',
    category: 'Carbon Active-Aero Supercar',
    tagline: '초경량 카본 파이버 바디 · 브레이킹 액티브 에어로 윙 전개 · 면도날 같은 턴인 응답성',
    traitSummary: 'ACTIVE AIRBRAKE WING · HIGH DOWNFORCE · RAZOR TURN-IN',
    bodyStyle: 'mclaren',
    wheelStyle: 'gt3',
    paintColor: 0xf97316,
    secondaryColor: 0x0b0f17,
    accentColor: 0x38bdf8,
    caliperColor: 0xf97316,
    rimColor: 0x1e293b,
    interiorAccent: 0xf97316,
    physics: {
      hasActiveAero: true,
      maxSpeedMs: 86.5,          // ~311 km/h (352 km/h w/ DRS)
      nitroBonusMs: 11.5,
      accelBase: 10.1,
      brakeDecel: 15.8,          // Enhanced by active rear airbrake wing
      airbrakeBonusDecel: 2.8,   // Extra aerodynamic braking force at high speed
      reverseAccel: 6.5,
      maxReverseMs: 17.0,
      lowSpeedYaw: 1.16,         // Crisp yet smooth hairpin turn-in without snapping
      highSpeedYaw: 0.48,        // Planted, velvety high-speed coastal sweeper control
      maxLateralAccel: 35.0,     // High-downforce lateral G envelope (prevents high-speed whip)
      steeringSharpness: 4.3,
      downforceCoeff: 1.45,      // Glued to the tarmac at high speed
      rearWeightBias: 0.52,      // Neutral mid-engine carbon chassis
      cornerExitTraction: 1.06,
      grip: 0.95,
      driftFactor: 0.068,
      driftRecovery: 5.8,
      suspensionStiffness: 1.24,
      suspensionTravelMax: 0.055,
      aeroDrag: 0.00041,
      throttleRampUp: 1.85,
      brakeRampUp: 2.35,
      gearThresholds: [0, 58, 108, 160, 212, 262, 358]
    },
    audio: {
      baseFreq: 66,
      maxFreqAdd: 262,
      harmonicMult: 1.98,
      subGain: 0.28,
      turboGain: 0.088,
      crackleGain: 0.16,
      wave: 'sawtooth'
    },
    ratings: {
      speed: 96,
      accel: 93,
      handling: 99,
      downforce: 98,
      drift: 74
    }
  },
  {
    id: 'porsche-widebody',
    heroBadge: 'CAR B · PORSCHE STYLE',
    name: 'STUTTGART 992 RS',
    category: 'Rear-Biased Widebody GT',
    tagline: '클래식 와이드바디 실루엣 · 압도적 코너 탈출 트랙션 · 리어 하중 이동 파워 슬라이드',
    traitSummary: 'WIDEBODY TRACTION · REAR WEIGHT BIAS · POWER-SLIDE CONTROL',
    bodyStyle: 'porsche',
    wheelStyle: 'round',
    paintColor: 0x06b6d4,
    secondaryColor: 0x0f172a,
    accentColor: 0xfacc15,
    caliperColor: 0xfacc15,
    rimColor: 0xcbd5e1,
    interiorAccent: 0x22d3ee,
    physics: {
      hasActiveAero: false,
      maxSpeedMs: 83.8,          // ~302 km/h (341 km/h w/ DRS)
      nitroBonusMs: 11.0,
      accelBase: 10.7,           // Superior rear-engine launch & corner-exit bite
      brakeDecel: 14.3,
      airbrakeBonusDecel: 0.6,
      reverseAccel: 6.4,
      maxReverseMs: 16.5,
      lowSpeedYaw: 1.12,
      highSpeedYaw: 0.45,
      maxLateralAccel: 32.5,
      steeringSharpness: 3.8,
      downforceCoeff: 1.20,
      rearWeightBias: 0.65,      // Heavy rear weight transfer -> controlled power-slides!
      cornerExitTraction: 1.28,  // Rockets out of corners under throttle!
      grip: 0.89,
      driftFactor: 0.145,        // Forgiving, fun high-speed power-slides
      driftRecovery: 4.4,
      suspensionStiffness: 0.94, // Rich visible suspension travel, squat & roll
      suspensionTravelMax: 0.075,
      aeroDrag: 0.00044,
      throttleRampUp: 1.95,
      brakeRampUp: 2.15,
      gearThresholds: [0, 54, 102, 152, 202, 252, 345]
    },
    audio: {
      baseFreq: 54,
      maxFreqAdd: 278,
      harmonicMult: 1.503,       // Signature metallic Flat-6 fifth harmonic wail
      subGain: 0.39,
      turboGain: 0.025,
      crackleGain: 0.22,
      wave: 'sawtooth'
    },
    ratings: {
      speed: 91,
      accel: 97,
      handling: 92,
      downforce: 88,
      drift: 98
    }
  }
];

export const RIVAL_AI_PRESETS = [
  { name: 'RIVIERA 765 SPIDER', baseCarId: 'mclaren-aero', paintColor: 0xdc2626, accentColor: 0xf8fafc, speed: 65.5, lane: -3.5, startT: 0.018 },
  { name: 'MONACO 992 GT3', baseCarId: 'porsche-widebody', paintColor: 0xeab308, accentColor: 0x0f172a, speed: 63.0, lane: 3.5, startT: 0.032 },
  { name: 'MIAMI 765 LT', baseCarId: 'mclaren-aero', paintColor: 0x8b5cf6, accentColor: 0x22d3ee, speed: 60.5, lane: -2.8, startT: 0.048 },
  { name: 'AZURE 992 TURBO', baseCarId: 'porsche-widebody', paintColor: 0x10b981, accentColor: 0xfef08a, speed: 67.2, lane: 2.9, startT: 0.064 }
];

export const TRAFFIC_PRESETS = [
  { name: 'Coastal Cabriolet', paintColor: 0xf8fafc, speed: 29.0, lane: 4.8, startT: 0.16 },
  { name: 'Marina Grand Tourer', paintColor: 0x334155, speed: 32.0, lane: -4.6, startT: 0.34 },
  { name: 'Sunset Roadster', paintColor: 0xfb7185, speed: 27.5, lane: 4.9, startT: 0.56 },
  { name: 'Riviera Saloon', paintColor: 0x38bdf8, speed: 30.5, lane: -4.5, startT: 0.77 }
];

export function getCarById(id) {
  return CAR_CATALOG.find(c => c.id === id) || CAR_CATALOG[0];
}
