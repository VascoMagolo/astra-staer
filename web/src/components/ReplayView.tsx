import { useState, ChangeEvent } from 'react';
import { History, Upload, Play, Database } from 'lucide-react';
import { SnapshotFrame, AircraftTelemetry } from '../../../shared/types';
import { staerApi } from '../../../shared/api';
import { STATION_COORDINATES, haversineDistanceKm, kmToNauticalMiles } from '../../../shared/radioMath';
import { ThemeTokens } from '../theme';

interface Props {
  theme: ThemeTokens;
  onStartReplay: (frames: SnapshotFrame[], label: string) => void;
}

export default function ReplayView({ theme, onStartReplay }: Props): JSX.Element {
  const [loading, setLoading] = useState(false);
  const [frames, setFrames] = useState<SnapshotFrame[]>([]);
  const [statusMsg, setStatusMsg] = useState<string>('');

  const loadFromServer = async () => {
    setLoading(true);
    setStatusMsg('');
    try {
      const data = await staerApi.getSnapshots(35);
      setFrames(data);
      if (data.length === 0) {
        setStatusMsg('Sem snapshots gravados no servidor/Supabase neste momento. Pode importar um ficheiro aircraft.json local.');
      }
    } catch {
      setStatusMsg('Erro ao contactar histórico do servidor.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        let importedFrames: SnapshotFrame[] = [];

        const normalizeAc = (ac: any): AircraftTelemetry | null => {
          const hex = String(ac.hex || '').trim().toLowerCase();
          if (!hex) return null;
          const lat = typeof ac.lat === 'number' ? ac.lat : null;
          const lon = typeof ac.lon === 'number' ? ac.lon : null;
          const distKm =
            lat !== null && lon !== null
              ? Math.round(haversineDistanceKm(STATION_COORDINATES.lat, STATION_COORDINATES.lon, lat, lon) * 100) / 100
              : null;
          return {
            hex,
            callsign: ac.flight ? String(ac.flight).trim() || null : ac.callsign || null,
            lat,
            lon,
            altitude: typeof ac.altitude === 'number' ? ac.altitude : null,
            speed: typeof ac.speed === 'number' ? Math.round(ac.speed) : null,
            track: typeof ac.track === 'number' ? ac.track : null,
            vert_rate: typeof ac.vert_rate === 'number' ? ac.vert_rate : null,
            squawk: ac.squawk || null,
            rssi: typeof ac.rssi === 'number' ? ac.rssi : -30.0,
            distance_km: distKm,
            distance_nm: distKm !== null ? Math.round(kmToNauticalMiles(distKm) * 10) / 10 : null,
            azimuth: null,
            elevation: null,
            p_norm: null,
            model: ac.model || ac.desc || null,
            type_code: ac.type_code || ac.t || null,
            registration: ac.registration || ac.r || null,
            source: 'offline_import'
          };
        };

        if (Array.isArray(parsed)) {
          importedFrames = parsed.map((item: any, idx: number) => {
            const list = Array.isArray(item.aircraft) ? item.aircraft.map(normalizeAc).filter(Boolean) : [];
            return {
              id: item.id || idx,
              recorded_at: item.recorded_at || new Date().toISOString(),
              aircraft_count: list.length,
              aircraft: list as AircraftTelemetry[]
            };
          });
        } else if (Array.isArray(parsed.aircraft)) {
          const list = parsed.aircraft.map(normalizeAc).filter(Boolean) as AircraftTelemetry[];
          importedFrames = [
            {
              id: 'offline-1',
              recorded_at: parsed.now ? new Date(parsed.now * 1000).toISOString() : new Date().toISOString(),
              aircraft_count: list.length,
              aircraft: list
            }
          ];
        }

        if (importedFrames.length > 0) {
          onStartReplay(importedFrames, `Ficheiro: ${file.name}`);
        } else {
          setStatusMsg('O ficheiro JSON não contém registos de aeronaves reconhecidos.');
        }
      } catch {
        setStatusMsg('Ficheiro JSON inválido.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div style={{ flex: 1, height: '100%', overflowY: 'auto', backgroundColor: theme.bgApp, padding: 20 }}>
      <div style={{ maxWidth: 900, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div
          style={{
            backgroundColor: theme.bgSurface,
            border: `1px solid ${theme.border}`,
            borderRadius: 12,
            padding: '20px 24px'
          }}
        >
          <h2 style={{ margin: 0, fontSize: '1.15rem', color: theme.textPrimary, display: 'flex', alignItems: 'center', gap: 8 }}>
            <History size={20} color={theme.accent} /> Replay Histórico & Demonstração Offline (UC09 / UC10)
          </h2>
          <p style={{ margin: '6px 0 18px 0', fontSize: '0.84rem', color: theme.textSecondary }}>
            Reproduza os snapshots gravados no servidor/Supabase a cada minuto ou carregue um ficheiro <code>aircraft.json</code> local para apresentação sem ligação à internet.
          </p>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button
              onClick={loadFromServer}
              disabled={loading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 16px',
                borderRadius: 8,
                border: 'none',
                backgroundColor: theme.accent,
                color: theme.accentText,
                fontWeight: 600,
                fontSize: '0.84rem',
                cursor: 'pointer'
              }}
            >
              <Database size={16} />
              {loading ? 'A carregar histórico...' : 'Carregar Snapshots Gravados (Nuvem / BD)'}
            </button>

            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 16px',
                borderRadius: 8,
                border: `1px solid ${theme.border}`,
                backgroundColor: theme.bgElevated,
                color: theme.textPrimary,
                fontWeight: 600,
                fontSize: '0.84rem',
                cursor: 'pointer'
              }}
            >
              <Upload size={16} />
              Importar JSON Offline (aircraft.json)
              <input id="staer-replay-file" name="replayFile" type="file" accept=".json,application/json" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>
          </div>

          {statusMsg && (
            <div style={{ marginTop: 14, fontSize: '0.8rem', color: theme.warning }}>
              {statusMsg}
            </div>
          )}
        </div>

        {frames.length > 0 && (
          <div
            style={{
              backgroundColor: theme.bgSurface,
              border: `1px solid ${theme.border}`,
              borderRadius: 12,
              padding: '18px 22px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: '0.95rem', fontWeight: 700, color: theme.textPrimary }}>
                  {frames.length} Snapshots Prontos para Reprodução
                </div>
                <div style={{ fontSize: '0.78rem', color: theme.textSecondary }}>
                  De {new Date(frames[0].recorded_at).toLocaleString()} até{' '}
                  {new Date(frames[frames.length - 1].recorded_at).toLocaleString()}
                </div>
              </div>
              <button
                onClick={() => onStartReplay(frames, 'Histórico Gravado')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '9px 18px',
                  borderRadius: 8,
                  border: 'none',
                  backgroundColor: theme.success,
                  color: '#fff',
                  fontWeight: 600,
                  fontSize: '0.84rem',
                  cursor: 'pointer'
                }}
              >
                <Play size={15} /> Iniciar Replay no Mapa
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
