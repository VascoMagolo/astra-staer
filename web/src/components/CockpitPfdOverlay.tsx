import type { AircraftEnrichedDetails, AircraftTelemetry } from '../../../shared/types';
import './CockpitPfdOverlay.css';

export interface CockpitNearbyTarget {
  hex: string;
  callsign: string | null;
  lat: number;
  lon: number;
  relAltFt: number;
  distKm: number;
  isTcasAlert: boolean;
}

interface Props {
  aircraft: AircraftTelemetry;
  details: AircraftEnrichedDetails | null;
  nearbyTraffic?: CockpitNearbyTarget[];
  isCompactMobile: boolean;
}

type CockpitFamily = 'boeing' | 'airbus' | 'generic';

const OVERHEAD_SWITCHES = ['ELEC', 'APU', 'FUEL', 'HYD', 'AIR', 'ANTI ICE', 'EXT LT', 'STROBE', 'NAV', 'PITOT', 'FIRE', 'DOORS'];

function resolveCockpitFamily(aircraft: AircraftTelemetry, details: AircraftEnrichedDetails | null): CockpitFamily {
  const typeCode = (aircraft.type_code || details?.metadata?.type_code || '').toUpperCase();
  const model = `${aircraft.model || ''} ${details?.metadata?.model || ''} ${details?.metadata?.manufacturer || ''}`.toUpperCase();
  if (/^(A[23]|A34|A35|A38|BCS)/.test(typeCode) || model.includes('AIRBUS')) return 'airbus';
  if (/^(B7|B73|B74|B75|B76|B77|B78|MD|DC)/.test(typeCode) || model.includes('BOEING')) return 'boeing';
  return 'generic';
}

function FlightTape({
  label,
  value,
  ticks,
  align
}: {
  label: string;
  value: string;
  ticks: number[];
  align: 'left' | 'right';
}): JSX.Element {
  return (
    <div className={`cockpit-tape cockpit-tape-${align}`}>
      <span className="cockpit-tape-label">{label}</span>
      <div className="cockpit-tape-ticks">
        {ticks.map((tick) => (
          <div className="cockpit-tape-tick" key={tick}>
            {align === 'right' && <i />}
            <span>{tick.toLocaleString()}</span>
            {align === 'left' && <i />}
          </div>
        ))}
      </div>
      <strong className="cockpit-tape-value">{value}</strong>
    </div>
  );
}

function StandbyInstrument({ label, value, unit, needle }: { label: string; value: string; unit: string; needle: number }): JSX.Element {
  return (
    <div className="cockpit-standby">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="29" />
        <circle className="cockpit-standby-inner" cx="32" cy="32" r="22" />
        <path d="M32 7v5M7 32h5M52 32h5M32 52v5M14 14l4 4M46 46l4 4M50 14l-4 4M18 46l-4 4" />
        <line className="cockpit-standby-needle" x1="32" y1="32" x2="32" y2="12" transform={`rotate(${needle} 32 32)`} />
        <circle className="cockpit-standby-hub" cx="32" cy="32" r="3" />
      </svg>
      <span className="cockpit-standby-label">{label}</span>
      <strong>{value}</strong>
      <small>{unit}</small>
    </div>
  );
}

