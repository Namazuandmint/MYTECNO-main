
import { createTheme } from '@mui/material/styles';

export type ThemeVariant = 'default' | 'retro' | 'custom';

export function createAppTheme(mode: 'light' | 'dark' = 'light', fontSize = 14, variant: ThemeVariant = 'default') {
  let palette: any = {
    mode,
    primary: { main: '#1976d2' },
    background: {
      default: mode === 'dark' ? '#121212' : '#f5f5f5',
      paper: mode === 'dark' ? '#1e1e1e' : '#ffffff'
    },
    text: {
      primary: mode === 'dark' ? '#e6eef6' : 'rgba(0,0,0,0.87)'
    }
  };

  let typography: any = {
    fontFamily: 'Inter, system-ui, Avenir, Helvetica, Arial, sans-serif',
    fontSize: fontSize,
  };

  let components: any = {
    MuiCssBaseline: {
      styleOverrides: `
        body { background-attachment: fixed; }
      `
    }
  };

  if (variant === 'retro') {
    palette = {
      mode: 'light', // Retro is typically light/gray
      primary: { main: '#757575' }, // Gray
      secondary: { main: '#616161' },
      background: {
        default: '#e0e0e0',
        paper: '#bdbdbd'
      },
      text: {
        primary: '#212121',
        secondary: '#424242'
      },
      action: {
        active: '#424242',
        hover: 'rgba(0, 0, 0, 0.08)',
        selected: 'rgba(0, 0, 0, 0.16)',
      }
    };
    typography.fontFamily = '"Courier New", Courier, monospace';
    components.MuiPaper = {
      styleOverrides: {
        root: {
          border: '2px solid #424242',
          boxShadow: 'none',
          borderRadius: 0
        }
      }
    };
    components.MuiButton = {
      styleOverrides: {
        root: {
          borderRadius: 0,
          border: '1px solid #424242',
          boxShadow: '2px 2px 0px #424242',
          '&:hover': {
            boxShadow: '1px 1px 0px #424242',
            transform: 'translate(1px, 1px)'
          }
        }
      }
    };
  } else if (variant === 'custom') {
    // Cyberpunk / Neon Style
    palette = {
      mode: 'dark',
      primary: { main: '#00ff00' }, // Neon Green
      secondary: { main: '#ff00ff' }, // Neon Magenta
      background: {
        default: '#0a0a12',
        paper: 'rgba(20, 20, 30, 0.9)'
      },
      text: {
        primary: '#00ff00',
        secondary: '#ff00ff'
      }
    };
    typography.fontFamily = '"Orbitron", "Roboto", sans-serif';
    components.MuiPaper = {
      styleOverrides: {
        root: {
          border: '1px solid #00ff00',
          boxShadow: '0 0 10px rgba(0, 255, 0, 0.3)',
          background: 'rgba(10, 10, 20, 0.8)',
          backdropFilter: 'blur(10px)'
        }
      }
    };
    components.MuiButton = {
      styleOverrides: {
        root: {
          borderRadius: 4,
          border: '1px solid #00ff00',
          color: '#00ff00',
          '&:hover': {
            background: 'rgba(0, 255, 0, 0.1)',
            boxShadow: '0 0 15px rgba(0, 255, 0, 0.5)'
          }
        }
      }
    };
  }

  const base: any = {
    palette,
    typography,
    components
  };

  return createTheme(base);
}

export default createAppTheme('light', 14, 'default');
