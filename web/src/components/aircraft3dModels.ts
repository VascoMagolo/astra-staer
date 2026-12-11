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

// Textura curva envolvente diretamente no cilindro da fuselagem (painéis, portas, janelas boleadas e sombras suaves)
function makeCurvedFuselageTexture(livery: AirlineLivery): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = livery.fuselageHex;
    ctx.fillRect(0, 0, 1024, 512);

    // Sombreamento cilíndrico realista (brilho suave no topo, sombra na barriga)
    const bellyShade = ctx.createLinearGradient(0, 0, 1024, 0);
    bellyShade.addColorStop(0.0, 'rgba(255,255,255,0.08)');
    bellyShade.addColorStop(0.32, 'rgba(15,23,42,0.03)');
    bellyShade.addColorStop(0.5, 'rgba(15,23,42,0.22)');
    bellyShade.addColorStop(0.68, 'rgba(15,23,42,0.03)');
    bellyShade.addColorStop(1.0, 'rgba(255,255,255,0.08)');
    ctx.fillStyle = bellyShade;
    ctx.fillRect(0, 0, 1024, 512);

    // Barriga centrada em u=0.5 (x=512 -> parte inferior -Z do cilindro)
    ctx.fillStyle = livery.bellyHex;
    ctx.fillRect(365, 0, 294, 512);

    // Sombreamento sutil na barriga
    ctx.fillStyle = 'rgba(15,23,42,0.14)';
    ctx.fillRect(425, 0, 174, 512);

    // Linhas sutis de painéis da fuselagem (anéis longitudinais e circunferenciais)
    ctx.strokeStyle = 'rgba(100,116,139,0.22)';
    ctx.lineWidth = 1.2;
    for (let y = 44; y < 480; y += 54) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1024, y);
      ctx.stroke();
    }

    // Faixas laterais contínuas de proa a cauda (ambos os flancos u=0.25 e u=0.75)
    ctx.fillStyle = livery.stripeHex;
    ctx.fillRect(338, 0, 22, 512);
    ctx.fillRect(664, 0, 22, 512);

    // Portas de embarque dianteiras e traseiras com moldura e janela da porta
    const drawDoor = (x: number, y: number) => {
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, 36, 20);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x + 12, y + 6, 10, 7);
    };
    [42, 434].forEach((dy) => {
      drawDoor(278, dy);
      drawDoor(710, dy);
    });

    // Janelas de passageiros boleadas com aro metálico e reflexo de céu
    for (let y = 78; y <= 416; y += 18) {
      [286, 720].forEach((wx) => {
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(wx - 1.5, y - 1.5, 20, 12);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(wx, y, 17, 9);
        ctx.fillStyle = 'rgba(147,197,253,0.42)';
        ctx.fillRect(wx + 2, y + 1, 13, 3.5);
      });
    }

    // Nome da companhia pintado direito nos dois lados da fuselagem curva
    ctx.font = 'bold 34px Inter, Arial, sans-serif';
    ctx.fillStyle = livery.wordmarkColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Flanco Estibordo (x ≈ 232)
    ctx.save();
    ctx.translate(232, 232);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(livery.wordmark, 0, 0);
    ctx.restore();

    // Flanco Bombordo (x ≈ 792)
    ctx.save();
    ctx.translate(792, 232);
    ctx.rotate(Math.PI / 2);
    ctx.fillText(livery.wordmark, 0, 0);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Textura metálica realista para asas (bordo de ataque em alumínio, painel central corogard e linhas de flaps/spoilers)
function makeWingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, 512, 256);

    // Painel central corogard (cinza aeroespacial entre as longarinas)
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(40, 48, 390, 125);

    // Bordo de ataque em alumínio polido (topo v=1 -> y=0)
    const slatGrad = ctx.createLinearGradient(0, 0, 0, 34);
    slatGrad.addColorStop(0, '#94a3b8');
    slatGrad.addColorStop(0.65, '#cbd5e1');
    slatGrad.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = slatGrad;
    ctx.fillRect(0, 0, 512, 34);

    // Linhas de flaps, ailerons e spoilers junto ao bordo de fuga
    ctx.strokeStyle = 'rgba(71,85,105,0.34)';
    ctx.lineWidth = 2;
    [176, 210, 234].forEach((fy) => {
      ctx.beginPath();
      ctx.moveTo(0, fy);
      ctx.lineTo(512, fy);
      ctx.stroke();
    });
    for (let x = 56; x <= 460; x += 68) {
      ctx.beginPath();
      ctx.moveTo(x, 34);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }

    // Marcação vermelha No-Step na raiz
    ctx.strokeStyle = 'rgba(220,38,38,0.45)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(52, 58, 120, 96);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Textura radial das pás do turbofan com espiral central branca
function makeFanBladeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 128, 128);
    ctx.save();
    ctx.translate(64, 64);
    for (let i = 0; i < 22; i++) {
      ctx.rotate((Math.PI * 2) / 22);
      ctx.fillStyle = i % 2 === 0 ? '#334155' : '#1e293b';
      ctx.beginPath();
      ctx.moveTo(14, -4);
      ctx.lineTo(58, -7);
      ctx.lineTo(58, 5);
      ctx.lineTo(14, 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(3, 0, 8, 0, Math.PI * 1.45);
    ctx.stroke();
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

let cachedWingTex: THREE.CanvasTexture | null = null;
let cachedFanTex: THREE.CanvasTexture | null = null;

function getSharedWingTexture(): THREE.CanvasTexture {
  if (!cachedWingTex) cachedWingTex = makeWingTexture();
  return cachedWingTex;
}

function getSharedFanTexture(): THREE.CanvasTexture {
  if (!cachedFanTex) cachedFanTex = makeFanBladeTexture();
  return cachedFanTex;
}

export interface BuiltAircraftMesh {
  group: THREE.Group;
  rotors: THREE.Object3D[];
  fans: THREE.Object3D[];
  beacons: THREE.Object3D[];
  strobes: THREE.Object3D[];
  dispose: () => void;
}

export function buildDetailedAircraftMesh(
  family: AirframeFamily,
  livery: AirlineLivery,
  detail: 'high' | 'low' = 'high'
): BuiltAircraftMesh {
  const isHigh = detail === 'high';
  const group = new THREE.Group();
  const rotors: THREE.Object3D[] = [];
  const fans: THREE.Object3D[] = [];
  const beacons: THREE.Object3D[] = [];
  const strobes: THREE.Object3D[] = [];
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

  const plainFuseMat = trackMat(new THREE.MeshStandardMaterial({ color: livery.fuselageHex, metalness: 0.14, roughness: 0.25 }));
  let hullMat = plainFuseMat;
  if (isHigh) {
    const fuseTex = makeCurvedFuselageTexture(livery);
    textures.push(fuseTex);
    hullMat = trackMat(new THREE.MeshStandardMaterial({ map: fuseTex, metalness: 0.14, roughness: 0.24 }));
  }
  const wingTex = getSharedWingTexture();
  const fanTex = getSharedFanTexture();

  const wingMat = trackMat(
    isHigh
      ? new THREE.MeshStandardMaterial({ map: wingTex, metalness: 0.28, roughness: 0.32 })
      : new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.24, roughness: 0.36 })
  );
  const pylonMat = trackMat(new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.35, roughness: 0.34 }));
  const chromeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.88, roughness: 0.16 }));
  const engineMat = trackMat(new THREE.MeshStandardMaterial({ color: livery.engineHex, metalness: 0.28, roughness: 0.26 }));
  const fanMat = trackMat(new THREE.MeshStandardMaterial({ map: fanTex, metalness: 0.5, roughness: 0.35 }));
  const wingletMat = trackMat(new THREE.MeshStandardMaterial({ color: livery.wingletHex, metalness: 0.2, roughness: 0.32 }));
  const glassMat = trackMat(new THREE.MeshStandardMaterial({ color: '#0b172a', metalness: 0.85, roughness: 0.12, side: THREE.DoubleSide }));
  const darkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.6, roughness: 0.28 }));

  const tailTex = makeTailTexture(livery.tailHex, livery.tailAccentHex, livery.tailCode, livery.id === 'ryanair');
  textures.push(tailTex);
  const tailMat = trackMat(new THREE.MeshStandardMaterial({ map: tailTex, metalness: 0.14, roughness: 0.42 }));

  if (family === 'helicopter') {
    const cabin = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2.1, 22, 16)), tailMat);
    cabin.scale.set(0.84, 1.55, 0.88);
    group.add(cabin);

    const glass = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.42, 18, 12)), darkMat);
    glass.scale.set(0.95, 1.1, 0.85);
    glass.position.set(0, 1.15, 0.16);
    group.add(glass);

    const boom = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.44, 6.6, 14)), plainFuseMat);
    boom.position.set(0, -4.4, 0.32);
    group.add(boom);

    const hFin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.55, 0.12)), wingletMat);
    hFin.position.set(0, -6.5, 0.35);
    group.add(hFin);

    const vFin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.9, 1.45)), tailMat);
    vFin.position.set(0, -7.4, 0.85);
    vFin.rotation.x = -0.3;
    group.add(vFin);

    const rotorHub = new THREE.Group();
    rotorHub.position.set(0, 0.2, 2.0);
    const blade1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.5, 0.36, 0.06)), darkMat);
    const blade2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 11.5, 0.06)), darkMat);
    rotorHub.add(blade1, blade2);
    group.add(rotorHub);
    rotors.push(rotorHub);

    [-1.05, 1.05].forEach((x) => {
      const skid = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.1, 4.4, 10)), darkMat);
      skid.position.set(x, 0.1, -1.75);
      group.add(skid);
    });

    return {
      group,
      rotors,
      fans,
      beacons,
      strobes,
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
  const wingSpanHalf = isWide ? 11.6 : isProp ? 7.8 : 9.0;
  const rootChord = isWide ? 3.8 : isProp ? 2.05 : 3.0;
  const tipChord = isWide ? 1.05 : isProp ? 0.9 : 0.88;
  const tipSweepBack = isProp ? 0.45 : isWide ? 4.4 : 3.45;
  const dihedralRad = isProp ? 0.025 : 0.065;

  // Fuselagem curva com textura envolvente diretamente no casco (LOD alto: 36 seg; baixo: 12 seg)
  const fuselage = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(r, r * 0.96, fLen, isHigh ? 36 : 12)), hullMat);
  group.add(fuselage);

  if (isHigh) {
    // Carenagem ventral aerodinâmica da caixa central das asas + cúpula Satcom Wi-Fi dorsal
    const bellyFairing = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(r * 1.05, 22, 14)), plainFuseMat);
    bellyFairing.scale.set(1.06, 3.0, 0.52);
    bellyFairing.position.set(0, -0.35, -r * 0.48);
    group.add(bellyFairing);

    const satcomDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(r * 0.32, 14, 10)), plainFuseMat);
    satcomDome.scale.set(0.68, 2.35, 0.48);
    satcomDome.position.set(0, -halfLen * 0.18, r * 0.96);
    group.add(satcomDome);
  }

  const dorsalBeacon = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.16, 6, 6)),
    trackMat(new THREE.MeshBasicMaterial({ color: '#ff2d20' }))
  );
  dorsalBeacon.position.set(0, halfLen * 0.22, r * 1.02);
  group.add(dorsalBeacon);
  beacons.push(dorsalBeacon);

  // Corcova superior caraterística do Boeing 747 com proa arredondada
  if (is747) {
    const hump = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(r * 0.88, isHigh ? 24 : 12, isHigh ? 16 : 8)), plainFuseMat);
    hump.scale.set(0.86, 3.3, 0.78);
    hump.position.set(0, halfLen * 0.44, r * 0.48);
    group.add(hump);
  }

  // Nariz ogiva elíptica suave tangente à fuselagem (+Y)
  const noseLen = isBoeing ? 3.9 : 3.55;
  const nosePts: THREE.Vector2[] = [];
  const noseSegs = isHigh ? 14 : 6;
  for (let i = 0; i <= noseSegs; i++) {
    const t = i / noseSegs;
    const rad = t === 1 ? 0.04 : r * Math.pow(Math.max(0.001, 1 - Math.pow(t, 2.15)), 0.52);
    nosePts.push(new THREE.Vector2(rad, t * noseLen));
  }
  const noseGeo = trackGeo(new THREE.LatheGeometry(nosePts, isHigh ? 32 : 12));
  const nose = new THREE.Mesh(noseGeo, plainFuseMat);
  nose.position.set(0, halfLen - 0.02, 0);
  group.add(nose);

  if (isHigh) {
    // Anel sutil do radome + para-brisas envolvente perfeitamente embutido na curvatura do nariz
    const radomeSeam = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(r * 0.52, 0.024, 8, 24)), pylonMat);
    radomeSeam.rotation.x = Math.PI / 2;
    radomeSeam.position.set(0, halfLen + noseLen * 0.66, 0);
    group.add(radomeSeam);

    const windshieldSleeve = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(r * 0.97, r * 1.015, noseLen * 0.2, 20, 1, true, -Math.PI * 0.38, Math.PI * 0.76)),
      glassMat
    );
    windshieldSleeve.position.set(0, halfLen + noseLen * 0.245, 0);
    group.add(windshieldSleeve);

    [-0.23, 0, 0.23].forEach((postAng) => {
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, noseLen * 0.21, 0.06)), plainFuseMat);
      post.position.set(Math.sin(postAng) * r * 0.995, halfLen + noseLen * 0.245, Math.cos(postAng) * r * 0.995);
      post.rotation.set(-0.22, 0, -postAng);
      group.add(post);
    });
  }

  // Cone de cauda ogiva suavizado (-Y)
  const tailLen = 3.85;
  const tailPts: THREE.Vector2[] = [];
  const tailSegs = isHigh ? 12 : 5;
  for (let i = tailSegs; i >= 0; i--) {
    const t = i / tailSegs;
    const rad = r * 0.96 * Math.pow(1 - t * 0.84, 0.78);
    tailPts.push(new THREE.Vector2(rad, -t * tailLen));
  }
  const tailConeGeo = trackGeo(new THREE.LatheGeometry(tailPts, isHigh ? 28 : 12));
  const tailCone = new THREE.Mesh(tailConeGeo, plainFuseMat);
  tailCone.position.set(0, -halfLen + 0.04, 0.16);
  tailCone.rotation.x = 0.055;
  group.add(tailCone);

  const apuExhaust = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(r * 0.11, r * 0.16, 0.45, 12)), darkMat);
  apuExhaust.position.set(0, -halfLen - tailLen + 0.1, 0.36);
  group.add(apuExhaust);

  // Helper para criar superfícies aerodinâmicas afiladas com UVs alinhadas à flecha da asa
  const makeSweptWingGeo = (side: 1 | -1, span: number, rChord: number, tChord: number, sweepBack: number, thick: number) => {
    const shape = new THREE.Shape();
    const x0 = side * (r * 0.45);
    const x1 = side * span;
    const lead0 = 1.2;
    const trail0 = lead0 - rChord;
    const lead1 = lead0 - sweepBack;
    const trail1 = lead1 - tChord;
    shape.moveTo(x0, lead0);
    if (side === 1) {
      shape.lineTo(x1, lead1);
      shape.lineTo(x1, trail1);
      shape.lineTo(x0, trail0);
    } else {
      shape.lineTo(x0, trail0);
      shape.lineTo(x1, trail1);
      shape.lineTo(x1, lead1);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: thick,
      bevelEnabled: isHigh,
      bevelThickness: thick * 0.48,
      bevelSize: 0.12,
      bevelSegments: isHigh ? 2 : 1
    });
    geo.translate(0, 0, -thick * 0.5);

    const wPos = geo.getAttribute('position') as THREE.BufferAttribute;
    const wUv = geo.getAttribute('uv') as THREE.BufferAttribute;
    const spanDist = Math.abs(x1 - x0) || 1;
    for (let i = 0; i < wPos.count; i++) {
      const px = wPos.getX(i);
      const py = wPos.getY(i);
      const u = Math.max(0, Math.min(1, (Math.abs(px) - Math.abs(x0)) / spanDist));
      const localLead = lead0 - u * sweepBack;
      const localChord = rChord + u * (tChord - rChord);
      const v = Math.max(0, Math.min(1, (py - (localLead - localChord)) / (localChord || 1)));
      wUv.setXY(i, u, v);
    }
    wUv.needsUpdate = true;
    return trackGeo(geo);
  };

  // Asas principais em flecha afilada com diedro real e carenagens aerodinâmicas dos flaps
  const wingZ = isProp ? r * 0.82 : -r * 0.24;
  const leftWing = new THREE.Mesh(makeSweptWingGeo(-1, wingSpanHalf, rootChord, tipChord, tipSweepBack, 0.16), wingMat);
  leftWing.position.set(0, -0.35, wingZ);
  leftWing.rotation.y = -dihedralRad;
  group.add(leftWing);

  const rightWing = new THREE.Mesh(makeSweptWingGeo(1, wingSpanHalf, rootChord, tipChord, tipSweepBack, 0.16), wingMat);
  rightWing.position.set(0, -0.35, wingZ);
  rightWing.rotation.y = dihedralRad;
  group.add(rightWing);

  if (!isProp && isHigh) {
    const fairingGeo = trackGeo(new THREE.SphereGeometry(0.18, 10, 8));
    [-1, 1].forEach((side) => {
      [0.34, 0.56, 0.76].forEach((frac) => {
        const fx = side * wingSpanHalf * frac;
        const fy = -0.35 + (1.2 - frac * tipSweepBack) - (rootChord + frac * (tipChord - rootChord)) * 0.85;
        const fz = wingZ + Math.sin(dihedralRad) * wingSpanHalf * frac - 0.15;
        const fairing = new THREE.Mesh(fairingGeo, pylonMat);
        fairing.scale.set(0.85, 4.2, 0.78);
        fairing.position.set(fx, fy, fz);
        group.add(fairing);
      });
    });
  }

  const tipX = wingSpanHalf * 0.99;
  const tipMidY = -0.35 + (1.2 - tipSweepBack - tipChord * 0.5);
  const tipZ = wingZ + Math.sin(dihedralRad) * wingSpanHalf;

  // Winglets/Sharklets afilados e inclinados para fora
  if (!isProp) {
    const wlShape = new THREE.Shape();
    wlShape.moveTo(0.45, 0);
    wlShape.lineTo(0.05, 1.38);
    wlShape.lineTo(-0.36, 1.38);
    wlShape.lineTo(-0.45, 0);
    wlShape.closePath();
    const wlGeo = new THREE.ExtrudeGeometry(wlShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.04,
      bevelSegments: 2
    });
    wlGeo.translate(0, 0, -0.03);
    wlGeo.rotateX(Math.PI / 2);
    wlGeo.rotateZ(Math.PI / 2);
    trackGeo(wlGeo);

    [-1, 1].forEach((side) => {
      const upperWl = new THREE.Mesh(wlGeo, wingletMat);
      upperWl.position.set(side * tipX, tipMidY, tipZ - 0.05);
      upperWl.rotation.y = side * 0.24;
      group.add(upperWl);

      if (isBoeing) {
        const lowerWl = new THREE.Mesh(wlGeo, wingletMat);
        lowerWl.scale.set(0.85, 0.72, -0.58);
        lowerWl.position.set(side * tipX, tipMidY - 0.08, tipZ - 0.04);
        lowerWl.rotation.y = -side * 0.24;
        group.add(lowerWl);
      }
    });
  }

  // Motores com nacela aerodinâmica (LatheGeometry) + pilone até à asa
  const engR = isWide ? 0.76 : isProp ? 0.38 : 0.55;
  const engPositions: Array<[number, number, number]> = isQuad
    ? [
        [-3.5, 0.45, wingZ - 0.48],
        [3.5, 0.45, wingZ - 0.48],
        [-6.8, -0.85, wingZ - 0.3],
        [6.8, -0.85, wingZ - 0.3]
      ]
    : isTTail
    ? [
        [-r - 0.56, -halfLen + 0.9, 0.38],
        [r + 0.56, -halfLen + 0.9, 0.38]
      ]
    : [
        [-wingSpanHalf * 0.36, 0.25, isProp ? wingZ - 0.16 : wingZ - 0.48],
        [wingSpanHalf * 0.36, 0.25, isProp ? wingZ - 0.16 : wingZ - 0.48]
      ];

  const nacellePts: THREE.Vector2[] = [
    new THREE.Vector2(engR * 0.68, -1.35),
    new THREE.Vector2(engR * 0.92, -0.75),
    new THREE.Vector2(engR * 1.03, 0.15),
    new THREE.Vector2(engR * 0.98, 1.05),
    new THREE.Vector2(engR * 0.8, 1.32),
    new THREE.Vector2(engR * 0.64, 1.22)
  ];
  const nacelleGeo = trackGeo(new THREE.LatheGeometry(nacellePts, isHigh ? 24 : 10));
  const chromeLipGeo = isHigh ? trackGeo(new THREE.TorusGeometry(engR * 0.72, engR * 0.11, 10, 22)) : null;
  if (chromeLipGeo) chromeLipGeo.rotateX(Math.PI / 2);
  const exhaustPlugGeo = isHigh ? trackGeo(new THREE.ConeGeometry(engR * 0.38, 0.85, 16)) : null;
  if (exhaustPlugGeo) exhaustPlugGeo.rotateZ(Math.PI);

  engPositions.forEach(([ex, ey, ez]) => {
    const eng = new THREE.Mesh(nacelleGeo, engineMat);
    eng.position.set(ex, ey, ez);
    group.add(eng);

    if (isHigh && chromeLipGeo && exhaustPlugGeo) {
      const lip = new THREE.Mesh(chromeLipGeo, chromeMat);
      lip.position.set(ex, ey + 1.24, ez);
      group.add(lip);

      const fanDisk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(engR * 0.68, engR * 0.68, 0.12, 18)), fanMat);
      fanDisk.position.set(ex, ey + 1.05, ez);
      group.add(fanDisk);
      fans.push(fanDisk);

      const exhaustPlug = new THREE.Mesh(exhaustPlugGeo, darkMat);
      exhaustPlug.position.set(ex, ey - 1.48, ez);
      group.add(exhaustPlug);
    }

    if (!isTTail && !isProp) {
      const pylon = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 1.85, 0.72)), pylonMat);
      pylon.position.set(ex, ey - 0.15, ez + engR * 0.72);
      group.add(pylon);
    }

    if (isProp) {
      const propGroup = new THREE.Group();
      propGroup.position.set(ex, ey + 1.38, ez);
      const b1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.07, 0.2)), darkMat);
      const b2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.2, 0.07, 2.2)), darkMat);
      propGroup.add(b1, b2);
      group.add(propGroup);
      rotors.push(propGroup);
    }
  });

  // Estabilizador vertical afilado em flecha com mapeamento UV perfeito dos dois lados
  const vH = isWide ? 4.1 : 3.25;
  const vBaseChord = isWide ? 3.4 : 2.75;
  const vTipChord = isWide ? 1.35 : 1.05;
  const vSweep = isWide ? 2.15 : 1.75;
  const vShape = new THREE.Shape();
  vShape.moveTo(vBaseChord * 0.55, 0);
  vShape.lineTo(vBaseChord * 0.55 - vSweep, vH);
  vShape.lineTo(vBaseChord * 0.55 - vSweep - vTipChord, vH);
  vShape.lineTo(-vBaseChord * 0.45, 0);
  vShape.closePath();

  const vStabGeo = new THREE.ExtrudeGeometry(vShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2
  });
  vStabGeo.translate(0, 0, -0.08);
  vStabGeo.rotateX(Math.PI / 2);
  vStabGeo.rotateZ(Math.PI / 2);

  // Normaliza UVs no estabilizador vertical para exibir o logótipo sem espelhamento em ambos os flancos
  const posAttr = vStabGeo.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = vStabGeo.getAttribute('normal') as THREE.BufferAttribute;
  const uvAttr = vStabGeo.getAttribute('uv') as THREE.BufferAttribute;
  const minY = -vBaseChord * 0.45 - 0.1;
  const spanY = vBaseChord + 0.2;
  for (let i = 0; i < posAttr.count; i++) {
    const py = posAttr.getY(i);
    const pz = posAttr.getZ(i);
    const nx = normAttr.getX(i);
    const rawU = Math.max(0, Math.min(1, (py - minY) / spanY));
    const u = nx < 0 ? 1 - rawU : rawU;
    const v = Math.max(0, Math.min(1, pz / vH));
    uvAttr.setXY(i, u, v);
  }
  uvAttr.needsUpdate = true;
  trackGeo(vStabGeo);

  const vStab = new THREE.Mesh(vStabGeo, tailMat);
  vStab.position.set(0, -halfLen - 0.75, r * 0.78);
  group.add(vStab);

  // Estabilizadores horizontais em flecha afilada (em cima se T-Tail)
  const hSpanHalf = isWide ? 3.8 : 2.85;
  const hZ = isTTail ? r * 0.78 + vH * 0.92 : 0.34;
  const hY = isTTail ? -halfLen - 0.75 - vSweep * 0.85 : -halfLen - 1.15;
  const leftHStab = new THREE.Mesh(makeSweptWingGeo(-1, hSpanHalf, 1.55, 0.62, 1.05, 0.1), wingMat);
  leftHStab.position.set(0, hY, hZ);
  leftHStab.rotation.y = -0.04;
  group.add(leftHStab);

  const rightHStab = new THREE.Mesh(makeSweptWingGeo(1, hSpanHalf, 1.55, 0.62, 1.05, 0.1), wingMat);
  rightHStab.position.set(0, hY, hZ);
  rightHStab.rotation.y = 0.04;
  group.add(rightHStab);

  // Luzes de navegação nas pontas das asas
  const portLight = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.22, 8, 8)), trackMat(new THREE.MeshBasicMaterial({ color: '#ff3b30' })));
  portLight.position.set(-tipX, tipMidY, tipZ);
  group.add(portLight);

  const stbdLight = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.22, 8, 8)), trackMat(new THREE.MeshBasicMaterial({ color: '#34c759' })));
  stbdLight.position.set(tipX, tipMidY, tipZ);
  group.add(stbdLight);

  const strobeMat = trackMat(new THREE.MeshBasicMaterial({ color: '#f8fafc' }));
  const strobeL = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.2, 8, 8)), strobeMat);
  strobeL.position.set(-tipX, tipMidY - 0.18, tipZ + 0.04);
  group.add(strobeL);
  const strobeR = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.2, 8, 8)), strobeMat);
  strobeR.position.set(tipX, tipMidY - 0.18, tipZ + 0.04);
  group.add(strobeR);
  strobes.push(strobeL, strobeR);

  return {
    group,
    rotors,
    fans,
    beacons,
    strobes,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    }
  };
}
