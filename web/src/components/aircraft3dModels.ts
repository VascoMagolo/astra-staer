import * as THREE from 'three';

export type AirframeFamily =
  | 'boeing_nb'
  | 'airbus_nb'
  | 'widebody_twin'
  | 'quad_heavy'
  | 'b747_hump'
  | 'regional_t_tail'
  | 'turboprop'
  | 'helicopter';

export interface AirlineLivery {
  id: string;
  label: string;
  fuselageHex: string;
  bellyHex: string;
  stripeHex: string;
  tailHex: string;
  tailAccentHex: string;
  engineHex: string;
  wingletHex: string;
  wordmarkColor: string;
  wordmark: string;
  tailCode: string;
}

const LIVERY_TABLE: Array<{ match: RegExp; livery: AirlineLivery }> = [
  {
    match: /\b(RYR|RUK|RYANAIR|MALTA AIR|BUZZ)\b/i,
    livery: {
      id: 'ryanair',
      label: 'Ryanair',
      fuselageHex: '#f8fafc',
      bellyHex: '#073590',
      stripeHex: '#f1c933',
      tailHex: '#073590',
      tailAccentHex: '#f1c933',
      engineHex: '#073590',
      wingletHex: '#073590',
      wordmarkColor: '#073590',
      wordmark: 'RYANAIR',
      tailCode: 'RYR'
    }
  },
  {
    match: /\b(TAP|RZO|TAP AIR PORTUGAL|TAP EXPRESS|AZORES)\b/i,
    livery: {
      id: 'tap',
      label: 'TAP Air Portugal',
      fuselageHex: '#f8fafc',
      bellyHex: '#e2e8f0',
      stripeHex: '#15803d',
      tailHex: '#dc2626',
      tailAccentHex: '#16a34a',
      engineHex: '#16a34a',
      wingletHex: '#dc2626',
      wordmarkColor: '#15803d',
      wordmark: 'TAP AIR PORTUGAL',
      tailCode: 'TP'
    }
  },
  {
    match: /\b(EZY|EJU|EZS|EASYJET)\b/i,
    livery: {
      id: 'easyjet',
      label: 'easyJet',
      fuselageHex: '#f8fafc',
      bellyHex: '#f8fafc',
      stripeHex: '#ff6600',
      tailHex: '#ff6600',
      tailAccentHex: '#ffffff',
      engineHex: '#ff6600',
      wingletHex: '#ff6600',
      wordmarkColor: '#ff6600',
      wordmark: 'easyJet',
      tailCode: 'eJ'
    }
  },
  {
    match: /\b(IBE|IBS|IBR|IBERIA)\b/i,
    livery: {
      id: 'iberia',
      label: 'Iberia',
      fuselageHex: '#f8fafc',
      bellyHex: '#f1f5f9',
      stripeHex: '#d97706',
      tailHex: '#dc2626',
      tailAccentHex: '#facc15',
      engineHex: '#dc2626',
      wingletHex: '#dc2626',
      wordmarkColor: '#b91c1c',
      wordmark: 'IBERIA',
      tailCode: 'IB'
    }
  },
  {
    match: /\b(AEA|AIR EUROPA)\b/i,
    livery: {
      id: 'aireuropa',
      label: 'Air Europa',
      fuselageHex: '#f8fafc',
      bellyHex: '#f8fafc',
      stripeHex: '#0284c7',
      tailHex: '#0284c7',
      tailAccentHex: '#ffffff',
      engineHex: '#0284c7',
      wingletHex: '#0284c7',
      wordmarkColor: '#0369a1',
      wordmark: 'Air Europa',
      tailCode: 'UX'
    }
  },
  {
    match: /\b(VLG|VUELING)\b/i,
    livery: {
      id: 'vueling',
      label: 'Vueling',
      fuselageHex: '#f8fafc',
      bellyHex: '#94a3b8',
      stripeHex: '#facc15',
      tailHex: '#475569',
      tailAccentHex: '#facc15',
      engineHex: '#facc15',
      wingletHex: '#facc15',
      wordmarkColor: '#334155',
      wordmark: 'vueling',
      tailCode: 'VY'
    }
  },
  {
    match: /\b(DLH|CLH|LUFTHANSA)\b/i,
    livery: {
      id: 'lufthansa',
      label: 'Lufthansa',
      fuselageHex: '#f8fafc',
      bellyHex: '#f8fafc',
      stripeHex: '#0a1f44',
      tailHex: '#0a1f44',
      tailAccentHex: '#facc15',
      engineHex: '#0a1f44',
      wingletHex: '#0a1f44',
      wordmarkColor: '#0a1f44',
      wordmark: 'Lufthansa',
      tailCode: 'LH'
    }
  },
  {
    match: /\b(AFR|AIR FRANCE)\b/i,
    livery: {
      id: 'airfrance',
      label: 'Air France',
      fuselageHex: '#f8fafc',
      bellyHex: '#f8fafc',
      stripeHex: '#1d4ed8',
      tailHex: '#1e3a8a',
      tailAccentHex: '#ef4444',
      engineHex: '#f8fafc',
      wingletHex: '#1e3a8a',
      wordmarkColor: '#1e3a8a',
      wordmark: 'AIR FRANCE',
      tailCode: 'AF'
    }
  },
  {
    match: /\b(BAW|SHT|BRITISH AIRWAYS)\b/i,
    livery: {
      id: 'ba',
      label: 'British Airways',
      fuselageHex: '#f8fafc',
      bellyHex: '#0f2557',
      stripeHex: '#dc2626',
      tailHex: '#0f2557',
      tailAccentHex: '#dc2626',
      engineHex: '#0f2557',
      wingletHex: '#0f2557',
      wordmarkColor: '#0f2557',
      wordmark: 'BRITISH AIRWAYS',
      tailCode: 'BA'
    }
  },
  {
    match: /\b(KLM)\b/i,
    livery: {
      id: 'klm',
      label: 'KLM',
      fuselageHex: '#00a1de',
      bellyHex: '#f8fafc',
      stripeHex: '#0c2340',
      tailHex: '#00a1de',
      tailAccentHex: '#ffffff',
      engineHex: '#00a1de',
      wingletHex: '#00a1de',
      wordmarkColor: '#ffffff',
      wordmark: 'KLM',
      tailCode: 'KL'
    }
  },
  {
    match: /\b(SWR|SWISS)\b/i,
    livery: {
      id: 'swiss',
      label: 'SWISS',
      fuselageHex: '#f8fafc',
      bellyHex: '#f8fafc',
      stripeHex: '#dc2626',
      tailHex: '#dc2626',
      tailAccentHex: '#ffffff',
      engineHex: '#f8fafc',
      wingletHex: '#dc2626',
      wordmarkColor: '#b91c1c',
      wordmark: 'SWISS',
      tailCode: 'LX'
    }
  },
  {
    match: /\b(EXS|JET2)\b/i,
    livery: {
      id: 'jet2',
      label: 'Jet2',
      fuselageHex: '#e2e8f0',
      bellyHex: '#dc2626',
      stripeHex: '#dc2626',
      tailHex: '#dc2626',
      tailAccentHex: '#ffffff',
      engineHex: '#dc2626',
      wingletHex: '#dc2626',
      wordmarkColor: '#b91c1c',
      wordmark: 'Jet2',
      tailCode: 'LS'
    }
  },
  {
    match: /\b(TOM|JAF|TFL|TUI|BLX)\b/i,
    livery: {
      id: 'tui',
      label: 'TUI Fly',
      fuselageHex: '#38bdf8',
      bellyHex: '#f8fafc',
      stripeHex: '#dc2626',
      tailHex: '#0284c7',
      tailAccentHex: '#dc2626',
      engineHex: '#0284c7',
      wingletHex: '#dc2626',
      wordmarkColor: '#ffffff',
      wordmark: 'TUI',
      tailCode: 'TUI'
    }
  },
  {
    match: /\b(TVF|TRA|TRANSAVIA)\b/i,
    livery: {
      id: 'transavia',
      label: 'Transavia',
      fuselageHex: '#f8fafc',
      bellyHex: '#16a34a',
      stripeHex: '#00d66c',
      tailHex: '#00d66c',
      tailAccentHex: '#ffffff',
      engineHex: '#00d66c',
      wingletHex: '#00d66c',
      wordmarkColor: '#15803d',
      wordmark: 'transavia',
      tailCode: 'HV'
    }
  },
  {
    match: /\b(WZZ|WMT|WIZZ)\b/i,
    livery: {
      id: 'wizz',
      label: 'Wizz Air',
      fuselageHex: '#f8fafc',
      bellyHex: '#c6007e',
      stripeHex: '#251170',
      tailHex: '#c6007e',
      tailAccentHex: '#251170',
      engineHex: '#c6007e',
      wingletHex: '#c6007e',
      wordmarkColor: '#c6007e',
      wordmark: 'WIZZ',
      tailCode: 'W6'
    }
  },
  {
    match: /\b(UAE|EMIRATES)\b/i,
    livery: {
      id: 'emirates',
      label: 'Emirates',
      fuselageHex: '#f8fafc',
      bellyHex: '#f1f5f9',
      stripeHex: '#b45309',
      tailHex: '#b91c1c',
      tailAccentHex: '#16a34a',
      engineHex: '#f8fafc',
      wingletHex: '#b91c1c',
      wordmarkColor: '#92400e',
      wordmark: 'Emirates',
      tailCode: 'EK'
    }
  },
  {
    match: /\b(QTR|QATAR)\b/i,
    livery: {
      id: 'qatar',
      label: 'Qatar Airways',
      fuselageHex: '#e2e8f0',
      bellyHex: '#cbd5e1',
      stripeHex: '#7f1d1d',
      tailHex: '#7f1d1d',
      tailAccentHex: '#e2e8f0',
      engineHex: '#7f1d1d',
      wingletHex: '#7f1d1d',
      wordmarkColor: '#7f1d1d',
      wordmark: 'QATAR',
      tailCode: 'QR'
    }
  },
  {
    match: /\b(THY|TURKISH)\b/i,
    livery: {
      id: 'turkish',
      label: 'Turkish Airlines',
      fuselageHex: '#f8fafc',
      bellyHex: '#f1f5f9',
      stripeHex: '#dc2626',
      tailHex: '#dc2626',
      tailAccentHex: '#ffffff',
      engineHex: '#f8fafc',
      wingletHex: '#dc2626',
      wordmarkColor: '#991b1b',
      wordmark: 'TURKISH',
      tailCode: 'TK'
    }
  },
  {
    match: /\b(PGT|PEGASUS|SXS|SUNEXPRESS)\b/i,
    livery: {
      id: 'pegasus',
      label: 'Pegasus / SunExpress',
      fuselageHex: '#f8fafc',
      bellyHex: '#facc15',
      stripeHex: '#facc15',
      tailHex: '#eab308',
      tailAccentHex: '#dc2626',
      engineHex: '#eab308',
      wingletHex: '#eab308',
      wordmarkColor: '#b45309',
      wordmark: 'PEGASUS',
      tailCode: 'PC'
    }
  },
  {
    match: /\b(EIN|AER LINGUS)\b/i,
    livery: {
      id: 'aerlingus',
      label: 'Aer Lingus',
      fuselageHex: '#f8fafc',
      bellyHex: '#047857',
      stripeHex: '#10b981',
      tailHex: '#065f46',
      tailAccentHex: '#34d399',
      engineHex: '#047857',
      wingletHex: '#047857',
      wordmarkColor: '#065f46',
      wordmark: 'Aer Lingus',
      tailCode: 'EI'
    }
  },
  {
    match: /\b(SAS|SCANDINAVIAN)\b/i,
    livery: {
      id: 'sas',
      label: 'SAS',
      fuselageHex: '#f8fafc',
      bellyHex: '#e2e8f0',
      stripeHex: '#1d4ed8',
      tailHex: '#1e3a8a',
      tailAccentHex: '#f8fafc',
      engineHex: '#1e3a8a',
      wingletHex: '#1e3a8a',
      wordmarkColor: '#1e3a8a',
      wordmark: 'SAS',
      tailCode: 'SK'
    }
  },
  {
    match: /\b(ANA|ALL NIPPON)\b/i,
    livery: {
      id: 'ana',
      label: 'ANA',
      fuselageHex: '#f8fafc',
      bellyHex: '#e2e8f0',
      stripeHex: '#00a0e9',
      tailHex: '#003e92',
      tailAccentHex: '#00a0e9',
      engineHex: '#003e92',
      wingletHex: '#003e92',
      wordmarkColor: '#003e92',
      wordmark: 'ANA',
      tailCode: 'NH'
    }
  },
  {
    match: /\b(JAL|JAPAN AIRLINES)\b/i,
    livery: {
      id: 'jal',
      label: 'Japan Airlines',
      fuselageHex: '#f8fafc',
      bellyHex: '#f8fafc',
      stripeHex: '#dc2626',
      tailHex: '#f8fafc',
      tailAccentHex: '#dc2626',
      engineHex: '#f8fafc',
      wingletHex: '#dc2626',
      wordmarkColor: '#111827',
      wordmark: 'JAPAN AIRLINES',
      tailCode: 'JL'
    }
  },
  {
    match: /\b(SIA|SINGAPORE|CPA|CATHAY|EVA)\b/i,
    livery: {
      id: 'asia_prem',
      label: 'Asia Premium',
      fuselageHex: '#f8fafc',
      bellyHex: '#e2e8f0',
      stripeHex: '#d97706',
      tailHex: '#0f172a',
      tailAccentHex: '#f59e0b',
      engineHex: '#0f172a',
      wingletHex: '#f59e0b',
      wordmarkColor: '#0f172a',
      wordmark: 'AIRLINES',
      tailCode: 'SQ'
    }
  },
  {
    match: /\b(AAL|AMERICAN)\b/i,
    livery: {
      id: 'american',
      label: 'American Airlines',
      fuselageHex: '#cbd5e1',
      bellyHex: '#94a3b8',
      stripeHex: '#dc2626',
      tailHex: '#1e3a8a',
      tailAccentHex: '#dc2626',
      engineHex: '#64748b',
      wingletHex: '#1e3a8a',
      wordmarkColor: '#1e3a8a',
      wordmark: 'American',
      tailCode: 'AA'
    }
  },
  {
    match: /\b(DAL|DELTA)\b/i,
    livery: {
      id: 'delta',
      label: 'Delta Air Lines',
      fuselageHex: '#f8fafc',
      bellyHex: '#0f172a',
      stripeHex: '#dc2626',
      tailHex: '#0f172a',
      tailAccentHex: '#dc2626',
      engineHex: '#0f172a',
      wingletHex: '#0f172a',
      wordmarkColor: '#0f172a',
      wordmark: 'DELTA',
      tailCode: 'DL'
    }
  },
  {
    match: /\b(UAL|UNITED)\b/i,
    livery: {
      id: 'united',
      label: 'United Airlines',
      fuselageHex: '#f8fafc',
      bellyHex: '#1d4ed8',
      stripeHex: '#0284c7',
      tailHex: '#1e3a8a',
      tailAccentHex: '#38bdf8',
      engineHex: '#1d4ed8',
      wingletHex: '#1d4ed8',
      wordmarkColor: '#1e3a8a',
      wordmark: 'UNITED',
      tailCode: 'UA'
    }
  },
  {
    match: /\b(AZU|AZUL|TAM|LAN|LATAM|GLO|GOL)\b/i,
    livery: {
      id: 'latam',
      label: 'LatAm Carrier',
      fuselageHex: '#f8fafc',
      bellyHex: '#1d4ed8',
      stripeHex: '#f97316',
      tailHex: '#1e1b4b',
      tailAccentHex: '#f97316',
      engineHex: '#1e3a8a',
      wingletHex: '#f97316',
      wordmarkColor: '#1e1b4b',
      wordmark: 'LATAM',
      tailCode: 'LA'
    }
  },
  {
    match: /\b(FDX|FEDEX|UPS|BCS|DHL|CLX|GTI)\b/i,
    livery: {
      id: 'cargo',
      label: 'Cargo Express',
      fuselageHex: '#facc15',
      bellyHex: '#4c1d95',
      stripeHex: '#dc2626',
      tailHex: '#4c1d95',
      tailAccentHex: '#f97316',
      engineHex: '#4c1d95',
      wingletHex: '#dc2626',
      wordmarkColor: '#4c1d95',
      wordmark: 'CARGO',
      tailCode: 'CG'
    }
  }
];

