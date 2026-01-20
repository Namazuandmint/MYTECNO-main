import React, { useState } from 'react';
import { Box, Typography, TextField, Button, Paper } from '@mui/material';
import { jwtDecode } from 'jwt-decode';
import { useSnackbar } from '../contexts/SnackbarContext';

export default function AccountSettings() {
  const { showSnackbar } = useSnackbar();
  const [email, setEmail] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  React.useEffect(() => {
    // Load current account info from localStorage/token if available
    const token = localStorage.getItem('token');
    if (token) {
      try {
        const payload: any = jwtDecode(token);
        setEmail(payload.email || '');
        setEmployeeId(payload.employeeId || '');
        setDisplayName(payload.name || '');
      } catch (_) { }
    }
  }, []);

  const onSave = async () => {
    setIsSubmitting(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('http://localhost:3001/api/user/setup-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ display_name: displayName, email })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || '保存に失敗しました');
      showSnackbar('アカウント情報を更新しました', 'success');
    } catch (e: any) {
      showSnackbar(e.message || 'エラーが発生しました', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const onRequestPasswordChange = async () => {
    setIsSubmitting(true);
    try {
      // For this example, we'll call an endpoint that would initiate a password reset flow
      const token = localStorage.getItem('token');
      const res = await fetch('http://localhost:3001/api/users/request-password-change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'パスワード変更リクエストに失敗しました');
      showSnackbar('パスワード変更リクエストを送信しました。管理者からの連絡をお待ちください。', 'info');
    } catch (e: any) {
      showSnackbar(e.message || 'エラーが発生しました', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Paper sx={{ p: 3 }}>
      <Typography variant="h6" sx={{ mb: 2 }}>アカウント情報</Typography>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <TextField
          label="社員番号"
          value={employeeId}
          disabled
          fullWidth
          variant="outlined"
        />
        <TextField
          label="メールアドレス"
          value={email}
          disabled
          placeholder="未設定"
          fullWidth
          variant="outlined"
        />
        <TextField
          label="表示名"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          fullWidth
          variant="outlined"
        />
        <Box sx={{ display: 'flex', gap: 2, mt: 2 }}>
          <Button variant="contained" onClick={onSave} disabled={isSubmitting}>保存</Button>
        </Box>
      </Box>
    </Paper>
  );
}