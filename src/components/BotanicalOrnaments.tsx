import React, { useId } from 'react';

export type BotanicalBackdropVariant = 'hero' | 'compact' | 'showcase' | 'auth' | 'siaga';

interface LeafSpec {
  /** Base attachment point x,y */
  x: number;
  y: number;
  /** Direction angle in degrees (0 = pointing right, -90 = pointing up) */
  angle: number;
  /** Length of the leaf blade */
  len: number;
  /** Width of the leaf blade */
  wid: number;
  /** Subtle asymmetric curvature of the spine (-1..1) */
  bend?: number;
  /** Leaf silhouette style */
  kind?: 'ovate' | 'lance' | 'profile';
  /** Translucent fill opacity */
  fillOp?: number;
  /** Line-art stroke opacity */
  strokeOp?: number;
  /** Stroke width */
  sw?: number;
  /** Include fine lateral veins */
  veins?: boolean;
}

/**
 * Generates an organic, non-repetitive botanical leaf with tapered petiole,
 * asymmetric natural blade curve, fine central midrib, and delicate lateral veins.
 */
const BotanicalLeaf: React.FC<LeafSpec & { fill?: string; stroke?: string }> = ({
  x,
  y,
  angle,
  len,
  wid,
  bend = 0.08,
  kind = 'ovate',
  fillOp = 0.09,
  strokeOp = 0.34,
  sw = 0.85,
  veins = true,
  fill = '#D6F7E8',
  stroke = '#D6F7E8',
}) => {
  const b = bend * wid;
  const tipX = len;
  const tipY = b * 0.65;

  let bladePath: string;
  if (kind === 'lance') {
    // Slender willow/olive/bamboo-inspired lanceolate leaf with graceful acuminate tip
    bladePath = [
      `M 0 0`,
      `C ${len * 0.22} ${-wid * 0.62 + b * 0.2}, ${len * 0.62} ${-wid * 0.48 + b * 0.5}, ${tipX} ${tipY}`,
      `C ${len * 0.64} ${wid * 0.42 + b * 0.55}, ${len * 0.24} ${wid * 0.56 + b * 0.25}, 0 0 Z`,
    ].join(' ');
  } else if (kind === 'profile') {
    // Partially turned 3D side-profile leaf (one side fuller, one side tucked)
    bladePath = [
      `M 0 0`,
      `C ${len * 0.25} ${-wid * 0.82 + b * 0.3}, ${len * 0.68} ${-wid * 0.55 + b * 0.6}, ${tipX} ${tipY}`,
      `C ${len * 0.65} ${wid * 0.16 + b * 0.4}, ${len * 0.28} ${wid * 0.24 + b * 0.18}, 0 0 Z`,
    ].join(' ');
  } else {
    // Classic tropical ficus/botanical ovate leaf with subtle drip-tip
    bladePath = [
      `M 0 0`,
      `C ${len * 0.18} ${-wid * 0.78 + b * 0.25}, ${len * 0.56} ${-wid * 0.72 + b * 0.45}, ${len * 0.84} ${-wid * 0.16 + b * 0.6}`,
      `Q ${len * 0.93} ${-wid * 0.03 + b * 0.64}, ${tipX} ${tipY}`,
      `Q ${len * 0.92} ${wid * 0.08 + b * 0.65}, ${len * 0.82} ${wid * 0.2 + b * 0.6}`,
      `C ${len * 0.54} ${wid * 0.72 + b * 0.45}, ${len * 0.18} ${wid * 0.74 + b * 0.22}, 0 0 Z`,
    ].join(' ');
  }

  const midribPath = `M 0 0 Q ${len * 0.48} ${b * 0.36} ${tipX * 0.94} ${tipY * 0.94}`;

  return (
    <g transform={`translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${angle.toFixed(1)})`}>
      {/* Tiny organic petiole stem anchoring the leaf base cleanly to its branch */}
      <path
        d={`M -4.5 ${(b * 0.08).toFixed(1)} Q -2 0 0 0`}
        fill="none"
        stroke={stroke}
        strokeOpacity={Math.min(1, strokeOp * 0.92)}
        strokeWidth={sw * 0.95}
        strokeLinecap="round"
      />
      <path
        d={bladePath}
        fill={fill}
        fillOpacity={fillOp}
        stroke={stroke}
        strokeOpacity={strokeOp}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Delicate central midrib */}
      <path
        d={midribPath}
        fill="none"
        stroke={stroke}
        strokeOpacity={Math.min(1, strokeOp * 0.82)}
        strokeWidth={sw * 0.68}
        strokeLinecap="round"
      />
      {/* Subtle arching lateral veins on mature leaves */}
      {veins && len >= 22 && (
        <g
          fill="none"
          stroke={stroke}
          strokeOpacity={strokeOp * 0.46}
          strokeWidth={sw * 0.48}
          strokeLinecap="round"
        >
          <path d={`M ${len * 0.26} ${b * 0.16} Q ${len * 0.36} ${-wid * 0.24 + b * 0.24} ${len * 0.46} ${-wid * 0.32 + b * 0.32}`} />
          <path d={`M ${len * 0.3} ${b * 0.2} Q ${len * 0.4} ${wid * 0.22 + b * 0.26} ${len * 0.5} ${wid * 0.28 + b * 0.34}`} />
          <path d={`M ${len * 0.52} ${b * 0.36} Q ${len * 0.62} ${-wid * 0.18 + b * 0.42} ${len * 0.71} ${-wid * 0.22 + b * 0.48}`} />
          {len >= 34 && (
            <path d={`M ${len * 0.56} ${b * 0.39} Q ${len * 0.66} ${wid * 0.16 + b * 0.46} ${len * 0.74} ${wid * 0.19 + b * 0.5}`} />
          )}
        </g>
      )}
    </g>
  );
};

/**
 * Hero Landing Page Botanical Line Art (1440×560).
 * Asymmetric framing: Left = rising Ficus/Banyan bough; Right = cascading Olive/Angsana canopy
 * + subtle lower botanical shoot. Central text & CTA column is masked completely clear.
 */
