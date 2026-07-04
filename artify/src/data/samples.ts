import { SampleImage } from '../types';

// Let's create beautiful clean SVG tracing templates as Data URLs to prevent canvas tainting.
const createSvgDataUrl = (svgContent: string) => {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svgContent)}`;
};

const roseSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="400" height="400" fill="none" stroke="black" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">
  <!-- Rose Blossom Outline -->
  <path d="M50,40 C48,32 58,28 62,34 C64,38 56,42 50,44 C44,42 36,38 38,34 C42,28 52,32 50,40 Z" />
  <path d="M45,37 C42,30 30,30 34,42 C36,46 44,48 50,52 C56,48 64,46 66,42 C70,30 58,30 55,37" />
  <path d="M38,44 C26,42 22,55 35,60 C42,63 47,56 50,56 C53,56 58,63 65,60 C78,55 74,42 62,44" />
  <path d="M50,56 C46,65 32,70 30,55" />
  <path d="M50,56 C54,65 68,70 70,55" />
  <!-- Stem and Leaves -->
  <path d="M50,60 L50,90" stroke-width="1.5" />
  <path d="M50,70 Q35,68 30,75 Q38,80 50,73" fill="none" />
  <path d="M30,75 L28,73 M33,72 L31,75" stroke-width="0.75" />
  <path d="M50,78 Q65,76 70,83 Q62,88 50,81" fill="none" />
  <path d="M70,83 L72,81 M67,80 L69,83" stroke-width="0.75" />
  <path d="M50,60 L48,63 M50,68 L52,70 M50,76 L48,79" stroke-width="1" /> <!-- Thorns -->
</svg>
`;

const butterflySvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="400" height="400" fill="none" stroke="black" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">
  <!-- Body -->
  <ellipse cx="50" cy="50" rx="2" ry="12" />
  <circle cx="50" cy="35" r="3" />
  <!-- Antennae -->
  <path d="M49,32 Q42,22 36,25" />
  <path d="M51,32 Q58,22 64,25" />
  <circle cx="36" cy="25" r="1" />
  <circle cx="64" cy="25" r="1" />
  <!-- Left Wing (Top & Bottom) -->
  <path d="M48,45 C35,25 15,25 15,45 C15,60 35,55 48,51" />
  <path d="M48,51 C38,55 22,60 25,75 C28,82 42,75 48,55" />
  <!-- Right Wing (Top & Bottom) -->
  <path d="M52,45 C65,25 85,25 85,45 C85,60 65,55 52,51" />
  <path d="M52,51 C62,55 78,60 75,75 C72,82 58,75 52,55" />
  <!-- Wing Patterns -->
  <path d="M25,42 Q35,38 42,44" stroke-width="0.75" stroke-dasharray="1 1" />
  <path d="M75,42 Q65,38 58,44" stroke-width="0.75" stroke-dasharray="1 1" />
  <circle cx="28" cy="46" r="3" />
  <circle cx="72" cy="46" r="3" />
  <circle cx="32" cy="65" r="2" />
  <circle cx="68" cy="65" r="2" />
</svg>
`;

const catSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="400" height="400" fill="none" stroke="black" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">
  <!-- Cute Sleeping Cat -->
  <!-- Head -->
  <path d="M35,45 Q40,32 50,32 Q60,32 65,45" />
  <!-- Ears -->
  <path d="M35,45 L28,30 L42,36" />
  <path d="M65,45 L72,30 L58,36" />
  <!-- Face details -->
  <path d="M42,47 Q45,50 48,47" /> <!-- Left sleeping eye -->
  <path d="M58,47 Q55,50 52,47" /> <!-- Right sleeping eye -->
  <path d="M50,51 L50,53 Q48,55 46,55 M50,53 Q52,55 54,55" /> <!-- Nose & Mouth -->
  <!-- Whiskers -->
  <path d="M30,52 L20,50 M30,54 L18,54 M30,56 L21,59" stroke-width="0.75" />
  <path d="M70,52 L80,50 M70,54 L82,54 M70,56 L79,59" stroke-width="0.75" />
  <!-- Body curled -->
  <path d="M31,44 C20,50 18,70 35,78 C50,85 75,82 82,65 C85,55 75,45 68,44" />
  <!-- Tail -->
  <path d="M82,65 C86,72 82,82 72,82 C65,82 60,78 61,72 C62,66 70,68 70,72 Q70,75 75,75" />
  <!-- Paws -->
  <path d="M42,68 Q44,72 48,72 Q52,72 54,68" />
</svg>
`;

const mandalaSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="400" height="400" fill="none" stroke="black" stroke-width="0.75" stroke-linecap="round" stroke-linejoin="round">
  <!-- Mandala Trace Guide -->
  <!-- Outer Ring -->
  <circle cx="50" cy="50" r="45" stroke-dasharray="1 1" />
  <circle cx="50" cy="50" r="42" />
  <circle cx="50" cy="50" r="30" />
  <circle cx="50" cy="50" r="15" />
  <circle cx="50" cy="50" r="4" />
  
  <!-- Petals around center -->
  <path d="M50,35 C45,35 45,45 50,46 C55,45 55,35 50,35 Z" />
  <path d="M50,65 C45,65 45,55 50,54 C55,55 55,65 50,65 Z" />
  <path d="M35,50 C35,45 45,45 46,50 C45,55 35,55 35,50 Z" />
  <path d="M65,50 C65,45 55,45 54,50 C55,55 65,55 65,50 Z" />
  
  <!-- Diagonals -->
  <path d="M39.4,39.4 Q50,50 60.6,60.6" stroke-dasharray="2 2" />
  <path d="M39.4,60.6 Q50,50 60.6,39.4" stroke-dasharray="2 2" />
  
  <!-- Outer Petals / Sun rays -->
  <path d="M50,8 C47,15 40,20 50,20 C60,20 53,15 50,8" />
  <path d="M50,92 C47,85 40,80 50,80 C60,80 53,85 50,92" />
  <path d="M8,50 C15,47 20,40 20,50 C20,60 15,53 8,50" />
  <path d="M92,50 C85,47 80,40 80,50 C80,60 85,53 92,50" />
  
  <!-- Corner designs -->
  <path d="M21.7,21.7 Q35,30 30,35 Q30,30 21.7,21.7" />
  <path d="M78.3,21.7 Q65,30 70,35 Q70,30 78.3,21.7" />
  <path d="M21.7,78.3 Q35,70 30,65 Q30,70 21.7,78.3" />
  <path d="M78.3,78.3 Q65,70 70,65 Q70,70 78.3,78.3" />
</svg>
`;

const calligraphySvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="400" height="400" fill="none" stroke="black" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <!-- Elegant Flowing Art Lettering "Trace" -->
  <path d="M15,50 Q25,35 35,38 T40,55" /> <!-- T -->
  <path d="M22,38 L38,38" stroke-width="1.25" /> <!-- T crossbar -->
  <path d="M38,50 Q43,40 47,43 T49,52" /> <!-- r -->
  <path d="M49,52 Q53,42 58,45 T58,52 Q53,55 49,52" /> <!-- a -->
  <path d="M58,52 Q63,42 68,43 T64,52" /> <!-- c -->
  <path d="M68,52 Q73,42 78,45 T75,52 Q70,55 66,51" /> <!-- e -->
  
  <!-- Flourishes -->
  <path d="M15,50 C5,55 5,75 20,70 C35,65 40,85 60,80 C80,75 95,85 90,65" stroke-width="0.75" stroke-dasharray="2 1" />
  <path d="M10,25 Q35,15 65,15 Q85,15 85,25" stroke-width="0.5" stroke-dasharray="1 2" />
  
  <!-- Sparkling stars -->
  <path d="M80,30 L80,34 M78,32 L82,32" stroke-width="0.75" />
  <path d="M18,65 L18,69 M16,67 L20,67" stroke-width="0.75" />
  <path d="M88,60 L88,64 M86,62 L90,62" stroke-width="0.75" />
</svg>
`;

export const SAMPLE_IMAGES: SampleImage[] = [
  {
    id: 'rose',
    name: 'Elegant Rose',
    category: 'Nature',
    url: createSvgDataUrl(roseSvg),
    artist: 'Tracer Classic'
  },
  {
    id: 'butterfly',
    name: 'Patterned Butterfly',
    category: 'Nature',
    url: createSvgDataUrl(butterflySvg),
    artist: 'Tracer Classic'
  },
  {
    id: 'cat',
    name: 'Sleeping Kitten',
    category: 'Animals',
    url: createSvgDataUrl(catSvg),
    artist: 'Tracer Classic'
  },
  {
    id: 'mandala',
    name: 'Geometric Mandala',
    category: 'Geometric',
    url: createSvgDataUrl(mandalaSvg),
    artist: 'Tracer Classic'
  },
  {
    id: 'calligraphy',
    name: 'Cursive "Trace"',
    category: 'Calligraphy',
    url: createSvgDataUrl(calligraphySvg),
    artist: 'Tracer Classic'
  }
];
