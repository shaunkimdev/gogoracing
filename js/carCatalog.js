// 100% Original Procedural Motorsport Vehicle Catalog (MIT License — Commercial-Use Safe)
// Tuned for velvety smooth progressive acceleration/braking and confident corner-following handling.

export const CAR_CATALOG = [
  {
    id: 'valkyrie-gt3',
    name: 'VALKYRIE GT3',
    category: 'GT3 레이스카',
    tagline: '정교한 밸런스와 안정적인 고속 코너링의 정석',
    bodyStyle: 'gt3',
    wheelStyle: 'gt3',
    paintColor: 0xb91c1c,
    secondaryColor: 0x111827,
    accentColor: 0xf8fafc,
    caliperColor: 0xeab308,
    rimColor: 0x1e293b,
    interiorAccent: 0xef4444,
    physics: {
      maxSpeedMs: 76.0,        // ~274 km/h
      nitroBonusMs: 10.0,      // ~310 km/h with DRS
      accelBase: 8.2,          // Smooth realistic acceleration (0-100 in ~4.6s)
      brakeDecel: 12.8,        // Progressive, smooth deceleration
      reverseAccel: 6.2,       // Smooth reverse torque
      maxReverseMs: 16.0,      // ~58 km/h max reverse
      lowSpeedYaw: 1.38,       // Smooth, confident hairpin turn-in without wobble
      highSpeedYaw: 0.72,      // Rock-steady on straights & smooth fast sweepers
      grip: 0.92,
      driftFactor: 0.06,
      aeroDrag: 0.00046,
      throttleRampUp: 1.6,
      brakeRampUp: 2.0,
      gearThresholds: [0, 52, 98, 146, 194, 240, 325]
    },
    audio: {
      baseFreq: 52,
      maxFreqAdd: 210,
      harmonicMult: 1.505,
      subGain: 0.36,
      turboGain: 0.04,
      wave: 'sawtooth'
    },
    ratings: { speed: 84, accel: 85, handling: 89, braking: 88, drift: 70 }
  },
  {
    id: 'aether-hyperion',
    name: 'AETHER HYPERION',
    category: '하이퍼카',
    tagline: '압도적 최고속도와 부드러운 초고속 크루징',
    bodyStyle: 'hypercar',
    wheelStyle: 'hypercar',
    paintColor: 0xcbd5e1,
    secondaryColor: 0x0f172a,
    accentColor: 0x38bdf8,
    caliperColor: 0x06b6d4,
    rimColor: 0xe2e8f0,
    interiorAccent: 0x38bdf8,
    physics: {
      maxSpeedMs: 85.0,        // ~306 km/h
      nitroBonusMs: 11.5,      // ~347 km/h with DRS
      accelBase: 9.4,          // Strong yet progressive pull
      brakeDecel: 13.2,
      reverseAccel: 6.5,
      maxReverseMs: 17.0,
      lowSpeedYaw: 1.32,
      highSpeedYaw: 0.66,
      grip: 0.90,
      driftFactor: 0.055,
      aeroDrag: 0.00040,
      throttleRampUp: 1.5,
      brakeRampUp: 1.9,
      gearThresholds: [0, 60, 112, 166, 218, 270, 360]
    },
    audio: {
      baseFreq: 64,
      maxFreqAdd: 245,
      harmonicMult: 2.0,
      subGain: 0.28,
      turboGain: 0.06,
      wave: 'sawtooth'
    },
    ratings: { speed: 99, accel: 96, handling: 84, braking: 86, drift: 65 }
  },
  {
    id: 'kurogane-rspec',
    name: 'KUROGANE R-SPEC',
    category: 'JDM 터보 쿠페',
    tagline: '민첩한 코너링과 부드러운 파워 슬라이드',
    bodyStyle: 'jdm',
    wheelStyle: 'round',
    paintColor: 0x1d4ed8,
    secondaryColor: 0x111827,
    accentColor: 0xfacc15,
    caliperColor: 0xef4444,
    rimColor: 0xb45309,
    interiorAccent: 0xfacc15,
    physics: {
      maxSpeedMs: 73.0,        // ~263 km/h
      nitroBonusMs: 10.5,
      accelBase: 8.0,
      brakeDecel: 12.2,
      reverseAccel: 6.0,
      maxReverseMs: 15.5,
      lowSpeedYaw: 1.48,       // Agile yet stable turn-in
      highSpeedYaw: 0.78,
      grip: 0.86,
      driftFactor: 0.11,
      aeroDrag: 0.00050,
      throttleRampUp: 1.7,
      brakeRampUp: 2.1,
      gearThresholds: [0, 50, 94, 138, 184, 228, 315]
    },
    audio: {
      baseFreq: 48,
      maxFreqAdd: 192,
      harmonicMult: 1.5,
      subGain: 0.34,
      turboGain: 0.09,
      wave: 'sawtooth'
    },
    ratings: { speed: 78, accel: 82, handling: 94, braking: 84, drift: 96 }
  },
  {
    id: 'apex-formula-x',
    name: 'APEX FORMULA X',
    category: '프로토타입 레이서',
    tagline: '레일 위를 달리는 듯한 코너링과 최강 다운포스',
    bodyStyle: 'prototype',
    wheelStyle: 'yoke',
    paintColor: 0x18181b,
    secondaryColor: 0x09090b,
    accentColor: 0xf97316,
    caliperColor: 0xf97316,
    rimColor: 0x27272a,
    interiorAccent: 0xf97316,
    physics: {
      maxSpeedMs: 80.0,        // ~288 km/h
      nitroBonusMs: 10.5,
      accelBase: 9.0,
      brakeDecel: 15.0,        // Prototype carbon brakes (still smooth!)
      reverseAccel: 6.4,
      maxReverseMs: 16.0,
      lowSpeedYaw: 1.52,       // Planted corner tracking
      highSpeedYaw: 0.82,
      grip: 0.98,
      driftFactor: 0.03,
      aeroDrag: 0.00044,
      throttleRampUp: 1.65,
      brakeRampUp: 2.2,
      gearThresholds: [0, 56, 106, 156, 206, 254, 340]
    },
    audio: {
      baseFreq: 72,
      maxFreqAdd: 268,
      harmonicMult: 1.66,
      subGain: 0.22,
      turboGain: 0.075,
      wave: 'sawtooth'
    },
    ratings: { speed: 90, accel: 92, handling: 99, braking: 99, drift: 55 }
  },
  {
    id: 'titan-v8-muscle',
    name: 'TITAN V8 GT',
    category: '슈퍼차저 머슬 GT',
    tagline: '묵직한 V8 토크와 여유롭고 부드러운 크루징',
    bodyStyle: 'muscle',
    wheelStyle: 'muscle',
    paintColor: 0x14532d,
    secondaryColor: 0x0f172a,
    accentColor: 0xd6c7a1,
    caliperColor: 0xdc2626,
    rimColor: 0x94a3b8,
    interiorAccent: 0x34d399,
    physics: {
      maxSpeedMs: 74.5,        // ~268 km/h
      nitroBonusMs: 9.5,
      accelBase: 8.4,
      brakeDecel: 11.4,
      reverseAccel: 5.8,
      maxReverseMs: 15.0,
      lowSpeedYaw: 1.28,
      highSpeedYaw: 0.64,
      grip: 0.86,
      driftFactor: 0.095,
      aeroDrag: 0.00050,
      throttleRampUp: 1.4,
      brakeRampUp: 1.8,
      gearThresholds: [0, 52, 98, 144, 190, 236, 315]
    },
    audio: {
      baseFreq: 36,
      maxFreqAdd: 142,
      harmonicMult: 1.33,
      subGain: 0.54,
      turboGain: 0.05,
      wave: 'sawtooth'
    },
    ratings: { speed: 82, accel: 87, handling: 80, braking: 80, drift: 88 }
  }
];

export function getCarById(id) {
  return CAR_CATALOG.find(c => c.id === id) || CAR_CATALOG[0];
}
