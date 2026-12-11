import { useEffect, useState } from 'react';
import { staerApi } from '../../../shared/api';
import type { WeatherGridResponse, WeatherLayerMode } from '../../../shared/types';

export interface WeatherViewportBounds {
  south: number;
  north: number;
  west: number;
  east: number;
}

/**
 * Gere o estado e carregamento das camadas meteorológicas (Open-Meteo + RainViewer).
 */
export function useWeatherLayer(viewport: WeatherViewportBounds) {
  const [weatherMode, setWeatherMode] = useState<WeatherLayerMode>('none');
  const [weatherGrid, setWeatherGrid] = useState<WeatherGridResponse | null>(null);
  const [rainTileUrl, setRainTileUrl] = useState<string | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  const southRounded = Math.round(viewport.south);
  const northRounded = Math.round(viewport.north);
  const westRounded = Math.round(viewport.west);
  const eastRounded = Math.round(viewport.east);

  useEffect(() => {
    if (weatherMode === 'none') return;
    let cancelled = false;
    setWeatherLoading(true);

    if (weatherMode === 'rain') {
      staerApi
        .getRainRadar()
        .then((info) => {
          if (!cancelled) {
            setRainTileUrl(info?.tile_url || null);
            setWeatherLoading(false);
          }
        })
        .catch(() => {
          if (!cancelled) setWeatherLoading(false);
        });
    } else {
      staerApi
        .getWeatherGrid(viewport.south, viewport.north, viewport.west, viewport.east)
        .then((grid) => {
          if (!cancelled) {
            setWeatherGrid(grid);
            setWeatherLoading(false);
          }
        })
        .catch(() => {
          if (!cancelled) setWeatherLoading(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [weatherMode, southRounded, northRounded, westRounded, eastRounded]);

  return {
    weatherMode,
    setWeatherMode,
    weatherGrid,
    rainTileUrl,
    weatherLoading
  };
}
