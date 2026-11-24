import { useState, useEffect, useCallback } from 'react';
import { AircraftTelemetry, FilterParams } from '../../shared/types';
import { staerApi } from '../../shared/api';
import FlightRadarMap from './components/FlightRadarMap';
import ThreeRadarScope from './components/ThreeRadarScope';
import FlightDrawer from './components/FlightDrawer';

export default function App(): JSX.Element {
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [aircraft, setAircraft] = useState<AircraftTelemetry[]>([]);
  const [selectedHex, setSelectedHex] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [altitudeFilter, setAltitudeFilter] = useState<'all' | 'low' | 'high'>('all');
  const [isLive, setIsLive] = useState<boolean>(true);

  // Polling em tempo real da telemetria a cada 2.5 segundos
  useEffect(() => {
    let isMounted = true;

    const fetchTelemetry = async () => {
      try {
        const filters: FilterParams = {};
        if (altitudeFilter === 'low') filters.max_alt = 10000;
        if (altitudeFilter === 'high') filters.min_alt = 10000;

        const res = await staerApi.getLiveTraffic(filters);
        if (isMounted) {
          setAircraft(res && Array.isArray(res.aircraft) ? res.aircraft : []);
          setIsLive(true);
        }
      } catch (err) {
        if (isMounted) {
          setIsLive(false);
        }
      }
    };

    fetchTelemetry();
    const interval = setInterval(fetchTelemetry, 2500);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [altitudeFilter]);

  const handleSelectAircraft = useCallback((hex: string) => {
    setSelectedHex(hex);
  }, []);

  const filteredAircraft = (aircraft || []).filter((ac) => {
    if (!ac || !ac.hex) return false;
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (ac.callsign && ac.callsign.toLowerCase().includes(q)) || ac.hex.toLowerCase().includes(q);
  });

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden', backgroundColor: '#090c15' }}>
      {/* TOPBAR SÓBRIA (LINEAR/APPLE GLASS) */}
      <header
        style={{
          position: 'absolute',
          top: 14,
          left: 14,
          right: 14,
          height: 52,
          zIndex: 1000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'rgba(13, 17, 28, 0.82)',
          backdropFilter: 'blur(16px) saturate(110%)',
          WebkitBackdropFilter: 'blur(16px) saturate(110%)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: 14,
          padding: '0 16px',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.35)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: '0.95rem', fontWeight: 700, letterSpacing: '-0.025em', color: '#f4f4f6' }}>
            STAER
          </span>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: '0.72rem',
              fontWeight: 500,
              color: '#9da3ae',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              padding: '2px 8px',
              borderRadius: 9999
            }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                backgroundColor: isLive ? '#22c55e' : '#eab308'
              }}
            />
            {isLive ? '1090 MHz Live' : 'Offline'}
          </div>
          <span style={{ fontSize: '0.78rem', color: '#6b7280' }}>
            Antena DEE / ISEP (41.1785° N, -8.6080° W)
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <input
            type="text"
            placeholder="Filtrar voo, hex, TAP..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              color: '#f4f4f6',
              fontSize: '0.82rem',
              height: 32,
              width: 210,
              padding: '0 12px',
              borderRadius: 10,
              outline: 'none'
            }}
          />

          {/* Segmented Control */}
          <div
            style={{
              display: 'flex',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: 10,
              padding: 2,
              gap: 2
            }}
          >
            <button
              onClick={() => setViewMode('2d')}
              style={{
                background: viewMode === '2d' ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                color: viewMode === '2d' ? '#f4f4f6' : '#9da3ae',
                fontWeight: viewMode === '2d' ? 600 : 500,
                border: 'none',
                padding: '4px 12px',
                height: 28,
                borderRadius: 6,
                fontSize: '0.78rem',
                cursor: 'pointer'
              }}
            >
              Mapa 2D
            </button>
            <button
              onClick={() => setViewMode('3d')}
              style={{
                background: viewMode === '3d' ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                color: viewMode === '3d' ? '#f4f4f6' : '#9da3ae',
                fontWeight: viewMode === '3d' ? 600 : 500,
                border: 'none',
                padding: '4px 12px',
                height: 28,
                borderRadius: 6,
                fontSize: '0.78rem',
                cursor: 'pointer'
              }}
            >
              Radar 3D
            </button>
          </div>
        </div>
      </header>

      {/* VISTA CARTOGRÁFICA 2D OU RADAR 3D THREE.JS */}
      {viewMode === '2d' ? (
        <FlightRadarMap
          aircraft={filteredAircraft}
          selectedHex={selectedHex}
          onSelectAircraft={handleSelectAircraft}
        />
      ) : (
        <ThreeRadarScope aircraft={filteredAircraft} />
      )}

      {/* PAINEL LATERAL DE DETALHES DE VOO */}
      {selectedHex && (
        <FlightDrawer
          hex={selectedHex}
          aircraft={aircraft.find((a) => a && a.hex === selectedHex)}
          onClose={() => setSelectedHex(null)}
        />
      )}

      {/* FLOATING HUD INFERIOR */}
      <footer
        style={{
          position: 'absolute',
          bottom: 16,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 1000,
          height: 38,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          background: 'rgba(13, 17, 28, 0.82)',
          backdropFilter: 'blur(16px) saturate(110%)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          borderRadius: 9999,
          padding: '0 16px',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.35)',
          fontSize: '0.78rem',
          color: '#9da3ae'
        }}
      >
        <span>
          Em contacto: <strong style={{ color: '#f4f4f6', fontWeight: 600 }}>{filteredAircraft.length}</strong>
        </span>
        <div style={{ width: 1, height: 14, backgroundColor: 'rgba(255, 255, 255, 0.08)' }} />
        <button
          onClick={() => setAltitudeFilter('all')}
          style={{
            background: altitudeFilter === 'all' ? 'rgba(255, 255, 255, 0.12)' : 'transparent',
            color: altitudeFilter === 'all' ? '#f4f4f6' : '#9da3ae',
            fontWeight: altitudeFilter === 'all' ? 600 : 500,
            border: 'none',
            padding: '3px 8px',
            borderRadius: 9999,
            fontSize: '0.74rem',
            cursor: 'pointer'
          }}
        >
          Todos
        </button>
        <button
          onClick={() => setAltitudeFilter('low')}
          style={{
            background: altitudeFilter === 'low' ? 'rgba(255, 255, 255, 0.12)' : 'transparent',
            color: altitudeFilter === 'low' ? '#f4f4f6' : '#9da3ae',
            fontWeight: altitudeFilter === 'low' ? 600 : 500,
            border: 'none',
            padding: '3px 8px',
            borderRadius: 9999,
            fontSize: '0.74rem',
            cursor: 'pointer'
          }}
        >
          &lt; 10k ft
        </button>
        <button
          onClick={() => setAltitudeFilter('high')}
          style={{
            background: altitudeFilter === 'high' ? 'rgba(255, 255, 255, 0.12)' : 'transparent',
            color: altitudeFilter === 'high' ? '#f4f4f6' : '#9da3ae',
            fontWeight: altitudeFilter === 'high' ? 600 : 500,
            border: 'none',
            padding: '3px 8px',
            borderRadius: 9999,
            fontSize: '0.74rem',
            cursor: 'pointer'
          }}
        >
          &gt; 10k ft
        </button>
      </footer>
    </div>
  );
}