export function resolveAirframeFamily(typeCode?: string | null, modelName?: string | null): {
  family: AirframeFamily;
  label: string;
} {
  const code = (typeCode || '').toUpperCase().trim();
  const model = (modelName || '').toUpperCase();

  if (/^(EC35|H135|B429|AS50|S76|AW39|R44|H145|EC45)/.test(code) || model.includes('HELICOPTER')) {
    return { family: 'helicopter', label: 'Helicóptero' };
  }
  if (/^(AT7|AT4|DH8|SF34|B190|P20|P28|C172|C182|C208|PC12|TBM|M20P|DA42|PA3|BE30|G12T)/.test(code) || model.includes('ATR') || model.includes('DASH') || model.includes('CESSNA')) {
    return { family: 'turboprop', label: 'Turboélice / Ligeiro' };
  }
  if (/^(B74)/.test(code) || model.includes('747')) {
    return { family: 'b747_hump', label: 'Boeing 747' };
  }
  if (/^(A38|A34)/.test(code) || model.includes('A380') || model.includes('A340')) {
    return { family: 'quad_heavy', label: 'Quadrimotor Heavy' };
  }
  if (/^(B77|B78|B76|A33|A35|MD11)/.test(code) || model.includes('777') || model.includes('787') || model.includes('767') || model.includes('A330') || model.includes('A350')) {
    return { family: 'widebody_twin', label: 'Widebody Bimotor' };
  }
  if (/^(CRJ|E135|E145|E55P|CL35|CL60|GL5T|GLEX|GLF|LJ75|C510|C56X|F2TH|FA50|MD8|B712)/.test(code) || model.includes('CRJ') || model.includes('CHALLENGER') || model.includes('LEARJET') || model.includes('PHENOM')) {
    return { family: 'regional_t_tail', label: 'Executivo / Regional T-Tail' };
  }
  if (/^(B73|B37M|B38M|B39M|B75)/.test(code) || model.includes('737') || model.includes('757')) {
    return { family: 'boeing_nb', label: 'Boeing Narrowbody' };
  }
  if (/^(A31|A32|A20N|A21N|BCS|E19|E29|E17)/.test(code) || model.includes('AIRBUS') || model.includes('EMBRAER')) {
    return { family: 'airbus_nb', label: code.startsWith('E') ? 'Embraer E-Jet' : 'Airbus Narrowbody' };
  }
  return { family: 'airbus_nb', label: typeCode ? `Modelo ${typeCode}` : 'Jato Comercial' };
}

