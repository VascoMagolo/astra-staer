import { useState, useEffect } from 'react';
import { X, Crosshair, Route as RouteIcon, Navigation, CloudSun, Radio, Download, Compass } from 'lucide-react';
import { AircraftTelemetry, AircraftEnrichedDetails, WeatherReport } from '../../../shared/types';
import { staerApi } from '../../../shared/api';
import { haversineDistanceKm, kmToNauticalMiles, calculateAzimuthDeg } from '../../../shared/radioMath';
import { ThemeTokens } from '../theme';

interface Props {
  hex: string;
  aircraft?: AircraftTelemetry;
  details: AircraftEnrichedDetails | null;
  loading: boolean;
  theme: ThemeTokens;
  followSelected: boolean;
  userLocation: { lat: number; lon: number } | null;
  onToggleFollow: () => void;
  onClose: () => void;
  onFocusRoute?: () => void;
  onOpenSim3D?: () => void;
}

export default function FlightDrawer({
  hex,
  aircraft,
  details,
  loading,
  theme,
  followSelected,
  userLocation,
  onToggleFollow,
  onClose,
  onFocusRoute,
  onOpenSim3D
}: Props): JSX.Element {
  const [imgFailed, setImgFailed] = useState(false);
  const [metarMap, setMetarMap] = useState<Record<string, WeatherReport>>({});

  useEffect(() => {
    setImgFailed(false);
  }, [hex, details?.photo?.image_url]);

  // Busca automática de METAR ao vivo dos aeroportos de Origem e Destino (AviationWeather.gov)
  useEffect(() => {
    const icaos = [details?.route?.origin?.icao, details?.route?.destination?.icao].filter(
      (s): s is string => Boolean(s && s.length >= 3)
    );
    if (!icaos.length) {
      setMetarMap({});
      return;
    }
    let cancelled = false;
    staerApi.getMetar(icaos).then((list) => {
      if (cancelled) return;
      const map: Record<string, WeatherReport> = {};
      list.forEach((m) => {
        if (m.airport_icao) map[m.airport_icao.toUpperCase()] = m;
      });
      setMetarMap(map);
    });

    return () => {
      cancelled = true;
    };
  }, [details?.route?.origin?.icao, details?.route?.destination?.icao]);

  const meta = details?.metadata;
  const registration = meta?.registration || aircraft?.registration || '';
  const typeCode = meta?.type_code || aircraft?.type_code || '';
  const manufacturer = meta?.manufacturer || '';
  const rawModel = meta?.model || aircraft?.model || '';
  const specificAircraft =
    manufacturer && rawModel && !rawModel.toLowerCase().includes(manufacturer.toLowerCase())
      ? `${manufacturer} ${rawModel}`
      : rawModel || (typeCode ? `Tipo ICAO ${typeCode}` : 'A identificar modelo...');
  const operator =
    meta?.operator || details?.route?.airline_name || aircraft?.operator || aircraft?.origin_country || 'Operador privado';

  const origin = details?.route?.origin;
  const dest = details?.route?.destination;
  const hasRoute = Boolean(origin && dest);
  const origMetar = origin?.icao ? metarMap[origin.icao.toUpperCase()] : undefined;
  const destMetar = dest?.icao ? metarMap[dest.icao.toUpperCase()] : undefined;

  const photoUrl = !imgFailed ? details?.photo?.image_url : null;
  const isEmergency = Boolean(aircraft?.squawk && ['7700', '7600', '7500'].includes(aircraft.squawk));

  // Distância e Azimute até à Posição GPS do Utilizador (US05)
  let userDistNm: number | null = null;
  let userAzimuth: number | null = null;
  if (userLocation && aircraft && typeof aircraft.lat === 'number' && typeof aircraft.lon === 'number') {
    const km = haversineDistanceKm(userLocation.lat, userLocation.lon, aircraft.lat, aircraft.lon);
    userDistNm = Math.round(kmToNauticalMiles(km) * 10) / 10;
    userAzimuth = Math.round(calculateAzimuthDeg(userLocation.lat, userLocation.lon, aircraft.lat, aircraft.lon));
  }

  // Pontos para o mini-gráfico de perfil de altitude
  const trailPts = (details?.trail || []).filter((t) => typeof t.alt === 'number');
  let sparklinePath = '';
  if (trailPts.length >= 2) {
    const alts = trailPts.map((p) => p.alt as number);
    const minA = Math.min(...alts);
    const maxA = Math.max(...alts);
    const span = Math.max(100, maxA - minA);
    sparklinePath = alts
      .map((a, i) => {
        const x = (i / (alts.length - 1)) * 290;
        const y = 36 - ((a - minA) / span) * 28;
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }

  const exportTrail = (fmt: 'kml' | 'geojson') => {
    const pts = trailPts.length
      ? trailPts
      : aircraft && typeof aircraft.lat === 'number' && typeof aircraft.lon === 'number'
      ? [{ lat: aircraft.lat, lon: aircraft.lon, alt: aircraft.altitude ?? 0, ts: Math.floor(Date.now() / 1000) }]
      : [];
    if (!pts.length) return;
    const cs = aircraft?.callsign || hex.toUpperCase();
    let content = '';
    let mime = 'application/json';
    if (fmt === 'geojson') {
      content = JSON.stringify(
        {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: { hex, callsign: cs, model: specificAircraft, registration },
              geometry: {
                type: 'LineString',
                coordinates: pts.map((p) => [p.lon, p.lat, Math.round((p.alt ?? 0) * 0.3048)])
              }
            }
          ]
        },
        null,
        2
      );
    } else {
      mime = 'application/vnd.google-earth.kml+xml';
      const coords = pts.map((p) => `${p.lon},${p.lat},${Math.round((p.alt ?? 0) * 0.3048)}`).join(' ');
      content = `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>${cs}</name><LineString><altitudeMode>absolute</altitudeMode><coordinates>${coords}</coordinates></LineString></Placemark></Document></kml>`;
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `staer_${cs}_${hex}.${fmt}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <aside
      style={{
        position: 'absolute',
        top: 12,
        left: 12,
        bottom: 12,
        width: 'min(368px, calc(100% - 24px))',
        zIndex: 1000,
        backgroundColor: theme.bgSurface,
        border: `1px solid ${theme.border}`,
        borderRadius: 12,
        boxShadow: theme.shadow,
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto'
      }}
    >
      {/* FOTO REAL DA AERONAVE */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: 142,
          backgroundColor: theme.bgElevated,
          borderBottom: `1px solid ${theme.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          flexShrink: 0
        }}
      >
        {loading && !photoUrl ? (
          <div style={{ color: theme.textMuted, fontSize: '0.8rem' }}>A procurar registo fotográfico real...</div>
        ) : photoUrl ? (
          <img
            src={photoUrl}
            alt={`${aircraft?.callsign || hex} - ${specificAircraft}`}
            onError={() => setImgFailed(true)}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        ) : (
          <div style={{ textAlign: 'center', padding: 16, color: theme.textSecondary, fontSize: '0.78rem' }}>
            Sem fotografia pública registada para {registration || hex.toUpperCase()}
          </div>
        )}

        <button
          onClick={onClose}
          aria-label="Fechar painel"
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            width: 30,
            height: 30,
            borderRadius: '50%',
            border: 'none',
            backgroundColor: 'rgba(15, 15, 15, 0.72)',
            color: '#fff',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <X size={16} />
        </button>

        {typeCode && (
          <div
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              fontSize: '0.72rem',
              fontWeight: 700,
              fontFamily: 'monospace',
              backgroundColor: theme.accent,
              color: theme.accentText,
              padding: '3px 8px',
              borderRadius: 6
            }}
          >
            {typeCode}
          </div>
        )}

        {photoUrl && details?.photo && (
          <div
            style={{
              position: 'absolute',
              bottom: 6,
              left: 8,
              fontSize: '0.66rem',
              color: '#f1f3f4',
              backgroundColor: 'rgba(15, 15, 15, 0.72)',
              padding: '2px 7px',
              borderRadius: 4
            }}
          >
            Foto: {details.photo.photographer}
          </div>
        )}
      </div>

      <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* ALERTA EMERGÊNCIA */}
        {isEmergency && (
          <div
            style={{
              backgroundColor: 'rgba(234, 67, 53, 0.14)',
              border: `1px solid ${theme.danger}`,
              color: theme.danger,
              padding: '8px 12px',
              borderRadius: 8,
              fontSize: '0.78rem',
              fontWeight: 600
            }}
          >
            Alerta Squawk {aircraft?.squawk} ativo nesta aeronave
          </div>
        )}

        {/* CABEÇALHO DO VOO + AÇÕES */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <h2 style={{ margin: 0, color: theme.textPrimary, fontSize: '1.35rem', fontWeight: 700 }}>
              {aircraft?.callsign || hex.toUpperCase()}
            </h2>
            {registration && (
              <span
                style={{
                  color: theme.accent,
                  fontSize: '0.78rem',
                  fontFamily: 'monospace',
                  fontWeight: 600,
                  backgroundColor: theme.accentSoft,
                  padding: '3px 8px',
                  borderRadius: 6
                }}
              >
                {registration}
              </span>
            )}
          </div>
          <div style={{ color: theme.textPrimary, fontSize: '0.88rem', fontWeight: 600, marginTop: 4 }}>
            {specificAircraft}
          </div>
          <div style={{ color: theme.textSecondary, fontSize: '0.78rem', marginTop: 2 }}>
            {operator}
            {meta?.country ? ` · ${meta.country}` : ''}
          </div>

          {(() => {
            const vr = aircraft?.vert_rate;
            const alt = aircraft?.altitude;
            const isGround = typeof alt === 'number' && alt <= 50;
            const phaseLabel = isGround
              ? 'No Solo'
              : typeof vr === 'number' && vr > 250
              ? `Subida (+${vr.toLocaleString()} fpm)`
              : typeof vr === 'number' && vr < -250
              ? `Descida (${vr.toLocaleString()} fpm)`
              : 'Cruzeiro Nivelado';
            const phaseColor = isGround
              ? theme.textMuted
              : typeof vr === 'number' && vr > 250
              ? theme.success
              : typeof vr === 'number' && vr < -250
              ? theme.warning
              : theme.accent;
            return (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    color: phaseColor,
                    backgroundColor: theme.bgElevated,
                    border: `1px solid ${theme.border}`,
                    borderRadius: 9999,
                    padding: '2px 8px'
                  }}
                >
                  {phaseLabel}
                </span>
                {typeof aircraft?.mach === 'number' && (
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      color: theme.textSecondary,
                      backgroundColor: theme.bgElevated,
                      border: `1px solid ${theme.border}`,
                      borderRadius: 9999,
                      padding: '2px 8px',
                      fontVariantNumeric: 'tabular-nums'
                    }}
                  >
                    Mach {aircraft.mach.toFixed(2)}
                  </span>
                )}
                {typeof aircraft?.oat_c === 'number' && (
                  <span
                    style={{
                      fontSize: '0.7rem',
                      color: theme.textSecondary,
                      backgroundColor: theme.bgElevated,
                      border: `1px solid ${theme.border}`,
                      borderRadius: 9999,
                      padding: '2px 8px',
                      fontVariantNumeric: 'tabular-nums'
                    }}
                  >
                    OAT {aircraft.oat_c}°C
                  </span>
                )}
              </div>
            );
          })()}

          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button
              onClick={onToggleFollow}
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                padding: '7px 10px',
                borderRadius: 8,
                border: `1px solid ${followSelected ? theme.accent : theme.border}`,
                backgroundColor: followSelected ? theme.accentSoft : theme.bgElevated,
                color: followSelected ? theme.accent : theme.textPrimary,
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <Crosshair size={14} />
              {followSelected ? 'A Seguir' : 'Seguir Avião'}
            </button>

            {hasRoute && onFocusRoute && (
              <button
                onClick={onFocusRoute}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  padding: '7px 10px',
                  borderRadius: 8,
                  border: `1px solid ${theme.border}`,
                  backgroundColor: theme.bgElevated,
                  color: theme.textPrimary,
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <RouteIcon size={14} />
                Ver Rota Toda
              </button>
            )}

            {onOpenSim3D && (
              <button
                onClick={onOpenSim3D}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  padding: '7px 10px',
                  borderRadius: 8,
                  border: 'none',
                  backgroundColor: theme.accent,
                  color: theme.accentText,
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <Compass size={14} />
                Simulação 3D
              </button>
            )}
          </div>
        </div>

        {/* ROTA + METAR AO VIVO */}
        <div
          style={{
            backgroundColor: theme.bgElevated,
            border: `1px solid ${theme.border}`,
            borderRadius: 10,
            padding: '12px 14px'
          }}
        >
          {hasRoute ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ maxWidth: '40%' }}>
                  <div style={{ fontSize: '1.15rem', fontWeight: 700, color: theme.accent }}>
                    {origin?.iata || origin?.icao || 'ORIG'}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: theme.textSecondary, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {origin?.municipality || origin?.name || origin?.icao}
                  </div>
                </div>
                <span style={{ color: theme.textMuted, fontSize: '0.75rem' }}>──────</span>
                <div style={{ textAlign: 'right', maxWidth: '40%' }}>
                  <div style={{ fontSize: '1.15rem', fontWeight: 700, color: theme.warning }}>
                    {dest?.iata || dest?.icao || 'DEST'}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: theme.textSecondary, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {dest?.municipality || dest?.name || dest?.icao}
                  </div>
                </div>
              </div>

              {(() => {
                if (
                  aircraft &&
                  origin &&
                  dest &&
                  typeof origin.lat === 'number' &&
                  typeof origin.lon === 'number' &&
                  typeof dest.lat === 'number' &&
                  typeof dest.lon === 'number' &&
                  typeof aircraft.lat === 'number' &&
                  typeof aircraft.lon === 'number'
                ) {
                  const totalKm = Math.max(1, haversineDistanceKm(origin.lat, origin.lon, dest.lat, dest.lon));
                  const remKm = haversineDistanceKm(aircraft.lat, aircraft.lon, dest.lat, dest.lon);
                  const flownKm = Math.max(0, totalKm - remKm);
                  const pct = Math.min(99, Math.max(1, Math.round((flownKm / totalKm) * 100)));
                  const remNm = Math.round(kmToNauticalMiles(remKm));
                  const spdKmh = typeof aircraft.speed === 'number' && aircraft.speed > 40 ? aircraft.speed * 1.852 : null;
                  const etaMin = spdKmh ? Math.round((remKm / spdKmh) * 60) : null;
                  const etaText =
                    etaMin !== null
                      ? etaMin >= 60
                        ? `~${Math.floor(etaMin / 60)}h ${etaMin % 60}m`
                        : `~${etaMin} min`
                      : null;
                  return (
                    <div style={{ marginTop: 10 }}>
                      <div style={{ height: 5, borderRadius: 9999, backgroundColor: theme.bgSurface, overflow: 'hidden', border: `1px solid ${theme.border}` }}>
                        <div style={{ width: `${pct}%`, height: '100%', backgroundColor: theme.accent, transition: 'width 0.4s ease' }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 5, fontSize: '0.68rem', color: theme.textSecondary, fontVariantNumeric: 'tabular-nums' }}>
                        <span>{pct}% concluído</span>
                        <span>
                          {remNm} NM restantes{etaText ? ` · ETA ${etaText}` : ''}
                        </span>
                      </div>
                    </div>
                  );
                }
                return null;
              })()}

              {(origMetar || destMetar) ? (
                <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${theme.border}`, display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.68rem', fontWeight: 600, color: theme.textMuted }}>
                    <CloudSun size={12} /> METAR Aeroportos (ao vivo)
                  </div>
                  {origMetar && (
                    <div style={{ fontSize: '0.72rem', color: theme.textSecondary }}>
                      <strong style={{ color: theme.textPrimary }}>{origMetar.airport_icao}:</strong>{' '}
                      {origMetar.temp_c !== null && origMetar.temp_c !== undefined ? `${origMetar.temp_c}°C` : ''} ·{' '}
                      {origMetar.wind_speed_kt !== null && origMetar.wind_speed_kt !== undefined ? `${origMetar.wind_dir ?? 'VRB'}°/${origMetar.wind_speed_kt}kt` : ''} ·{' '}
                      {origMetar.qnh_hpa ? `QNH ${origMetar.qnh_hpa}` : ''}
                    </div>
                  )}
                  {destMetar && (
                    <div style={{ fontSize: '0.72rem', color: theme.textSecondary }}>
                      <strong style={{ color: theme.textPrimary }}>{destMetar.airport_icao}:</strong>{' '}
                      {destMetar.temp_c !== null && destMetar.temp_c !== undefined ? `${destMetar.temp_c}°C` : ''} ·{' '}
                      {destMetar.wind_speed_kt !== null && destMetar.wind_speed_kt !== undefined ? `${destMetar.wind_dir ?? 'VRB'}°/${destMetar.wind_speed_kt}kt` : ''} ·{' '}
                      {destMetar.qnh_hpa ? `QNH ${destMetar.qnh_hpa}` : ''}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ marginTop: 8, fontSize: '0.68rem', color: theme.textMuted }}>
                  METAR de aeroportos indisponível no momento
                </div>
              )}
            </>
          ) : (
            <div style={{ fontSize: '0.76rem', color: theme.textSecondary }}>
              {loading ? 'A consultar plano de voo...' : 'Rota comercial não publicada · Trajeto desenhado no mapa'}
            </div>
          )}
        </div>

        {/* PERFIL DE ALTITUDE (SPARKLINE SVG) + EXPORTAÇÃO DE TRAJETO */}
        {(sparklinePath || (aircraft && typeof aircraft.lat === 'number')) && (
          <div
            style={{
              backgroundColor: theme.bgElevated,
              border: `1px solid ${theme.border}`,
              borderRadius: 10,
              padding: '10px 12px'
            }}
          >
            {sparklinePath && (
              <>
                <div style={{ fontSize: '0.7rem', fontWeight: 600, color: theme.textSecondary, marginBottom: 4 }}>
                  Perfil de Altitude Recente ({trailPts.length} pontos)
                </div>
                <svg viewBox="0 0 290 42" style={{ width: '100%', height: 42, display: 'block', marginBottom: 8 }}>
                  <path d={sparklinePath} fill="none" stroke={theme.success} strokeWidth="2" strokeLinecap="round" />
                </svg>
              </>
            )}
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                onClick={() => exportTrail('geojson')}
                style={{
                  flex: 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  padding: '5px 8px',
                  borderRadius: 6,
                  border: `1px solid ${theme.border}`,
                  backgroundColor: theme.bgSurface,
                  color: theme.textPrimary,
                  fontSize: '0.7rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <Download size={12} /> GeoJSON
              </button>
              <button
                onClick={() => exportTrail('kml')}
                style={{
                  flex: 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  padding: '5px 8px',
                  borderRadius: 6,
                  border: `1px solid ${theme.border}`,
                  backgroundColor: theme.bgSurface,
                  color: theme.textPrimary,
                  fontSize: '0.7rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <Download size={12} /> KML (Earth)
              </button>
            </div>
          </div>
        )}

        {/* DISTÂNCIA AO UTILIZADOR (US05 GPS) */}
        {userDistNm !== null && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: 'rgba(52, 168, 83, 0.1)',
              border: `1px solid ${theme.success}`,
              borderRadius: 8,
              padding: '8px 12px',
              fontSize: '0.76rem'
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: theme.success, fontWeight: 600 }}>
              <Navigation size={13} /> Distância até si (GPS)
            </span>
            <strong style={{ color: theme.textPrimary, fontVariantNumeric: 'tabular-nums' }}>
              {userDistNm} NM · Azimute {userAzimuth}°
            </strong>
          </div>
        )}

        {/* GRELHA DE TELEMETRIA */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {[
            { label: 'Altitude', val: typeof aircraft?.altitude === 'number' ? `${aircraft.altitude.toLocaleString()} ft` : '—' },
            { label: 'Velocidade Solo', val: typeof aircraft?.speed === 'number' ? `${aircraft.speed} kt` : '—' },
            { label: 'Rumo', val: typeof aircraft?.track === 'number' ? `${aircraft.track}°` : '—' },
            { label: 'Taxa Vertical', val: aircraft?.vert_rate ? `${aircraft.vert_rate > 0 ? '+' : ''}${aircraft.vert_rate} ft/m` : '0 ft/m' },
            { label: 'Distância DEE', val: aircraft?.distance_nm ? `${aircraft.distance_nm} NM` : 'Fora DEE' },
            { label: 'Sinal / Fonte', val: aircraft?.source === 'rx_dee' ? `${aircraft.rssi} dBFS` : aircraft?.source || '—' },
            { label: 'Squawk SSR', val: aircraft?.squawk || '—' },
            { label: 'ICAO Hex', val: hex.toUpperCase(), mono: true }
          ].map((item) => (
            <div
              key={item.label}
              style={{
                backgroundColor: theme.bgElevated,
                border: `1px solid ${theme.border}`,
                borderRadius: 8,
                padding: '8px 10px'
              }}
            >
              <div style={{ fontSize: '0.67rem', textTransform: 'uppercase', color: theme.textMuted, fontWeight: 600 }}>
                {item.label}
              </div>
              <div
                style={{
                  fontSize: '0.92rem',
                  fontWeight: 600,
                  color: theme.textPrimary,
                  fontFamily: item.mono ? 'monospace' : 'inherit',
                  fontVariantNumeric: 'tabular-nums',
                  marginTop: 2
                }}
              >
                {item.val}
              </div>
            </div>
          ))}
        </div>

        {aircraft?.source === 'rx_dee' && typeof aircraft.p_norm === 'number' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.73rem', color: theme.textSecondary }}>
            <Radio size={13} color={theme.success} />
            P_norm DEE: <strong style={{ color: theme.textPrimary }}>{aircraft.p_norm} dB</strong> · Elevação {aircraft.elevation ?? '—'}°
          </div>
        )}
      </div>
    </aside>
  );
}
