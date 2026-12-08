export type UiTheme = 'dark' | 'light';

export interface ThemeTokens {
  mode: UiTheme;
  bgApp: string;
  bgSurface: string;
  bgElevated: string;
  bgHover: string;
  bgInput: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  success: string;
  warning: string;
  danger: string;
  shadow: string;
}

export const THEMES: Record<UiTheme, ThemeTokens> = {
  dark: {
    mode: 'dark',
    bgApp: '#0f0f0f',
    bgSurface: '#18191c',
    bgElevated: '#212226',
    bgHover: '#2c2d33',
    bgInput: '#121316',
    border: '#2e3036',
    textPrimary: '#f1f3f4',
    textSecondary: '#9aa0a6',
    textMuted: '#71767b',
    accent: '#8ab4f8',
    accentSoft: 'rgba(138, 180, 248, 0.16)',
    accentText: '#0f0f0f',
    success: '#34a853',
    warning: '#fbbc04',
    danger: '#ea4335',
    shadow: '0 2px 10px rgba(0, 0, 0, 0.45)'
  },
  light: {
    mode: 'light',
    bgApp: '#f1f3f4',
    bgSurface: '#ffffff',
    bgElevated: '#f8f9fa',
    bgHover: '#e8eaed',
    bgInput: '#f1f3f4',
    border: '#dadce0',
    textPrimary: '#202124',
    textSecondary: '#5f6368',
    textMuted: '#80868b',
    accent: '#1a73e8',
    accentSoft: 'rgba(26, 115, 232, 0.12)',
    accentText: '#ffffff',
    success: '#1e8e3e',
    warning: '#e37400',
    danger: '#d93025',
    shadow: '0 2px 8px rgba(60, 64, 67, 0.16)'
  }
};
