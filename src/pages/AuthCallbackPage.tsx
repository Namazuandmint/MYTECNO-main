import React, { useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Box, CircularProgress, Typography } from '@mui/material';
import { jwtDecode } from 'jwt-decode';

interface AuthCallbackPageProps {
  handleLogin: (token?: string) => void;
}

const AuthCallbackPage: React.FC<AuthCallbackPageProps> = ({ handleLogin }) => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    const token = searchParams.get('token');

    if (token) {
      try {
        // トークンが有効か確認
        const decoded: any = jwtDecode(token);
        if (decoded.exp * 1000 > Date.now()) {
          // トークンをlocalStorageに保存
          localStorage.setItem('token', token);
          // Appコンポーネントのログイン状態を更新（トークンを明示的に渡す）
          handleLogin(token);
          // ホームページにリダイレクト
          navigate('/home', { replace: true });
        } else {
          // トークン有効期限切れ
          navigate('/login?error=token_expired', { replace: true });
        }
      } catch (error) {
        console.error('Invalid token:', error);
        navigate('/login?error=invalid_token', { replace: true });
      }
    } else {
      // トークンがない場合はログインページにリダイレクト
      navigate('/login?error=auth_callback_failed', { replace: true });
    }
  }, [searchParams, navigate, handleLogin]);

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: '80vh',
      }}
    >
      <CircularProgress />
      <Typography sx={{ mt: 2 }}>認証処理中です...</Typography>
    </Box>
  );
};

export default AuthCallbackPage;