export const HeroLandingBotanical: React.FC = () => {
  const uid = useId().replace(/:/g, '');
  const maskId = `heroMask-${uid}`;
  const canopyWashId = `heroWash-${uid}`;
  const dotId = `heroDot-${uid}`;

  // Asymmetric left rising tropical bough leaves (every leaf anchored cleanly on its branch curve)
  const leftLeaves: LeafSpec[] = [
    { x: 76, y: 428, angle: -146, len: 46, wid: 19, bend: -0.18, kind: 'ovate', fillOp: 0.08, strokeOp: 0.33, sw: 0.9 },
    { x: 96, y: 370, angle: -34, len: 42, wid: 17, bend: 0.14, kind: 'ovate', fillOp: 0.07, strokeOp: 0.31, sw: 0.85 },
    { x: 102, y: 348, angle: -128, len: 50, wid: 21, bend: -0.12, kind: 'ovate', fillOp: 0.09, strokeOp: 0.34, sw: 0.9 },
    { x: 132, y: 310, angle: -18, len: 38, wid: 14, bend: 0.2, kind: 'profile', fillOp: 0.07, strokeOp: 0.29, sw: 0.8 },
    { x: 124, y: 294, angle: -118, len: 44, wid: 18, bend: -0.18, kind: 'ovate', fillOp: 0.08, strokeOp: 0.32, sw: 0.85 },
    { x: 162, y: 288, angle: -38, len: 46, wid: 18, bend: 0.12, kind: 'ovate', fillOp: 0.08, strokeOp: 0.32, sw: 0.85 },
    { x: 196, y: 271, angle: -14, len: 34, wid: 13, bend: 0.16, kind: 'lance', fillOp: 0.07, strokeOp: 0.29, sw: 0.78 },
    { x: 158, y: 244, angle: -78, len: 36, wid: 15, bend: -0.14, kind: 'ovate', fillOp: 0.08, strokeOp: 0.3, sw: 0.8 },
    { x: 182, y: 211, angle: -42, len: 30, wid: 12, bend: 0.12, kind: 'lance', fillOp: 0.07, strokeOp: 0.28, sw: 0.75, veins: false },
    { x: 230, y: 256, angle: -6, len: 26, wid: 10, bend: 0.12, kind: 'lance', fillOp: 0.07, strokeOp: 0.27, sw: 0.72, veins: false },
    // Upper left arching limb (anchored to M88 378 C64 316 64 252 94 196 C116 156 150 132 192 118)
    { x: 70, y: 278, angle: -158, len: 40, wid: 16, bend: -0.15, kind: 'lance', fillOp: 0.07, strokeOp: 0.29, sw: 0.8 },
    { x: 84, y: 218, angle: -132, len: 46, wid: 19, bend: 0.12, kind: 'ovate', fillOp: 0.08, strokeOp: 0.32, sw: 0.85 },
    { x: 106, y: 178, angle: -62, len: 38, wid: 15, bend: -0.16, kind: 'profile', fillOp: 0.08, strokeOp: 0.3, sw: 0.8 },
    { x: 136, y: 148, angle: -34, len: 40, wid: 15, bend: 0.14, kind: 'lance', fillOp: 0.08, strokeOp: 0.3, sw: 0.8 },
    { x: 164, y: 128, angle: -56, len: 32, wid: 12, bend: -0.1, kind: 'ovate', fillOp: 0.07, strokeOp: 0.28, sw: 0.75 },
    { x: 192, y: 118, angle: -18, len: 24, wid: 9.5, bend: 0.12, kind: 'lance', fillOp: 0.07, strokeOp: 0.26, sw: 0.7, veins: false },
    // Top-left draping delicate twig (anchored to M-8 24 C38 42 84 64 152 96)
    { x: 42, y: 44, angle: 34, len: 36, wid: 13, bend: 0.18, kind: 'lance', fillOp: 0.07, strokeOp: 0.28, sw: 0.75 },
    { x: 78, y: 61, angle: 72, len: 32, wid: 13, bend: -0.15, kind: 'ovate', fillOp: 0.07, strokeOp: 0.28, sw: 0.75 },
    { x: 114, y: 78, angle: 24, len: 32, wid: 12, bend: 0.14, kind: 'lance', fillOp: 0.07, strokeOp: 0.26, sw: 0.72 },
    { x: 150, y: 95, angle: 44, len: 24, wid: 9, bend: -0.12, kind: 'lance', fillOp: 0.06, strokeOp: 0.24, sw: 0.68, veins: false },
  ];

  // Asymmetric right overhanging olive/angsana bough + lower stem (every leaf anchored cleanly on its branch curve)
  const rightLeaves: LeafSpec[] = [
    // Cascading upper-right canopy bough (anchored to M1456 26 C1392 54 1326 88 1254 128 C1222 146 1196 162 1176 176)
    { x: 1384, y: 59, angle: 144, len: 48, wid: 18, bend: -0.16, kind: 'lance', fillOp: 0.08, strokeOp: 0.32, sw: 0.85 },
    { x: 1348, y: 77, angle: 102, len: 42, wid: 17, bend: 0.16, kind: 'ovate', fillOp: 0.08, strokeOp: 0.32, sw: 0.85 },
    { x: 1312, y: 96, angle: 162, len: 48, wid: 18, bend: -0.12, kind: 'ovate', fillOp: 0.09, strokeOp: 0.34, sw: 0.88 },
    { x: 1276, y: 116, angle: 112, len: 38, wid: 15, bend: 0.14, kind: 'profile', fillOp: 0.07, strokeOp: 0.3, sw: 0.8 },
    { x: 1244, y: 134, angle: 154, len: 42, wid: 15, bend: -0.16, kind: 'lance', fillOp: 0.08, strokeOp: 0.3, sw: 0.82 },
    { x: 1210, y: 154, angle: 124, len: 32, wid: 12, bend: 0.12, kind: 'lance', fillOp: 0.07, strokeOp: 0.27, sw: 0.75 },
    { x: 1178, y: 175, angle: 146, len: 24, wid: 9.5, bend: -0.1, kind: 'lance', fillOp: 0.06, strokeOp: 0.25, sw: 0.7, veins: false },
    // Secondary upper-right drooping shoot (anchored to M1352 76 C1326 122 1304 172 1280 236)
    { x: 1328, y: 122, angle: 66, len: 36, wid: 14, bend: 0.18, kind: 'ovate', fillOp: 0.08, strokeOp: 0.3, sw: 0.8 },
    { x: 1308, y: 164, angle: 122, len: 40, wid: 15, bend: -0.14, kind: 'lance', fillOp: 0.08, strokeOp: 0.3, sw: 0.8 },
    { x: 1294, y: 198, angle: 76, len: 34, wid: 13, bend: 0.15, kind: 'profile', fillOp: 0.07, strokeOp: 0.28, sw: 0.76 },
    { x: 1280, y: 235, angle: 108, len: 26, wid: 10, bend: -0.12, kind: 'lance', fillOp: 0.07, strokeOp: 0.25, sw: 0.7, veins: false },
    // Lower-right slender botanical tree (anchored to M1392 560 C1376 494 1358 436 1332 382 C1310 336 1284 298 1250 264)
    { x: 1362, y: 454, angle: -148, len: 46, wid: 20, bend: 0.16, kind: 'ovate', fillOp: 0.09, strokeOp: 0.34, sw: 0.9 },
    { x: 1352, y: 416, angle: -46, len: 40, wid: 16, bend: -0.14, kind: 'ovate', fillOp: 0.08, strokeOp: 0.31, sw: 0.84 },
    { x: 1330, y: 378, angle: -158, len: 52, wid: 21, bend: 0.12, kind: 'ovate', fillOp: 0.09, strokeOp: 0.34, sw: 0.9 },
    { x: 1284, y: 346, angle: -124, len: 40, wid: 15, bend: -0.16, kind: 'lance', fillOp: 0.08, strokeOp: 0.31, sw: 0.82 },
    { x: 1316, y: 332, angle: -66, len: 42, wid: 17, bend: 0.14, kind: 'ovate', fillOp: 0.08, strokeOp: 0.31, sw: 0.84 },
    { x: 1230, y: 322, angle: -162, len: 32, wid: 12, bend: 0.14, kind: 'lance', fillOp: 0.07, strokeOp: 0.28, sw: 0.76 },
    { x: 1282, y: 298, angle: -98, len: 36, wid: 14, bend: -0.14, kind: 'profile', fillOp: 0.08, strokeOp: 0.3, sw: 0.8 },
    { x: 1252, y: 266, angle: -136, len: 28, wid: 11, bend: 0.1, kind: 'lance', fillOp: 0.07, strokeOp: 0.26, sw: 0.72, veins: false },
  ];

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 560"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none select-none absolute inset-0 h-full w-full"
    >
      <defs>
        <pattern id={dotId} width="32" height="32" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="0.95" fill="#D6F7E8" fillOpacity="0.11" />
        </pattern>
        <radialGradient id={canopyWashId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#5EBE97" stopOpacity="0.18" />
          <stop offset="65%" stopColor="#D6F7E8" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#D6F7E8" stopOpacity="0" />
        </radialGradient>
        {/* Horizontal breathing mask: keeps the central headline & CTA zone serene and unobstructed */}
        <linearGradient id={`${maskId}-grad`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="white" stopOpacity="1" />
          <stop offset="22%" stopColor="white" stopOpacity="0.82" />
          <stop offset="35%" stopColor="white" stopOpacity="0.14" />
          <stop offset="50%" stopColor="white" stopOpacity="0.04" />
          <stop offset="65%" stopColor="white" stopOpacity="0.14" />
          <stop offset="78%" stopColor="white" stopOpacity="0.82" />
          <stop offset="100%" stopColor="white" stopOpacity="1" />
        </linearGradient>
        <mask id={maskId}>
          <rect width="1440" height="560" fill={`url(#${maskId}-grad)`} />
        </mask>
      </defs>

      {/* Whisper-subtle dot matrix */}
      <rect width="1440" height="560" fill={`url(#${dotId})`} />

      {/* Organic distant topographic contour arcs */}
      <path
        d="M-40 452 C240 374 470 502 740 434 C1010 366 1210 474 1480 398"
        fill="none"
        stroke="#D6F7E8"
        strokeOpacity="0.12"
        strokeWidth="1.2"
      />
      <path
        d="M-40 492 C280 422 520 532 800 468 C1080 404 1260 502 1480 442"
        fill="none"
        stroke="#5EBE97"
        strokeOpacity="0.1"
        strokeWidth="0.95"
      />

      {/* Soft masked botanical composition framing left & right flanks */}
      <g mask={`url(#${maskId})`}>
        {/* Layer 1: Atmospheric canopy depth washes */}
        <ellipse cx="110" cy="270" rx="230" ry="185" fill={`url(#${canopyWashId})`} />
        <ellipse cx="1335" cy="215" rx="240" ry="190" fill={`url(#${canopyWashId})`} />
        <ellipse cx="1290" cy="435" rx="195" ry="145" fill={`url(#${canopyWashId})`} />

        {/* Layer 2: Distant whisper-fine botanical background silhouette lines */}
        <g fill="none" stroke="#D6F7E8" strokeOpacity="0.12" strokeLinecap="round">
          <path d="M22 560 C34 445 64 350 116 258 C144 208 182 168 232 136" strokeWidth="1.6" />
          <path d="M58 378 C104 342 158 318 220 304" strokeWidth="1.1" />
          <path d="M1412 560 C1392 454 1358 362 1296 278 C1262 232 1222 198 1176 174" strokeWidth="1.6" />
          <path d="M1372 396 C1316 364 1262 346 1204 338" strokeWidth="1.1" />
        </g>

        {/* Layer 3A: Left Rising Botanical Tree & Sweeping Boughs (calligraphic tapered branches + unique leaves) */}
        <g className="rukunin-float-slower">
          {/* Tapered organic trunk & primary limb */}
          <path
            d="M46 560 C58 486 78 418 106 348 C128 292 152 248 184 212 C186 210 183 207 180 209 C145 245 119 292 96 348 C68 416 45 486 30 560 Z"
            fill="#D6F7E8"
            fillOpacity="0.18"
          />
          {/* Fine organic forked branches with graduated line weight */}
          <g fill="none" stroke="#D6F7E8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M40 558 C54 484 74 416 102 348 C124 294 148 250 182 211" strokeOpacity="0.36" strokeWidth="2.1" />
            <path d="M116 322 C148 296 184 274 232 256" strokeOpacity="0.32" strokeWidth="1.45" />
            <path d="M88 378 C64 316 64 252 94 196 C116 156 150 132 192 118" strokeOpacity="0.33" strokeWidth="1.65" />
            <path d="M74 264 C52 238 38 208 28 176" strokeOpacity="0.24" strokeWidth="1.05" />
            <path d="M106 178 C124 148 148 124 176 106" strokeOpacity="0.26" strokeWidth="1.1" />
            {/* Delicate upper-left draping sprig */}
            <path d="M-8 24 C38 42 84 64 152 96" strokeOpacity="0.3" strokeWidth="1.45" />
            <path d="M62 56 C78 76 92 96 104 118" strokeOpacity="0.24" strokeWidth="0.95" />
          </g>
          {leftLeaves.map((leaf, i) => (
            <BotanicalLeaf key={`hl-${i}`} {...leaf} />
          ))}
        </g>

        {/* Layer 3B: Right Cascading Canopy Bough + Lower Asymmetric Rising Stem */}
        <g className="rukunin-float-slow">
          {/* Upper-right sweeping overhanging bough */}
          <g fill="none" stroke="#D6F7E8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1456 26 C1392 54 1326 88 1254 128 C1222 146 1196 162 1176 176" strokeOpacity="0.36" strokeWidth="2.1" />
            <path d="M1352 76 C1326 122 1304 172 1280 236" strokeOpacity="0.31" strokeWidth="1.4" />
            <path d="M1316 146 C1288 158 1264 174 1244 194" strokeOpacity="0.24" strokeWidth="0.98" />
          </g>
          {/* Lower-right organic tapered trunk & rising boughs */}
          <path
            d="M1384 560 C1370 494 1352 436 1326 382 C1304 336 1278 298 1248 266 C1246 264 1249 261 1252 263 C1285 296 1314 336 1338 382 C1366 436 1386 494 1400 560 Z"
            fill="#D6F7E8"
            fillOpacity="0.17"
          />
          <g fill="none" stroke="#D6F7E8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1392 560 C1376 494 1358 436 1332 382 C1310 336 1284 298 1250 264" strokeOpacity="0.35" strokeWidth="2" />
            <path d="M1324 374 C1292 350 1260 332 1226 320" strokeOpacity="0.3" strokeWidth="1.35" />
            <path d="M1344 422 C1368 384 1384 344 1394 300" strokeOpacity="0.25" strokeWidth="1.1" />
            <path d="M1298 326 C1316 294 1336 266 1360 244" strokeOpacity="0.26" strokeWidth="1.15" />
          </g>
          {rightLeaves.map((leaf, i) => (
            <BotanicalLeaf key={`hr-${i}`} {...leaf} />
          ))}
        </g>
      </g>
    </svg>
  );
};

/**
 * Premium Botanical Line Art Backdrop for RuangRT dark-emerald banners & cards.
 * Each variant has its OWN bespoke asymmetric composition & soft alpha mask so
 * sections never look repetitive and headings/buttons stay completely unobstructed.
 */
export const GreenBotanicalBackdrop: React.FC<{ variant?: BotanicalBackdropVariant }> = ({
  variant = 'hero',
}) => {
  const uid = useId().replace(/:/g, '');
  const maskId = `botMask-${uid}`;
  const washId = `botWash-${uid}`;
  const trunkGradId = `botTrunk-${uid}`;

  if (variant === 'compact') {
    // Minimalist Eucalyptus / Tea-Leaf Corner Sprig for compact KPI dark green cards
    const compactLeaves: LeafSpec[] = [
      { x: 244, y: 150, angle: -136, len: 28, wid: 12, bend: -0.14, kind: 'ovate', fillOp: 0.08, strokeOp: 0.34, sw: 0.8 },
      { x: 266, y: 132, angle: -38, len: 26, wid: 11, bend: 0.16, kind: 'lance', fillOp: 0.07, strokeOp: 0.32, sw: 0.78 },
      { x: 274, y: 112, angle: -124, len: 32, wid: 13, bend: -0.12, kind: 'ovate', fillOp: 0.09, strokeOp: 0.36, sw: 0.82 },
      { x: 296, y: 98, angle: -44, len: 30, wid: 12, bend: 0.14, kind: 'profile', fillOp: 0.08, strokeOp: 0.34, sw: 0.8 },
      { x: 304, y: 78, angle: -112, len: 28, wid: 11, bend: -0.16, kind: 'lance', fillOp: 0.08, strokeOp: 0.34, sw: 0.78 },
      { x: 324, y: 62, angle: -52, len: 24, wid: 10, bend: 0.12, kind: 'ovate', fillOp: 0.08, strokeOp: 0.32, sw: 0.75 },
      { x: 334, y: 46, angle: -84, len: 20, wid: 8, bend: -0.08, kind: 'lance', fillOp: 0.07, strokeOp: 0.3, sw: 0.7, veins: false },
      // Secondary lower-right shoot
      { x: 308, y: 132, angle: -24, len: 26, wid: 11, bend: 0.14, kind: 'ovate', fillOp: 0.07, strokeOp: 0.3, sw: 0.75 },
      { x: 326, y: 118, angle: -66, len: 22, wid: 9, bend: -0.12, kind: 'lance', fillOp: 0.07, strokeOp: 0.28, sw: 0.72, veins: false },
    ];

    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 360 180"
        preserveAspectRatio="xMaxYMax slice"
        className="pointer-events-none select-none absolute inset-0 w-full h-full"
      >
        <defs>
          <radialGradient id={washId} cx="85%" cy="75%" r="55%">
            <stop offset="0%" stopColor="#5EBE97" stopOpacity="0.18" />
            <stop offset="70%" stopColor="#D6F7E8" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#D6F7E8" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${maskId}-g`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="white" stopOpacity="0" />
            <stop offset="42%" stopColor="white" stopOpacity="0.08" />
            <stop offset="68%" stopColor="white" stopOpacity="0.72" />
            <stop offset="100%" stopColor="white" stopOpacity="1" />
          </linearGradient>
          <mask id={maskId}>
            <rect width="360" height="180" fill={`url(#${maskId}-g)`} />
          </mask>
        </defs>

        <g mask={`url(#${maskId})`}>
          <rect width="360" height="180" fill={`url(#${washId})`} />
          {/* Soft contour arc */}
          <path d="M130 180 Q240 132 360 144" fill="none" stroke="#D6F7E8" strokeOpacity="0.12" strokeWidth="1" />
          {/* Graceful tapered botanical sprig */}
          <g className="rukunin-float-slow">
            <path
              d="M222 182 C246 154 274 122 302 88 C316 70 328 54 338 38"
              fill="none"
              stroke="#D6F7E8"
              strokeOpacity="0.38"
              strokeWidth="1.65"
              strokeLinecap="round"
            />
            <path
              d="M276 122 C294 124 314 120 334 110"
              fill="none"
              stroke="#D6F7E8"
              strokeOpacity="0.28"
              strokeWidth="1.05"
              strokeLinecap="round"
            />
            <path
              d="M294 98 C286 80 282 64 282 48"
              fill="none"
              stroke="#D6F7E8"
              strokeOpacity="0.24"
              strokeWidth="0.95"
              strokeLinecap="round"
            />
            {compactLeaves.map((leaf, i) => (
              <BotanicalLeaf key={`cmp-${i}`} {...leaf} />
            ))}
          </g>
        </g>
      </svg>
    );
  }

  if (variant === 'showcase' || variant === 'auth') {
    // Tall portrait editorial botanical framing for AndroidAppShowcase & AuthPage
    const isAuth = variant === 'auth';
    const topRightLeaves: LeafSpec[] = [
      { x: 422, y: 42, angle: 146, len: 42, wid: 16, bend: -0.16, kind: 'lance', fillOp: 0.08, strokeOp: 0.34, sw: 0.82 },
      { x: 388, y: 58, angle: 108, len: 36, wid: 15, bend: 0.14, kind: 'ovate', fillOp: 0.08, strokeOp: 0.32, sw: 0.8 },
      { x: 356, y: 74, angle: 158, len: 40, wid: 15, bend: -0.14, kind: 'profile', fillOp: 0.07, strokeOp: 0.3, sw: 0.78 },
      { x: 326, y: 92, angle: 122, len: 32, wid: 12, bend: 0.12, kind: 'lance', fillOp: 0.07, strokeOp: 0.28, sw: 0.74 },
      { x: 300, y: 110, angle: 152, len: 22, wid: 8.5, bend: -0.1, kind: 'lance', fillOp: 0.06, strokeOp: 0.24, sw: 0.68, veins: false },
      { x: 396, y: 98, angle: 74, len: 32, wid: 13, bend: 0.16, kind: 'ovate', fillOp: 0.07, strokeOp: 0.3, sw: 0.76 },
      { x: 382, y: 132, angle: 112, len: 26, wid: 10, bend: -0.12, kind: 'lance', fillOp: 0.06, strokeOp: 0.26, sw: 0.7, veins: false },
    ];
    const bottomRightLeaves: LeafSpec[] = [
      // Anchored squarely along M428 566 C412 504 392 448 364 396 C346 362 328 332 308 302 & side shoots
      { x: 400, y: 472, angle: -146, len: 44, wid: 19, bend: 0.16, kind: 'ovate', fillOp: 0.08, strokeOp: 0.34, sw: 0.86 },
      { x: 414, y: 432, angle: -58, len: 38, wid: 16, bend: -0.14, kind: 'ovate', fillOp: 0.08, strokeOp: 0.32, sw: 0.82 },
      { x: 374, y: 416, angle: -156, len: 46, wid: 18, bend: 0.12, kind: 'ovate', fillOp: 0.09, strokeOp: 0.34, sw: 0.86 },
      { x: 334, y: 386, angle: -128, len: 38, wid: 14, bend: -0.16, kind: 'lance', fillOp: 0.08, strokeOp: 0.3, sw: 0.8 },
      { x: 354, y: 376, angle: -72, len: 38, wid: 15, bend: 0.14, kind: 'profile', fillOp: 0.08, strokeOp: 0.32, sw: 0.8 },
      { x: 290, y: 356, angle: -150, len: 28, wid: 11, bend: 0.1, kind: 'lance', fillOp: 0.07, strokeOp: 0.27, sw: 0.72, veins: false },
      { x: 334, y: 340, angle: -116, len: 34, wid: 13, bend: -0.12, kind: 'lance', fillOp: 0.07, strokeOp: 0.29, sw: 0.76 },
      { x: 310, y: 304, angle: -124, len: 26, wid: 10, bend: 0.1, kind: 'lance', fillOp: 0.07, strokeOp: 0.27, sw: 0.7, veins: false },
      { x: 428, y: 376, angle: -66, len: 30, wid: 12, bend: -0.12, kind: 'lance', fillOp: 0.07, strokeOp: 0.28, sw: 0.74 },
    ];

    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 460 560"
        preserveAspectRatio="xMaxYMid slice"
        className="pointer-events-none select-none absolute inset-0 w-full h-full"
      >
        <defs>
          <radialGradient id={washId} cx="86%" cy="76%" r="55%">
            <stop offset="0%" stopColor="#5EBE97" stopOpacity="0.16" />
            <stop offset="65%" stopColor="#D6F7E8" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#D6F7E8" stopOpacity="0" />
          </radialGradient>
          {/* Mask keeps left & center copy/buttons calm while right & bottom-right corners carry refined line art */}
          <radialGradient id={`${maskId}-r`} cx={isAuth ? '82%' : '88%'} cy="52%" r="68%">
            <stop offset="0%" stopColor="white" stopOpacity="0.96" />
            <stop offset="56%" stopColor="white" stopOpacity="0.54" />
            <stop offset="86%" stopColor="white" stopOpacity="0.12" />
            <stop offset="100%" stopColor="white" stopOpacity="0.02" />
          </radialGradient>
          <mask id={maskId}>
            <rect width="460" height="560" fill={`url(#${maskId}-r)`} />
          </mask>
        </defs>

        <g mask={`url(#${maskId})`}>
          <rect width="460" height="560" fill={`url(#${washId})`} />
          {/* Whisper contour lines */}
          <path d="M90 560 C190 482 320 466 460 412" fill="none" stroke="#D6F7E8" strokeOpacity="0.11" strokeWidth="1.1" />
          <path d="M160 560 C252 504 352 492 460 454" fill="none" stroke="#5EBE97" strokeOpacity="0.1" strokeWidth="0.9" />

          {/* Top-right draping botanical sprig */}
          <g className="rukunin-float-slower">
            <path d="M472 18 C422 42 368 72 292 118" fill="none" stroke="#D6F7E8" strokeOpacity="0.34" strokeWidth="1.75" strokeLinecap="round" />
            <path d="M412 52 C398 84 388 114 378 144" fill="none" stroke="#D6F7E8" strokeOpacity="0.26" strokeWidth="1.1" strokeLinecap="round" />
            {topRightLeaves.map((leaf, i) => (
              <BotanicalLeaf key={`sh-t-${i}`} {...leaf} />
            ))}
          </g>

          {/* Bottom-right asymmetric botanical branch rising gracefully */}
          <g className="rukunin-float-slow">
            <path
              d="M428 566 C412 504 392 448 364 396 C346 362 328 332 308 302"
              fill="none"
              stroke="#D6F7E8"
              strokeOpacity="0.36"
              strokeWidth="1.95"
              strokeLinecap="round"
            />
            <path d="M376 420 C346 396 318 374 288 356" fill="none" stroke="#D6F7E8" strokeOpacity="0.28" strokeWidth="1.25" strokeLinecap="round" />
            <path d="M398 468 C416 426 428 386 436 346" fill="none" stroke="#D6F7E8" strokeOpacity="0.24" strokeWidth="1.05" strokeLinecap="round" />
            {bottomRightLeaves.map((leaf, i) => (
              <BotanicalLeaf key={`sh-b-${i}`} {...leaf} />
            ))}
          </g>
        </g>
      </svg>
    );
  }

  if (variant === 'siaga') {
    // Distinct Olive/Laurel Arch + Subtle Terrain Contours for Siaga & Ronda headers
    const laurelLeaves: LeafSpec[] = [
      { x: 472, y: 196, angle: -124, len: 30, wid: 11, bend: -0.14, kind: 'lance', fillOp: 0.08, strokeOp: 0.34, sw: 0.8 },
      { x: 498, y: 178, angle: -38, len: 28, wid: 10.5, bend: 0.14, kind: 'lance', fillOp: 0.08, strokeOp: 0.32, sw: 0.78 },
      { x: 514, y: 158, angle: -116, len: 34, wid: 12, bend: -0.12, kind: 'lance', fillOp: 0.09, strokeOp: 0.35, sw: 0.82 },
      { x: 540, y: 140, angle: -32, len: 32, wid: 11.5, bend: 0.16, kind: 'lance', fillOp: 0.08, strokeOp: 0.33, sw: 0.8 },
      { x: 556, y: 118, angle: -108, len: 36, wid: 13, bend: -0.14, kind: 'ovate', fillOp: 0.09, strokeOp: 0.36, sw: 0.84 },
      { x: 582, y: 100, angle: -26, len: 32, wid: 12, bend: 0.14, kind: 'profile', fillOp: 0.08, strokeOp: 0.34, sw: 0.8 },
      { x: 598, y: 78, angle: -104, len: 30, wid: 11, bend: -0.1, kind: 'lance', fillOp: 0.08, strokeOp: 0.34, sw: 0.78 },
      { x: 622, y: 60, angle: -28, len: 28, wid: 10, bend: 0.12, kind: 'lance', fillOp: 0.08, strokeOp: 0.32, sw: 0.76 },
      { x: 636, y: 42, angle: -72, len: 22, wid: 8.5, bend: -0.08, kind: 'lance', fillOp: 0.07, strokeOp: 0.28, sw: 0.7, veins: false },
      // Secondary arching spray lower right
      { x: 568, y: 176, angle: -44, len: 30, wid: 11, bend: 0.15, kind: 'lance', fillOp: 0.07, strokeOp: 0.3, sw: 0.76 },
      { x: 596, y: 158, angle: -12, len: 28, wid: 10.5, bend: -0.12, kind: 'lance', fillOp: 0.07, strokeOp: 0.3, sw: 0.74 },
      { x: 622, y: 146, angle: -56, len: 26, wid: 10, bend: 0.1, kind: 'ovate', fillOp: 0.07, strokeOp: 0.28, sw: 0.72 },
      { x: 646, y: 134, angle: -18, len: 22, wid: 8, bend: -0.1, kind: 'lance', fillOp: 0.06, strokeOp: 0.26, sw: 0.68, veins: false },
    ];

    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 680 240"
        preserveAspectRatio="xMaxYMax slice"
        className="pointer-events-none select-none absolute inset-0 w-full h-full"
      >
        <defs>
          <radialGradient id={washId} cx="84%" cy="56%" r="44%">
            <stop offset="0%" stopColor="#5EBE97" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#D6F7E8" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${maskId}-g`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="white" stopOpacity="0" />
            <stop offset="46%" stopColor="white" stopOpacity="0.06" />
            <stop offset="68%" stopColor="white" stopOpacity="0.7" />
            <stop offset="100%" stopColor="white" stopOpacity="1" />
          </linearGradient>
          <mask id={maskId}>
            <rect width="680" height="240" fill={`url(#${maskId}-g)`} />
          </mask>
        </defs>

        <g mask={`url(#${maskId})`}>
          <rect width="680" height="240" fill={`url(#${washId})`} />
          {/* Subtle topographic & beacon contour arcs */}
          <g fill="none" stroke="#D6F7E8">
            <circle cx="592" cy="116" r="56" strokeOpacity="0.12" strokeWidth="0.95" />
            <circle cx="592" cy="116" r="96" strokeOpacity="0.09" strokeWidth="0.85" strokeDasharray="4 6" />
            <circle cx="592" cy="116" r="138" strokeOpacity="0.065" strokeWidth="0.8" />
          </g>
          {/* Arching laurel/olive boughs */}
          <g className="rukunin-float-slow">
            <path d="M446 242 C486 196 534 148 588 94 C610 72 628 52 642 32" fill="none" stroke="#D6F7E8" strokeOpacity="0.38" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M534 198 C572 174 612 152 658 130" fill="none" stroke="#D6F7E8" strokeOpacity="0.3" strokeWidth="1.25" strokeLinecap="round" />
            {laurelLeaves.map((leaf, i) => (
              <BotanicalLeaf key={`sg-${i}`} {...leaf} />
            ))}
          </g>
        </g>
      </svg>
    );
  }

  // Default: variant === 'hero' — Bespoke Asymmetric Tropical Shade Tree & Botanical Arch for Welcome Banners
  const heroTreeLeaves: LeafSpec[] = [
    // Leftmost gracefully extending limb
    { x: 472, y: 138, angle: -152, len: 34, wid: 14, bend: -0.16, kind: 'ovate', fillOp: 0.08, strokeOp: 0.34, sw: 0.82 },
    { x: 492, y: 120, angle: -116, len: 38, wid: 15, bend: 0.14, kind: 'ovate', fillOp: 0.09, strokeOp: 0.35, sw: 0.84 },
    { x: 454, y: 150, angle: -172, len: 26, wid: 10, bend: 0.12, kind: 'lance', fillOp: 0.07, strokeOp: 0.28, sw: 0.74, veins: false },
    { x: 498, y: 142, angle: -162, len: 30, wid: 12, bend: -0.14, kind: 'profile', fillOp: 0.07, strokeOp: 0.3, sw: 0.76 },
    // Upper-left crown branches
    { x: 520, y: 94, angle: -132, len: 42, wid: 17, bend: -0.12, kind: 'ovate', fillOp: 0.09, strokeOp: 0.36, sw: 0.86 },
    { x: 538, y: 72, angle: -102, len: 38, wid: 15, bend: 0.16, kind: 'ovate', fillOp: 0.09, strokeOp: 0.35, sw: 0.84 },
    { x: 510, y: 74, angle: -150, len: 32, wid: 12, bend: -0.14, kind: 'lance', fillOp: 0.08, strokeOp: 0.32, sw: 0.78 },
    // Crown apex (organic asymmetrical peak)
    { x: 564, y: 58, angle: -78, len: 40, wid: 16, bend: -0.1, kind: 'ovate', fillOp: 0.1, strokeOp: 0.38, sw: 0.88 },
    { x: 584, y: 66, angle: -46, len: 44, wid: 18, bend: 0.14, kind: 'ovate', fillOp: 0.09, strokeOp: 0.36, sw: 0.86 },
    { x: 550, y: 86, angle: -66, len: 30, wid: 12, bend: 0.12, kind: 'profile', fillOp: 0.08, strokeOp: 0.32, sw: 0.78 },
    // Right extending boughs
    { x: 604, y: 88, angle: -24, len: 42, wid: 16, bend: 0.16, kind: 'lance', fillOp: 0.09, strokeOp: 0.35, sw: 0.84 },
    { x: 616, y: 112, angle: -52, len: 36, wid: 15, bend: -0.14, kind: 'ovate', fillOp: 0.08, strokeOp: 0.34, sw: 0.82 },
    { x: 632, y: 102, angle: -8, len: 32, wid: 12, bend: 0.14, kind: 'lance', fillOp: 0.08, strokeOp: 0.32, sw: 0.78 },
    { x: 626, y: 138, angle: 12, len: 36, wid: 14, bend: -0.12, kind: 'ovate', fillOp: 0.08, strokeOp: 0.32, sw: 0.8 },
    { x: 604, y: 132, angle: -18, len: 28, wid: 11, bend: 0.12, kind: 'profile', fillOp: 0.07, strokeOp: 0.3, sw: 0.75 },
    { x: 652, y: 126, angle: -28, len: 24, wid: 9, bend: 0.1, kind: 'lance', fillOp: 0.07, strokeOp: 0.28, sw: 0.7, veins: false },
    // Lower graceful side twigs
    { x: 526, y: 152, angle: -138, len: 28, wid: 11, bend: 0.16, kind: 'lance', fillOp: 0.07, strokeOp: 0.29, sw: 0.74 },
    { x: 598, y: 160, angle: -34, len: 30, wid: 12, bend: -0.14, kind: 'lance', fillOp: 0.07, strokeOp: 0.29, sw: 0.74 },
  ];

  const overhangingCornerLeaves: LeafSpec[] = [
    { x: 656, y: 16, angle: 148, len: 36, wid: 13, bend: -0.16, kind: 'lance', fillOp: 0.08, strokeOp: 0.33, sw: 0.78 },
    { x: 632, y: 30, angle: 112, len: 30, wid: 12, bend: 0.14, kind: 'ovate', fillOp: 0.07, strokeOp: 0.3, sw: 0.74 },
    { x: 608, y: 40, angle: 156, len: 28, wid: 10.5, bend: -0.12, kind: 'lance', fillOp: 0.07, strokeOp: 0.28, sw: 0.72 },
    { x: 586, y: 48, angle: 126, len: 22, wid: 8.5, bend: 0.1, kind: 'lance', fillOp: 0.06, strokeOp: 0.25, sw: 0.68, veins: false },
  ];

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 680 240"
      preserveAspectRatio="xMaxYMax slice"
      className="pointer-events-none select-none absolute inset-0 w-full h-full"
    >
      <defs>
        <radialGradient id={washId} cx="80%" cy="56%" r="42%">
          <stop offset="0%" stopColor="#5EBE97" stopOpacity="0.18" />
          <stop offset="60%" stopColor="#D6F7E8" stopOpacity="0.05" />
          <stop offset="100%" stopColor="#D6F7E8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={trunkGradId} x1="0%" y1="100%" x2="0%" y2="0%">
          <stop offset="0%" stopColor="#D6F7E8" stopOpacity="0.28" />
          <stop offset="70%" stopColor="#D6F7E8" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#D6F7E8" stopOpacity="0.06" />
        </linearGradient>
        {/* Soft left-to-right alpha mask: preserves crystal-clear contrast under left-aligned headings */}
        <linearGradient id={`${maskId}-g`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="white" stopOpacity="0.02" />
          <stop offset="38%" stopColor="white" stopOpacity="0.08" />
          <stop offset="56%" stopColor="white" stopOpacity="0.58" />
          <stop offset="76%" stopColor="white" stopOpacity="0.95" />
          <stop offset="100%" stopColor="white" stopOpacity="1" />
        </linearGradient>
        <mask id={maskId}>
          <rect width="680" height="240" fill={`url(#${maskId}-g)`} />
        </mask>
      </defs>

      <g mask={`url(#${maskId})`}>
        {/* Layer 1: Atmospheric canopy glow & quiet rolling hill contour */}
        <rect width="680" height="240" fill={`url(#${washId})`} />
        <path
          d="M210 240 Q380 186 530 206 T680 188 L680 240 Z"
          fill="#D6F7E8"
          fillOpacity="0.055"
        />
        <path
          d="M240 228 Q410 190 555 208 T680 194"
          fill="none"
          stroke="#D6F7E8"
          strokeOpacity="0.13"
          strokeWidth="1"
        />

        {/* Layer 2: Distant whisper-fine secondary tree & architectural roof silhouette */}
        <g opacity="0.45">
          {/* Subtle residential roofline tucked quietly in the distance */}
          <path
            d="M414 214 L414 186 L440 166 L466 186 L466 214"
            fill="#FFFFFF"
            fillOpacity="0.05"
            stroke="#D6F7E8"
            strokeOpacity="0.18"
            strokeWidth="1"
            strokeLinejoin="round"
          />
          <rect x="433" y="192" width="7" height="7" rx="1" fill="#D6F7E8" fillOpacity="0.18" />
          <rect x="443" y="192" width="7" height="7" rx="1" fill="#D6F7E8" fillOpacity="0.14" />
          {/* Distant slender tree silhouette behind house */}
          <path
            d="M394 222 C396 196 400 174 408 152 M400 182 C386 172 374 166 362 162 M403 170 C414 158 424 148 434 142"
            fill="none"
            stroke="#D6F7E8"
            strokeOpacity="0.22"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
          <BotanicalLeaf x={364} y={162} angle={-152} len={22} wid={9} bend={-0.12} kind="lance" fillOp={0.05} strokeOp={0.2} sw={0.65} veins={false} />
          <BotanicalLeaf x={392} y={156} angle={-114} len={24} wid={9.5} bend={0.12} kind="ovate" fillOp={0.05} strokeOp={0.2} sw={0.65} veins={false} />
          <BotanicalLeaf x={410} y={150} angle={-66} len={22} wid={9} bend={-0.1} kind="lance" fillOp={0.05} strokeOp={0.2} sw={0.65} veins={false} />
        </g>

        {/* Layer 3: Bespoke Hero Botanical Line-Art Tree (organic tapering trunk, bark grain, forked boughs & 18 unique veined leaves) */}
        <g>
          {/* Tapered curved organic trunk with flared root silhouette */}
          <path
            d="M552 240 C558 216 562 190 562 162 C562 146 560 132 556 118 L559 117 C565 132 568 148 570 166 C572 192 578 218 590 240 C578 237 566 237 552 240 Z"
            fill={`url(#${trunkGradId})`}
          />
          {/* Subtle trunk contour & bark line detail */}
          <g fill="none" stroke="#D6F7E8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M557 238 C563 212 565 186 564 158 C563 136 556 112 544 86" strokeOpacity="0.38" strokeWidth="1.85" />
            <path d="M578 238 C572 214 569 188 568 162 C568 138 574 114 584 86" strokeOpacity="0.32" strokeWidth="1.5" />
            {/* Left sweeping boughs */}
            <path d="M562 152 C536 144 508 140 462 146" strokeOpacity="0.34" strokeWidth="1.5" />
            <path d="M524 143 C504 132 488 122 472 110" strokeOpacity="0.28" strokeWidth="1.15" />
            <path d="M558 126 C538 110 520 96 504 76" strokeOpacity="0.33" strokeWidth="1.4" />
            <path d="M544 96 C540 82 538 70 540 58" strokeOpacity="0.28" strokeWidth="1.1" />
            {/* Central crown limb */}
            <path d="M564 114 C564 92 566 74 572 56" strokeOpacity="0.32" strokeWidth="1.35" />
            {/* Right arching boughs */}
            <path d="M570 136 C594 122 618 110 648 100" strokeOpacity="0.34" strokeWidth="1.45" />
            <path d="M598 119 C610 102 622 86 634 72" strokeOpacity="0.28" strokeWidth="1.1" />
            <path d="M572 156 C598 150 622 146 654 134" strokeOpacity="0.3" strokeWidth="1.25" />
            {/* Delicate lower ground grass & fern blades */}
            <path d="M532 238 C524 222 514 212 502 206" strokeOpacity="0.22" strokeWidth="0.95" />
            <path d="M542 238 C540 220 536 208 530 198" strokeOpacity="0.22" strokeWidth="0.9" />
            <path d="M598 238 C606 222 616 212 628 206" strokeOpacity="0.22" strokeWidth="0.95" />
            <path d="M608 238 C614 224 622 216 634 214" strokeOpacity="0.18" strokeWidth="0.85" />
          </g>
          {/* Individually varied botanical leaves along the crown */}
          {heroTreeLeaves.map((leaf, i) => (
            <BotanicalLeaf key={`ht-${i}`} {...leaf} />
          ))}
        </g>

        {/* Layer 4: Delicate swaying overhanging twig from top-right edge */}
        <g className="rukunin-float-slow">
          <path
            d="M686 4 C654 18 622 34 584 52"
            fill="none"
            stroke="#D6F7E8"
            strokeOpacity="0.32"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          {overhangingCornerLeaves.map((leaf, i) => (
            <BotanicalLeaf key={`ho-${i}`} {...leaf} />
          ))}
        </g>
      </g>
    </svg>
  );
};
