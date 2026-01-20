import { useEffect, useState } from 'react';
import { Paper, Typography, Box, FormControlLabel, Switch, Slider, Button, RadioGroup, Radio, FormControl, FormLabel } from '@mui/material';
import type { ThemeVariant } from '../theme';

export default function AccessibilitySettings() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const v = localStorage.getItem('prefers-dark');
    return v ? v === 'true' : false;
  });
  const [fontSize, setFontSize] = useState<number>(() => {
    const v = localStorage.getItem('prefers-font-size');
    return v ? Number(v) : 14;
  });
  const [themeVariant, setThemeVariant] = useState<ThemeVariant>(() => {
    const v = localStorage.getItem('prefers-theme-variant');
    return (v as ThemeVariant) || 'default';
  });

  useEffect(() => {
    localStorage.setItem('prefers-dark', String(darkMode));
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    window.dispatchEvent(new CustomEvent('app-theme-change', { detail: { mode: darkMode ? 'dark' : 'light', fontSize, themeVariant } }));
  }, [darkMode]);

  useEffect(() => {
    localStorage.setItem('prefers-font-size', String(fontSize));
    document.documentElement.style.setProperty('--app-font-size', `${fontSize}px`);
    window.dispatchEvent(new CustomEvent('app-theme-change', { detail: { mode: darkMode ? 'dark' : 'light', fontSize, themeVariant } }));
  }, [fontSize]);

  useEffect(() => {
    localStorage.setItem('prefers-theme-variant', themeVariant);
    window.dispatchEvent(new CustomEvent('app-theme-change', { detail: { mode: darkMode ? 'dark' : 'light', fontSize, themeVariant } }));
  }, [themeVariant]);

  const resetDefaults = () => {
    setDarkMode(false);
    setFontSize(14);
    setThemeVariant('default');
  };

  return (
    <Paper sx={{ p: 3 }}>
      <Typography variant="h6" sx={{ mb: 2 }}>アクセシビリティ設定</Typography>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <FormControlLabel
          control={<Switch checked={darkMode} onChange={(e) => setDarkMode(e.target.checked)} />}
          label={darkMode ? 'ダークモード' : 'ライトモード'}
        />

        <Box>
          <Typography variant="body2" gutterBottom>フォントサイズ: {fontSize}px</Typography>
          <Slider value={fontSize} min={12} max={20} step={1} onChange={(_, v) => setFontSize(v as number)} sx={{ maxWidth: 300 }} />
        </Box>

        <FormControl>
          <FormLabel id="theme-variant-label">テーマ選択</FormLabel>
          <RadioGroup
            aria-labelledby="theme-variant-label"
            name="theme-variant"
            value={themeVariant}
            onChange={(e) => setThemeVariant(e.target.value as ThemeVariant)}
          >
            <FormControlLabel value="default" control={<Radio />} label="デフォルト (マテリアル)" />
            <FormControlLabel value="retro" control={<Radio />} label="レトロ (グレー)" />
            <FormControlLabel value="custom" control={<Radio />} label="おまかせ (サイバーパンク)" />
          </RadioGroup>
        </FormControl>

        <Box>
          <Button variant="outlined" onClick={resetDefaults}>デフォルトに戻す</Button>
        </Box>
      </Box>
    </Paper>
  );
}
