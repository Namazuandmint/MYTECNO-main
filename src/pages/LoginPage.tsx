import React, { useState } from 'react';
import { Box, Typography, TextField, Button, Paper, InputAdornment, IconButton, Alert } from '@mui/material';
import { useNavigate } from 'react-router-dom';

interface LoginPageProps {
  handleLogin: (token?: string) => void;
}

function LoginPage({ handleLogin }: LoginPageProps) {
  const navigate = useNavigate();
  const [usernameInput, setUsernameInput] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false); // ログイン処理中のみ true
  const [showPassword, setShowPassword] = useState(false);

  React.useEffect(() => {
    console.log('[LoginPage] Mounted. isLoggedIn state:', !localStorage.getItem('token') ? 'no token' : 'has token');
  }, []);

  const onLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const response = await fetch('http://localhost:3001/api/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ employeeId: usernameInput.trim(), password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'ログインに失敗しました。');
      }

      localStorage.setItem('token', data.token);
      handleLogin(data.token);
      navigate('/home');

    } catch (err: any) {
      setError(err.message);
      setIsLoading(false);
    }
  };

  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
      <Paper elevation={3} sx={{ p: 4, maxWidth: 400, width: '100%', borderRadius: 2 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', mb: 2 }}>
          <Box sx={{ mb: 1 }}>
            {/* Use public vite.svg as login icon to keep it lightweight and consistent */}
            <img src="/vite.svg" alt="ログインアイコン" width={48} height={48} style={{ display: 'block' }} />
          </Box>
          <Typography variant="h4" align="center" gutterBottom>
            ログイン
          </Typography>
          <Typography variant="body2" color="text.secondary" align="center">
            在宅勤務申請システム
          </Typography>
        </Box>
        <form onSubmit={onLogin}>
          <TextField
            label="社員番号"
            variant="outlined"
            fullWidth
            margin="normal"
            value={usernameInput}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUsernameInput(e.target.value)}
            required
          />
          <TextField
            label="パスワード"
            variant="outlined"
            type={showPassword ? 'text' : 'password'}
            fullWidth
            margin="normal"
            value={password}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    onClick={() => setShowPassword(!showPassword)}
                    edge="end"
                  >
                    {showPassword ? (
                      // Inline "eye off" icon
                      <svg width="20" height="20" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                        <path fill="currentColor" d="M12 6a9.77 9.77 0 018.11 4.5 1 1 0 010 1A9.77 9.77 0 0112 16a9.77 9.77 0 01-8.11-4.5 1 1 0 010-1A9.77 9.77 0 0112 6m0-2C7.58 4 3.73 6.6 1 11c2.73 4.4 6.58 7 11 7s8.27-2.6 11-7C20.27 6.6 16.42 4 12 4z" />
                        <path fill="currentColor" d="M2 2l20 20-1.5 1.5L.5 3.5 2 2z" />
                      </svg>
                    ) : (
                      // Inline "eye" icon
                      <svg width="20" height="20" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                        <path fill="currentColor" d="M12 5c-7 0-11 6-11 7s4 7 11 7 11-6 11-7-4-7-11-7zm0 12a5 5 0 110-10 5 5 0 010 10z" />
                      </svg>
                    )}
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />
          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
          <Button
            type="submit"
            variant="contained"
            fullWidth
            size="large"
            sx={{ mt: 3 }}
            disabled={isLoading}
          >
            {isLoading ? 'ログイン中...' : 'ログイン'}
          </Button>
        </form>
        <Button
          variant="outlined"
          fullWidth
          size="large"
          sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 1 }}
          onClick={() => { window.location.href = 'http://localhost:3001/auth/google'; }}
        >
          <svg version="1.1" xmlns="http://www.w3.org/2000/svg" width="18px" height="18px" viewBox="0 0 48 48">
            <g>
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
              <path fill="none" d="M0 0h48v48H0z"></path>
            </g>
          </svg>
          Googleでログイン
        </Button>
        <Button
          variant="outlined"
          fullWidth
          size="large"
          sx={{ mt: 1, display: 'flex', alignItems: 'center', gap: 1 }}
          onClick={() => { window.location.href = 'http://localhost:3001/auth/microsoft'; }}
        >
          <svg width="21" height="21" viewBox="0 0 21 21" style={{ marginRight: '8px' }}>
            <path fill="#f25022" d="M1 1h9v9H1z"/>
            <path fill="#00a4ef" d="M1 11h9v9H1z"/>
            <path fill="#7fba00" d="M11 1h9v9h-9z"/>
            <path fill="#ffb900" d="M11 11h9v9h-9z"/>
          </svg>
          Microsoftでログイン
        </Button>
      </Paper>
    </Box>
  );
}

export default LoginPage;