export default function CockpitPfdOverlay({
  aircraft,
  details,
  nearbyTraffic = [],
  isCompactMobile
}: Props): JSX.Element {
  const family = resolveCockpitFamily(aircraft, details);
  const typeCode = (aircraft.type_code || details?.metadata?.type_code || '').toUpperCase();
  const isAirbus = family === 'airbus';
  const isQuad = /^(A38|A34|B74)/.test(typeCode) || /A380|A340|747/.test(aircraft.model || '');
  const isSingleEngine = /^(C15|C172|PA2[0-2]|PA2[4-9]|PC12|TBM|SR2)/.test(typeCode);
  const engineCount = isSingleEngine ? 1 : isQuad ? 4 : 2;
  const speedKt = typeof aircraft.speed === 'number' ? Math.round(aircraft.speed) : null;
  const altitudeFt = typeof aircraft.altitude === 'number' ? Math.round(aircraft.altitude) : null;
  const trackDeg = typeof aircraft.track === 'number' ? Math.round(aircraft.track + 360) % 360 : null;
  const verticalRate = typeof aircraft.vert_rate === 'number' ? Math.round(aircraft.vert_rate) : null;
  const mach = typeof aircraft.mach === 'number' ? aircraft.mach.toFixed(2) : '--';
  const wind = typeof aircraft.wind_speed_kt === 'number' ? `${Math.round(aircraft.wind_speed_kt)} kt` : '--';
  const windDirection = typeof aircraft.wind_dir === 'number' ? `${Math.round(aircraft.wind_dir).toString().padStart(3, '0')}°` : '---';
  const oat = typeof aircraft.oat_c === 'number' ? `${Math.round(aircraft.oat_c)}°C` : '--';
  const latitude = aircraft.lat?.toFixed(3) ?? '---';
  const longitude = aircraft.lon?.toFixed(3) ?? '---';
  const pitchEstimate = Math.max(-12, Math.min(12, (verticalRate ?? 0) / 1200 * 4));
  const speedBase = speedKt ?? 240;
  const altitudeBase = altitudeFt ?? 10000;
  const speedTicks = [-2, -1, 0, 1, 2].map((step) => Math.max(0, Math.round(speedBase / 20) * 20 + step * 20));
  const altitudeTicks = [2, 1, 0, -1, -2].map((step) => Math.max(0, Math.round(altitudeBase / 500) * 500 + step * 500));
  const routeOrigin = details?.route?.origin?.iata || details?.route?.origin?.icao;
  const routeDestination = details?.route?.destination?.iata || details?.route?.destination?.icao;
  const routeLabel = routeOrigin && routeDestination ? `${routeOrigin} → ${routeDestination}` : 'ROTA N/D';
  const callsign = aircraft.callsign?.trim() || aircraft.hex.toUpperCase();
  const n1Estimate = speedKt === null ? 68 : Math.min(94, Math.max(28, Math.round(30 + (speedKt / 500) * 48)));
  const egtEstimate = Math.round(420 + n1Estimate * 4.1);
  const latitudeNumber = aircraft.lat ?? 0;
  const longitudeNumber = aircraft.lon ?? 0;
  const trackRadians = ((trackDeg ?? 0) * Math.PI) / 180;

  const targetPositions = nearbyTraffic.slice(0, 6).map((target) => {
    const eastKm = (target.lon - longitudeNumber) * 111.32 * Math.cos((latitudeNumber * Math.PI) / 180);
    const northKm = (target.lat - latitudeNumber) * 111.32;
    const forwardKm = eastKm * Math.sin(trackRadians) + northKm * Math.cos(trackRadians);
    const rightKm = eastKm * Math.cos(trackRadians) - northKm * Math.sin(trackRadians);
    return {
      ...target,
      x: 60 + Math.max(-46, Math.min(46, (rightKm / 74) * 48)),
      y: 58 - Math.max(-44, Math.min(44, (forwardKm / 74) * 44))
    };
  });

  return (
    <div
      id="staer-sim3d-cockpit-hud"
      className={`cockpit-view${isCompactMobile ? ' cockpit-view-mobile' : ''}`}
      role="group"
      aria-label={`Cockpit simulado ${family === 'generic' ? 'genérico' : family === 'airbus' ? 'Airbus' : 'Boeing'}`}
    >
      <svg className="cockpit-window-frame" viewBox="0 0 1200 720" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="cockpitFrameGradient" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#10151b" />
            <stop offset=".32" stopColor="#303940" />
            <stop offset=".58" stopColor="#161d23" />
            <stop offset="1" stopColor="#080d12" />
          </linearGradient>
          <linearGradient id="cockpitGlassShade" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#081018" stopOpacity=".34" />
            <stop offset=".28" stopColor="#081018" stopOpacity="0" />
            <stop offset=".84" stopColor="#081018" stopOpacity=".04" />
            <stop offset="1" stopColor="#081018" stopOpacity=".38" />
          </linearGradient>
          <linearGradient id="cockpitWindowReflection" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity=".12" />
            <stop offset=".38" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 0h1200v42l-54 21-168-9-112-23H334l-112 23-168 9L0 42z" fill="url(#cockpitFrameGradient)" />
        <path d="M0 42 46 58l37 327L0 422zM1200 42l-46 16-37 327 83 37z" fill="url(#cockpitFrameGradient)" />
        <path d="M0 60 43 75l29 263-72 47zM1200 60l-43 15-29 263 72 47z" fill="url(#cockpitWindowReflection)" />
        <path d="M0 0h1200v9H0z" fill="#080b10" opacity=".8" />
        <path d="M0 42h1200M46 58l37 327m1071-327-37 327" fill="none" stroke="#778188" strokeOpacity=".38" strokeWidth="3" />
        <path d="M589 48h22l14 360h-50z" fill="url(#cockpitFrameGradient)" />
        <path d="M595 55h10l10 337h-30z" fill="#111920" opacity=".92" />
        <path d="M0 390 88 365l121 39 134 13h514l134-13 121-39 88 25v112H0z" fill="url(#cockpitFrameGradient)" />
        <path d="M74 403 210 432l155 14h470l155-14 136-29" fill="none" stroke="#717b81" strokeOpacity=".62" strokeWidth="5" />
        <path d="M0 475h1200v30H0z" fill="#080c11" opacity=".86" />
        <path d="M42 490h1116" fill="none" stroke="#9ba3a7" strokeOpacity=".24" strokeWidth="2" />
        <path d="M0 635q250-92 600-50 350-42 600 50v85H0z" fill="url(#cockpitFrameGradient)" opacity=".88" />
      </svg>

      <div className="cockpit-overhead" aria-label="Painel superior, indicação simulada">
        <div className="cockpit-overhead-heading">
          <span>OVERHEAD · {isAirbus ? 'AIRBUS' : family === 'boeing' ? 'BOEING' : 'STAER'}</span>
          <span className="cockpit-sim-tag">SIM</span>
        </div>
        <div className="cockpit-overhead-grid">
          {OVERHEAD_SWITCHES.map((label, index) => (
            <div className="cockpit-switch" key={label}>
              <span className={`cockpit-switch-light cockpit-switch-light-${index % 4}`} />
              <i />
              <small>{label}</small>
            </div>
          ))}
        </div>
      </div>

      <section
        className="cockpit-deck"
        aria-label="Painel de instrumentos simulado"
        onPointerDownCapture={(event) => event.stopPropagation()}
        onWheelCapture={(event) => event.stopPropagation()}
        onTouchStartCapture={(event) => event.stopPropagation()}
        onTouchMoveCapture={(event) => event.stopPropagation()}
      >
        <div className="cockpit-glareshield">
          <div className="cockpit-fcu-brand">{isAirbus ? 'FCU' : family === 'boeing' ? 'MCP' : 'AFCS'}</div>
          {[
            { label: 'GS · kt', value: speedKt === null ? '---' : String(speedKt) },
            { label: 'TRK · °', value: trackDeg === null ? '---' : String(trackDeg).padStart(3, '0') },
            { label: 'ALT · ft', value: altitudeFt === null ? '-----' : (Math.round(altitudeFt / 100) * 100).toString() },
            { label: 'V/S · fpm', value: verticalRate === null ? '----' : `${verticalRate > 0 ? '+' : ''}${verticalRate}` }
          ].map((control) => (
            <div className="cockpit-fcu-control" key={control.label}>
              <span>{control.label}</span>
              <strong>{control.value}</strong>
              <i className="cockpit-fcu-knob" />
            </div>
          ))}
          <div className="cockpit-fcu-modes">
            <span>FD <b>SIM</b></span>
            <span>AP <b>N/D</b></span>
            <span>A/THR <b>SIM</b></span>
          </div>
        </div>

        <div className="cockpit-live-strip">
          <span className="cockpit-panel-caption">{callsign} · {typeCode || 'AIRCRAFT'}</span>
          <span>GS <b>{speedKt ?? '---'} kt</b></span>
          <span>TRK <b>{trackDeg === null ? '---' : `${trackDeg.toString().padStart(3, '0')}°`}</b></span>
          <span>ALT <b>{altitudeFt === null ? '-----' : `${altitudeFt.toLocaleString()} ft`}</b></span>
          <span>V/S <b>{verticalRate === null ? '----' : `${verticalRate > 0 ? '+' : ''}${verticalRate} fpm`}</b></span>
          <span className="cockpit-live-source">{aircraft.source === 'rx_dee' ? 'SSR DEE' : aircraft.source || 'ADS-B'}</span>
        </div>

        <div className="cockpit-display-row">
          <section className="cockpit-display cockpit-pfd" aria-label="Primary Flight Display">
            <div className="cockpit-display-header">
              <span>PFD · PRIMARY FLIGHT DISPLAY</span>
              <span className="cockpit-data-tag">ADS-B / ATT SIM</span>
            </div>
            <div className="cockpit-fma">
              <span>THR <b>---</b></span>
              <span>ROLL <b>---</b></span>
              <span>PITCH <b>---</b></span>
              <span className="cockpit-fma-status">SIM</span>
            </div>
            <div className="cockpit-pfd-main">
              <FlightTape label="GS" value={speedKt === null ? '---' : String(speedKt)} ticks={speedTicks} align="left" />
              <div className="cockpit-attitude">
                <svg viewBox="0 0 240 140" preserveAspectRatio="none" role="img" aria-label="Horizonte artificial estimado">
                  <defs>
                    <clipPath id={`cockpit-attitude-clip-${aircraft.hex}`}>
                      <rect x="1" y="1" width="238" height="138" rx="8" />
                    </clipPath>
                  </defs>
                  <g clipPath={`url(#cockpit-attitude-clip-${aircraft.hex})`} transform={`translate(0 ${pitchEstimate * 1.5})`}>
                    <rect width="240" height="70" fill="#147caf" />
                    <rect y="70" width="240" height="70" fill="#70421d" />
                    <path d="M0 70h240" stroke="#f3f5ef" strokeWidth="2" />
                    {[-30, -20, -10, 10, 20, 30].map((pitch) => {
                      const y = 70 - pitch * 1.35;
                      return <path key={pitch} d={`M${pitch % 20 === 0 ? 82 : 94} ${y}h${pitch % 20 === 0 ? 76 : 52}`} stroke="#f3f5ef" strokeWidth="1.2" opacity=".8" />;
                    })}
                  </g>
                  <path d="M78 70h32m20 0h32M120 59v11" fill="none" stroke="#ffd64a" strokeWidth="3" strokeLinecap="round" />
                  <path d="M104 21a16 16 0 0 1 32 0" fill="none" stroke="#dbe5e8" strokeWidth="1.5" />
                  <path d="M120 21v-7m-12 9-2-5m26 5 2-5" stroke="#dbe5e8" strokeWidth="1.5" />
                </svg>
                <span className="cockpit-attitude-tag">ATT · EST</span>
                <span className="cockpit-mach">{mach === '--' ? 'M --' : `M ${mach}`}</span>
              </div>
              <FlightTape label="ALT" value={altitudeFt === null ? '---' : altitudeFt.toLocaleString()} ticks={altitudeTicks} align="right" />
            </div>
            <div className="cockpit-pfd-footer">
              <span>TRK <b>{trackDeg === null ? '---' : `${trackDeg.toString().padStart(3, '0')}°`}</b></span>
              <span>OAT <b>{oat}</b></span>
              <span>WIND <b>{windDirection} / {wind}</b></span>
              <span>GS E ALTITUDE RECEBIDAS VIA ADS-B · ATITUDE ESTIMADA</span>
            </div>
          </section>

          <section className="cockpit-display cockpit-systems" aria-label={isAirbus ? 'ECAM simulado' : 'EICAS simulado'}>
            <div className="cockpit-display-header">
              <span>{isAirbus ? 'ECAM' : family === 'boeing' ? 'EICAS' : 'SYS'} · {engineCount} ENG</span>
              <span className="cockpit-sim-tag">SIM</span>
            </div>
            <div className="cockpit-engine-grid">
              {Array.from({ length: engineCount }, (_, index) => (
                <div className="cockpit-engine" key={index}>
                  <div className="cockpit-engine-label">ENG {index + 1} · N1</div>
                  <div className="cockpit-engine-gauge">
                    <div className="cockpit-engine-gauge-fill" style={{ height: `${n1Estimate}%` }} />
                    <b>{n1Estimate}%</b>
                  </div>
                  <span>EGT {egtEstimate}°</span>
                </div>
              ))}
            </div>
            <div className="cockpit-system-readouts">
              <span>FUEL <b>N/D</b></span>
              <span>HYD <b>N/D</b></span>
              <span>ELEC <b>N/D</b></span>
              <span>GEAR <b>N/D</b></span>
              <span>FLAPS <b>N/D</b></span>
              <small>VALORES DE MOTOR APENAS SIMULADOS</small>
            </div>
          </section>

          <section className="cockpit-display cockpit-nd" aria-label="Navigation Display e tráfego próximo">
            <div className="cockpit-display-header">
              <span>ND · NAVIGATION</span>
              <span>{trackDeg === null ? 'TRK UP' : `${trackDeg.toString().padStart(3, '0')}° UP`}</span>
            </div>
            <div className="cockpit-route-label">{routeLabel}</div>
            <svg viewBox="0 0 120 120" role="img" aria-label={`Navegação, rumo ${trackDeg ?? 'desconhecido'} graus`}>
              <circle cx="60" cy="60" r="54" className="cockpit-nd-range" />
              <circle cx="60" cy="60" r="36" className="cockpit-nd-range" />
              <circle cx="60" cy="60" r="18" className="cockpit-nd-range" />
              <path d="M60 7v106M7 60h106" className="cockpit-nd-crosshair" />
              <path d="M60 12v29" className="cockpit-nd-track" />
              <path d="m60 7-5 12h10z" className="cockpit-nd-heading" />
              {targetPositions.map((target) => (
                <g key={target.hex} transform={`translate(${target.x} ${target.y})`}>
                  <rect x="-3" y="-3" width="6" height="6" transform="rotate(45)" className={target.isTcasAlert ? 'cockpit-target-alert' : 'cockpit-target'} />
                  {target.isTcasAlert && <circle r="7" className="cockpit-target-ring" />}
                </g>
              ))}
              <path d="m60 54-5 11 5-2 5 2z" className="cockpit-ownship" />
            </svg>
            <div className="cockpit-nd-footer">
              <span>TCAS <b>{nearbyTraffic.length} TGT</b></span>
              <span>SQK <b>{aircraft.squawk || '----'}</b></span>
            </div>
          </section>

          <section className="cockpit-display cockpit-nd cockpit-nd-fo" aria-label="Navigation Display do copiloto simulado">
            <div className="cockpit-display-header">
              <span>ND · FO</span>
              <span>{trackDeg === null ? 'TRK UP' : `${trackDeg.toString().padStart(3, '0')}° UP`}</span>
            </div>
            <div className="cockpit-route-label">{routeLabel}</div>
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="54" className="cockpit-nd-range" />
              <circle cx="60" cy="60" r="36" className="cockpit-nd-range" />
              <circle cx="60" cy="60" r="18" className="cockpit-nd-range" />
              <path d="M60 7v106M7 60h106" className="cockpit-nd-crosshair" />
              <path d="M60 12v29" className="cockpit-nd-track" />
              <path d="m60 7-5 12h10z" className="cockpit-nd-heading" />
              {targetPositions.map((target) => (
                <g key={target.hex} transform={`translate(${120 - target.x} ${target.y})`}>
                  <rect x="-3" y="-3" width="6" height="6" transform="rotate(45)" className={target.isTcasAlert ? 'cockpit-target-alert' : 'cockpit-target'} />
                  {target.isTcasAlert && <circle r="7" className="cockpit-target-ring" />}
                </g>
              ))}
              <path d="m60 54-5 11 5-2 5 2z" className="cockpit-ownship" />
            </svg>
            <div className="cockpit-nd-footer">
              <span>TCAS <b>{nearbyTraffic.length} TGT</b></span>
              <span>RANGE <b>20 NM</b></span>
            </div>
          </section>

          <section className="cockpit-display cockpit-pfd cockpit-pfd-fo" aria-label="Primary Flight Display do copiloto simulado">
            <div className="cockpit-display-header">
              <span>PFD · FO</span>
              <span className="cockpit-data-tag">ADS-B / ATT SIM</span>
            </div>
            <div className="cockpit-fma">
              <span>THR <b>---</b></span>
              <span>ROLL <b>---</b></span>
              <span>PITCH <b>---</b></span>
              <span className="cockpit-fma-status">SIM</span>
            </div>
            <div className="cockpit-pfd-main">
              <FlightTape label="GS" value={speedKt === null ? '---' : String(speedKt)} ticks={speedTicks} align="left" />
              <div className="cockpit-attitude">
                <svg viewBox="0 0 240 140" preserveAspectRatio="none" aria-hidden="true">
                  <g transform={`translate(0 ${pitchEstimate * 1.5})`}>
                    <rect width="240" height="70" fill="#147caf" />
                    <rect y="70" width="240" height="70" fill="#70421d" />
                    <path d="M0 70h240" stroke="#f3f5ef" strokeWidth="2" />
                    {[-30, -20, -10, 10, 20, 30].map((pitch) => {
                      const y = 70 - pitch * 1.35;
                      return <path key={pitch} d={`M${pitch % 20 === 0 ? 82 : 94} ${y}h${pitch % 20 === 0 ? 76 : 52}`} stroke="#f3f5ef" strokeWidth="1.2" opacity=".8" />;
                    })}
                  </g>
                  <path d="M78 70h32m20 0h32M120 59v11" fill="none" stroke="#ffd64a" strokeWidth="3" strokeLinecap="round" />
                </svg>
                <span className="cockpit-attitude-tag">ATT · EST</span>
                <span className="cockpit-mach">{mach === '--' ? 'M --' : `M ${mach}`}</span>
              </div>
              <FlightTape label="ALT" value={altitudeFt === null ? '---' : altitudeFt.toLocaleString()} ticks={altitudeTicks} align="right" />
            </div>
            <div className="cockpit-pfd-footer">
              <span>TRK <b>{trackDeg === null ? '---' : `${trackDeg.toString().padStart(3, '0')}°`}</b></span>
              <span>OAT <b>{oat}</b></span>
              <span>WIND <b>{windDirection} / {wind}</b></span>
              <span>GS E ALTITUDE RECEBIDAS VIA ADS-B · ATITUDE ESTIMADA</span>
            </div>
          </section>
        </div>

        <div className="cockpit-pedestal">
          <div className="cockpit-standby-row">
            <StandbyInstrument label="SPD" value={speedKt === null ? '---' : String(speedKt)} unit="GS · kt" needle={speedKt ?? 0} />
            <StandbyInstrument label="ATT" value={verticalRate === null ? '---' : `${verticalRate > 0 ? '+' : ''}${verticalRate}`} unit="fpm · SIM" needle={pitchEstimate * 3} />
            <StandbyInstrument label="ALT" value={altitudeFt === null ? '---' : `${Math.round(altitudeFt / 100)}`} unit="FL · ADS-B" needle={trackDeg ?? 0} />
          </div>
          <div className="cockpit-throttle-quadrant">
            <span className="cockpit-pedestal-heading">THRUST QUADRANT · SIM</span>
            <div className="cockpit-levers">
              {Array.from({ length: engineCount }, (_, index) => (
                <div className="cockpit-throttle" key={index}>
                  <i style={{ transform: `translateY(${Math.round((100 - n1Estimate) * 0.14)}px)` }} />
                  <span>ENG {index + 1}</span>
                </div>
              ))}
              <div className="cockpit-throttle cockpit-throttle-flap"><i /><span>FLAP</span></div>
              <div className="cockpit-throttle cockpit-throttle-speedbrake"><i /><span>SPD BRK</span></div>
            </div>
          </div>
          <div className="cockpit-radio-stack">
            <span className="cockpit-pedestal-heading">RADIO / TRANSPONDER</span>
            <div><span>COM 1</span><b>---.---</b></div>
            <div><span>COM 2</span><b>---.---</b></div>
            <div><span>XPDR</span><b>{aircraft.squawk || '----'}</b></div>
          </div>
          <div className="cockpit-mcdu">
            <span className="cockpit-pedestal-heading">{isAirbus ? 'MCDU' : 'CDU / FMC'} · SIM</span>
            <div className="cockpit-mcdu-screen">
              <span>{callsign.slice(0, 8)}</span>
              <span>{routeOrigin || '----'} →</span>
              <span>{routeDestination || '----'}</span>
              <span>POS {latitude} {longitude}</span>
            </div>
            <div className="cockpit-keypad">
              {['DIR', 'FPLN', 'PROG', 'PERF', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((key) => (
                <i key={key}>{key}</i>
              ))}
            </div>
          </div>
        </div>

        <div className="cockpit-data-note">
          <span>SIMULAÇÃO VISUAL · NÃO É INSTRUMENTAÇÃO CERTIFICADA</span>
          <span>ATITUDE, MOTORES E COMANDOS: SIMULADOS · RADAR: ADS-B</span>
        </div>
      </section>
    </div>
  );
}
