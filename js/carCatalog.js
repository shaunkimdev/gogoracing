// 100% Original Procedural Motorsport Vehicle Catalog (MIT License — Commercial-Use Safe)
// Each car features a unique 3D aerodynamic silhouette, custom 1st-person cockpit & wheel,
// distinct handling physics, smooth torque/braking curves, and engine acoustic profile.

export const CAR_CATALOG = [
  {
    id: 'valkyrie-gt3',
    name: 'VALKYRIE GT3',
    category: 'GT3 레이스카',
    tagline: '정교한 밸런스와 안정적인 고속 코너링의 정석',
    bodyStyle: 'gt3',
    wheelStyle: 'gt3',
    paintColor: 0xb91c1c,      // Deep Rosso Metallic
    secondaryColor: 0x111827,  // Exposed Carbon
    accentColor: 0xf8fafc,     // Racing White pinstripe
    caliperColor: 0xeab308,    // Gold ceramic calipers
    rimColor: 0x1e293b,        // Satin Gunmetal
    interiorAccent: 0xef4444,
    // Smooth, realistic physics parameters
    physics: {
      maxSpeedMs: 82.5,        // ~297 km/h
      nitroBonusMs: 11.5,      // ~338 km/h with DRS
      accelBase: 14.8,         // Smooth 0-100 in ~3.1s
      brakeDecel: 24.5,        // Smooth progressive GT3 carbon brakes
      lowSpeedYaw: 1.02,       // Controllable apex turn-in (rad/s)
      highSpeedYaw: 0.44,      // Calm, steady at 280+ km/h
      grip: 0.92,
      driftFactor: 0.09,
      aeroDrag: 0.00052,
      throttleRampUp: 2.3,     // Smooth pedal ramp (0->1 in ~0.43s)
      brakeRampUp: 2.8,        // Smooth hydraulic brake build (~0.35s)
      gearThresholds: [0, 58, 108, 158, 208, 255, 355]
    },
    audio: {
      baseFreq: 52,
      maxFreqAdd: 215,
      harmonicMult: 1.505,
      subGain: 0.36,
      turboGain: 0.04,
      wave: 'sawtooth'
    },
    ratings: { speed: 84, accel: 85, handling: 88, braking: 88, drift: 70 }
  },
  {
    id: 'aether-hyperion',
    name: 'AETHER HYPERION',
    category: '하이퍼카',
    tagline: '압도적 최고속도와 극한의 에어로 직진 성능',
    bodyStyle: 'hypercar',
    wheelStyle: 'hypercar',
    paintColor: 0xcbd5e1,      // Liquid Titanium Silver
    secondaryColor: 0x0f172a,  // Gloss Carbon
    accentColor: 0x38bdf8,     // Electric Cyan aero trim
    caliperColor: 0x06b6d4,    // Cyan calipers
    rimColor: 0xe2e8f0,        // Machined Forged Alloy
    interiorAccent: 0x38bdf8,
    physics: {
      maxSpeedMs: 93.0,        // ~335 km/h
      nitroBonusMs: 13.0,      // ~380 km/h with DRS
      accelBase: 16.5,         // Blistering 0-100 in ~2.7s
      brakeDecel: 23.5,
      lowSpeedYaw: 0.96,
      highSpeedYaw: 0.40,      // Ultra-composed at 320+ km/h
      grip: 0.89,
      driftFactor: 0.08,
      aeroDrag: 0.00044,
      throttleRampUp: 2.15,
      brakeRampUp: 2.6,
      gearThresholds: [0, 66, 122, 178, 234, 288, 395]
    },
    audio: {
      baseFreq: 64,
      maxFreqAdd: 255,
      harmonicMult: 2.0,       // Screaming V12 octave
      subGain: 0.28,
      turboGain: 0.06,
      wave: 'sawtooth'
    },
    ratings: { speed: 99, accel: 96, handling: 82, braking: 84, drift: 65 }
  },
  {
    id: 'kurogane-rspec',
    name: 'KUROGANE R-SPEC',
    category: 'JDM 터보 쿠페',
    tagline: '경쾌한 핸들링과 매끄러운 코너 드리프트의 재미',
    bodyStyle: 'jdm',
    wheelStyle: 'round',
    paintColor: 0x1d4ed8,      // Midnight Bayside Metallic Blue
    secondaryColor: 0x111827,  // Carbon splitter & wing
    accentColor: 0xfacc15,     // Gold trim
    caliperColor: 0xef4444,    // Red calipers
    rimColor: 0xb45309,        // Anodized Bronze rims
    interiorAccent: 0xfacc15,
    physics: {
      maxSpeedMs: 78.5,        // ~283 km/h
      nitroBonusMs: 12.5,
      accelBase: 14.2,
      brakeDecel: 23.0,
      lowSpeedYaw: 1.12,       // Agile street-track turn-in
      highSpeedYaw: 0.48,
      grip: 0.84,
      driftFactor: 0.16,       // Smooth controllable power-slide
      aeroDrag: 0.00056,
      throttleRampUp: 2.5,
      brakeRampUp: 2.9,
      gearThresholds: [0, 54, 100, 146, 194, 240, 340]
    },
    audio: {
      baseFreq: 48,
      maxFreqAdd: 195,
      harmonicMult: 1.5,       // Inline-6 turbo purr
      subGain: 0.34,
      turboGain: 0.095,        // Pronounced turbo spool!
      wave: 'sawtooth'
    },
    ratings: { speed: 78, accel: 82, handling: 91, braking: 83, drift: 96 }
  },
  {
    id: 'apex-formula-x',
    name: 'APEX FORMULA X',
    category: '프로토타입 레이서',
    tagline: '레일 위를 달리는 듯한 다운포스와 최강 브레이킹',
    bodyStyle: 'prototype',
    wheelStyle: 'yoke',
    paintColor: 0x18181b,      // Matte Stealth Carbon
    secondaryColor: 0x09090b,
    accentColor: 0xf97316,     // Papaya Motorsport Orange
    caliperColor: 0xf97316,
    rimColor: 0x27272a,
    interiorAccent: 0xf97316,
    physics: {
      maxSpeedMs: 86.5,        // ~311 km/h
      nitroBonusMs: 12.0,
      accelBase: 16.0,
      brakeDecel: 29.0,        // Prototype carbon-carbon brakes
      lowSpeedYaw: 1.15,
      highSpeedYaw: 0.52,      // High-speed aero downforce stability
      grip: 0.98,
      driftFactor: 0.04,       // Pure planted grip
      aeroDrag: 0.00050,
      throttleRampUp: 2.35,
      brakeRampUp: 3.1,
      gearThresholds: [0, 62, 114, 166, 218, 268, 365]
    },
    audio: {
      baseFreq: 72,
      maxFreqAdd: 280,
      harmonicMult: 1.66,      // High-rev hybrid prototype scream
      subGain: 0.22,
      turboGain: 0.08,
      wave: 'sawtooth'
    },
    ratings: { speed: 90, accel: 93, handling: 99, braking: 99, drift: 55 }
  },
  {
    id: 'titan-v8-muscle',
    name: 'TITAN V8 GT',
    category: '슈퍼차저 머슬 GT',
    tagline: '묵직한 V8 토크와 안정감 있는 크루징 주행감',
    bodyStyle: 'muscle',
    wheelStyle: 'muscle',
    paintColor: 0x14532d,      // British Racing Emerald Metallic
    secondaryColor: 0x0f172a,
    accentColor: 0xd6c7a1,     // Champagne twin racing stripes
    caliperColor: 0xdc2626,
    rimColor: 0x94a3b8,        // Brushed Alloy
    interiorAccent: 0x34d399,
    physics: {
      maxSpeedMs: 80.5,        // ~290 km/h
      nitroBonusMs: 11.0,
      accelBase: 15.2,         // Strong low-end V8 pull
      brakeDecel: 21.5,        // Weighty, smooth braking
      lowSpeedYaw: 0.92,       // Relaxed, forgiving steering
      highSpeedYaw: 0.39,
      grip: 0.85,
      driftFactor: 0.14,
      aeroDrag: 0.00058,
      throttleRampUp: 1.95,    // Heavy, silky throttle roll-on
      brakeRampUp: 2.4,
      gearThresholds: [0, 56, 104, 152, 200, 248, 345]
    },
    audio: {
      baseFreq: 36,            // Deep V8 rumble!
      maxFreqAdd: 145,
      harmonicMult: 1.33,
      subGain: 0.56,
      turboGain: 0.055,        // Supercharger whine
      wave: 'sawtooth'
    },
    ratings: { speed: 82, accel: 88, handling: 76, braking: 78, drift: 88 }
  }
];

export function getCarById(id) {
  return CAR_CATALOG.find(c => c.id === id) || CAR_CATALOG[0];
}