export function resolveAirlineLivery(
  callsign?: string | null,
  operator?: string | null,
  airlineName?: string | null
): AirlineLivery {
  const hay = `${callsign || ''} ${operator || ''} ${airlineName || ''}`.trim();
  for (const row of LIVERY_TABLE) {
    if (row.match.test(hay)) return row.livery;
  }
  const prefix = (callsign || '').replace(/[^A-Z]/gi, '').slice(0, 3).toUpperCase();
  return {
    id: `custom_${prefix || 'std'}`,
    label: airlineName || operator || (prefix ? `Operador ${prefix}` : 'STAER Standard'),
    fuselageHex: '#f8fafc',
    bellyHex: '#e2e8f0',
    stripeHex: '#1a73e8',
    tailHex: '#1e3a8a',
    tailAccentHex: '#38bdf8',
    engineHex: '#334155',
    wingletHex: '#1a73e8',
    wordmarkColor: '#1e3a8a',
    wordmark: prefix || 'STAER',
    tailCode: prefix.slice(0, 2) || 'ST'
  };
}

// Textura curva envolvente diretamente no cilindro da fuselagem (sem placas salientes!)
function makeCurvedFuselageTexture(livery: AirlineLivery): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Metade superior branca/cor principal, metade inferior barriga
    ctx.fillStyle = livery.fuselageHex;
    ctx.fillRect(0, 0, 1024, 512);

    // Barriga centrada em u=0.5 (x=512 -> parte inferior -Z do cilindro)
    ctx.fillStyle = livery.bellyHex;
    ctx.fillRect(365, 0, 294, 512);

    // Faixas laterais contínuas de proa a cauda (ambos os flancos u=0.25 e u=0.75)
    ctx.fillStyle = livery.stripeHex;
    ctx.fillRect(338, 0, 24, 512);
    ctx.fillRect(662, 0, 24, 512);

    // Janelas da cabine nos flancos (v = y 95..415)
    ctx.fillStyle = '#1e293b';
    for (let y = 85; y <= 410; y += 22) {
      ctx.fillRect(285, y, 16, 11);
      ctx.fillRect(723, y, 16, 11);
    }

    // Nome da companhia pintado direito nos dois lados da fuselagem curva
    ctx.font = 'bold 34px Inter, Arial, sans-serif';
    ctx.fillStyle = livery.wordmarkColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Flanco Estibordo (x ≈ 235)
    ctx.save();
    ctx.translate(232, 230);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(livery.wordmark, 0, 0);
    ctx.restore();

    // Flanco Bombordo (x ≈ 790)
    ctx.save();
    ctx.translate(792, 230);
    ctx.rotate(Math.PI / 2);
    ctx.fillText(livery.wordmark, 0, 0);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTailTexture(tailHex: string, accentHex: string, tailCode: string, isRyanair: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = tailHex;
    ctx.fillRect(0, 0, 256, 256);

    if (isRyanair) {
      ctx.fillStyle = accentHex;
      ctx.beginPath();
      ctx.moveTo(45, 220);
      ctx.lineTo(155, 45);
      ctx.lineTo(205, 45);
      ctx.lineTo(125, 220);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = tailHex;
      ctx.beginPath();
      ctx.arc(145, 118, 22, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = accentHex;
      ctx.beginPath();
      ctx.moveTo(0, 256);
      ctx.lineTo(256, 95);
      ctx.lineTo(256, 175);
      ctx.lineTo(65, 256);
      ctx.closePath();
      ctx.fill();

      ctx.font = 'bold 64px Inter, Arial, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tailCode, 128, 115);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildDetailedAircraftMesh(
  family: AirframeFamily,
  livery: AirlineLivery
): { group: THREE.Group; rotors: THREE.Object3D[]; dispose: () => void } {
  const group = new THREE.Group();
  const rotors: THREE.Object3D[] = [];
  const textures: THREE.Texture[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const fuseTex = makeCurvedFuselageTexture(livery);
  textures.push(fuseTex);
  const hullMat = trackMat(new THREE.MeshStandardMaterial({ map: fuseTex, metalness: 0.18, roughness: 0.36 }));
  const plainFuseMat = trackMat(new THREE.MeshStandardMaterial({ color: livery.fuselageHex, metalness: 0.2, roughness: 0.36 }));
  const wingMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.28, roughness: 0.38 }));
  const engineMat = trackMat(new THREE.MeshStandardMaterial({ color: livery.engineHex, metalness: 0.32, roughness: 0.36 }));
  const wingletMat = trackMat(new THREE.MeshStandardMaterial({ color: livery.wingletHex, metalness: 0.24, roughness: 0.4 }));
  const darkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.55, roughness: 0.25 }));

  const tailTex = makeTailTexture(livery.tailHex, livery.tailAccentHex, livery.tailCode, livery.id === 'ryanair');
  textures.push(tailTex);
  const tailMat = trackMat(new THREE.MeshStandardMaterial({ map: tailTex, metalness: 0.15, roughness: 0.45 }));

  if (family === 'helicopter') {
    const cabin = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2.1, 16, 12)), tailMat);
    cabin.scale.set(0.85, 1.45, 0.9);
    group.add(cabin);

    const glass = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.45, 12, 10)), darkMat);
    glass.position.set(0, 1.1, 0.2);
    group.add(glass);

    const boom = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.42, 6.5, 10)), plainFuseMat);
    boom.position.set(0, -4.4, 0.35);
    group.add(boom);

    const rotorHub = new THREE.Group();
    rotorHub.position.set(0, 0.2, 2.0);
    const blade1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.5, 0.45, 0.08)), darkMat);
    const blade2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 11.5, 0.08)), darkMat);
    rotorHub.add(blade1, blade2);
    group.add(rotorHub);
    rotors.push(rotorHub);

    [-1.1, 1.1].forEach((x) => {
      const skid = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 4.4, 8)), darkMat);
      skid.position.set(x, 0.1, -1.8);
      group.add(skid);
    });

    return {
      group,
      rotors,
      dispose: () => {
        geometries.forEach((g) => g.dispose());
        materials.forEach((m) => m.dispose());
        textures.forEach((t) => t.dispose());
      }
    };
  }

  const isWide = family === 'widebody_twin' || family === 'quad_heavy' || family === 'b747_hump';
  const isQuad = family === 'quad_heavy' || family === 'b747_hump';
  const is747 = family === 'b747_hump';
  const isProp = family === 'turboprop';
  const isTTail = family === 'regional_t_tail';
  const isBoeing = family === 'boeing_nb' || family === 'b747_hump';

  const r = isWide ? 1.44 : isTTail ? 0.88 : isProp ? 0.78 : 1.08;
  const fLen = isWide ? 16.5 : isProp ? 9.5 : 13.4;
  const halfLen = fLen / 2;
  const wingSpanHalf = isWide ? 11.2 : isProp ? 7.6 : 8.6;
  const wingChord = isWide ? 3.2 : isProp ? 1.9 : 2.55;
  const sweep = isProp ? 0.04 : isWide ? 0.34 : 0.28;

  // Fuselagem curva com textura integrada diretamente no casco (sem planos salientes!)
  const fuselage = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(r, r * 0.96, fLen, 24)), hullMat);
  group.add(fuselage);

  // Corcova superior caraterística do Boeing 747
  if (is747) {
    const hump = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(r * 0.72, r * 0.84, fLen * 0.42, 16)), plainFuseMat);
    hump.position.set(0, halfLen * 0.46, r * 0.56);
    group.add(hump);
  }

  // Nariz aerodinâmico (+Y) + para-brisas do cockpit
  const noseLen = isBoeing ? 3.9 : 3.5;
  const nose = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(r, noseLen, 20)), plainFuseMat);
  nose.position.set(0, halfLen + noseLen / 2, 0);
  group.add(nose);

  const cockpit = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(r * 1.12, noseLen * 0.42, r * 0.65)), darkMat);
  cockpit.position.set(0, halfLen + noseLen * 0.25, r * 0.62);
  group.add(cockpit);

  // Cone de cauda (-Y)
  const tailCone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(r * 0.96, 3.6, 18)), plainFuseMat);
  tailCone.rotation.z = Math.PI;
  tailCone.position.set(0, -halfLen - 1.8, 0.15);
  group.add(tailCone);

  // Asas principais em flecha
  const wingZ = isProp ? r * 0.85 : -r * 0.22;
  const leftWing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wingSpanHalf, wingChord, 0.26)), wingMat);
  leftWing.position.set(-wingSpanHalf * 0.52, -0.2, wingZ);
  leftWing.rotation.z = sweep;
  group.add(leftWing);

  const rightWing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wingSpanHalf, wingChord, 0.26)), wingMat);
  rightWing.position.set(wingSpanHalf * 0.52, -0.2, wingZ);
  rightWing.rotation.z = -sweep;
  group.add(rightWing);

  if (!isProp) {
    const tipX = wingSpanHalf * 0.96;
    const tipY = -0.2 - wingSpanHalf * 0.45 * Math.sin(sweep);
    [-1, 1].forEach((side) => {
      const upperWl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 1.05, 1.35)), wingletMat);
      upperWl.position.set(side * tipX, tipY, wingZ + 0.65);
      upperWl.rotation.y = side * 0.25;
      group.add(upperWl);
      if (isBoeing) {
        const lowerWl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.75, 0.75)), wingletMat);
        lowerWl.position.set(side * tipX, tipY - 0.15, wingZ - 0.35);
        lowerWl.rotation.y = -side * 0.25;
        group.add(lowerWl);
      }
    });
  }

  // Motores (4 em quadrimotores/B747, traseiros em cauda T, hélices em turboélices ou 2 turbofans)
  const engR = isWide ? 0.75 : isProp ? 0.38 : 0.54;
  const engPositions: Array<[number, number, number]> = isQuad
    ? [
        [-3.4, 0.7, wingZ - 0.65],
        [3.4, 0.7, wingZ - 0.65],
        [-6.6, -0.5, wingZ - 0.58],
        [6.6, -0.5, wingZ - 0.58]
      ]
    : isTTail
    ? [
        [-r - 0.55, -halfLen + 0.9, 0.4],
        [r + 0.55, -halfLen + 0.9, 0.4]
      ]
    : [
        [-wingSpanHalf * 0.36, 0.5, isProp ? wingZ - 0.2 : wingZ - 0.65],
        [wingSpanHalf * 0.36, 0.5, isProp ? wingZ - 0.2 : wingZ - 0.65]
      ];

  engPositions.forEach(([ex, ey, ez]) => {
    const eng = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(engR, engR * 0.88, 2.5, 14)), engineMat);
    eng.position.set(ex, ey, ez);
    group.add(eng);

    const intake = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(engR * 0.8, engR * 0.8, 0.25, 12)), darkMat);
    intake.position.set(ex, ey + 1.2, ez);
    group.add(intake);

    if (isProp) {
      const propGroup = new THREE.Group();
      propGroup.position.set(ex, ey + 1.4, ez);
      const b1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.08, 0.22)), darkMat);
      const b2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.08, 2.2)), darkMat);
      propGroup.add(b1, b2);
      group.add(propGroup);
      rotors.push(propGroup);
    }
  });

  // Estabilizador vertical (cauda com pintura da companhia) e horizontal
  const vH = isWide ? 4.0 : 3.2;
  const vStab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 2.6, vH)), tailMat);
  vStab.position.set(0, -halfLen - 0.5, r + vH * 0.46);
  vStab.rotation.x = -0.26;
  group.add(vStab);

  const hSpan = isWide ? 7.2 : 5.4;
  const hStab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(hSpan, 1.35, 0.2)), wingMat);
  hStab.position.set(0, isTTail ? -halfLen - 1.1 : -halfLen - 0.6, isTTail ? r + vH * 0.88 : 0.3);
  group.add(hStab);

  // Luzes de navegação
  const portLight = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 8, 8)), trackMat(new THREE.MeshBasicMaterial({ color: '#ff3b30' })));
  portLight.position.set(-wingSpanHalf * 0.96, -0.2 - wingSpanHalf * 0.45 * Math.sin(sweep), wingZ);
  group.add(portLight);

  const stbdLight = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 8, 8)), trackMat(new THREE.MeshBasicMaterial({ color: '#34c759' })));
  stbdLight.position.set(wingSpanHalf * 0.96, -0.2 - wingSpanHalf * 0.45 * Math.sin(sweep), wingZ);
  group.add(stbdLight);

  return {
    group,
    rotors,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    }
  };
}
