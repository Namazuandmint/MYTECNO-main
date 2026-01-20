import React, { useState, useEffect } from 'react';
import { Modal, Box, Typography, TextField, Button, Alert, MenuItem, Select, FormControl, InputLabel } from '@mui/material';
import { jwtDecode } from 'jwt-decode';

  interface ProfileSetupModalProps {
    open: boolean;
    onClose: () => void;
    onProfileSetupComplete: (newToken: string) => void;
  }

  const modalStyle = {
    position: 'absolute' as 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    width: 400,
    bgcolor: 'background.paper',
    border: '2px solid #000',
    boxShadow: 24,
    p: 4,
  };

  const ProfileSetupModal: React.FC<ProfileSetupModalProps> = ({ open, onClose, onProfileSetupComplete }) => {
    const [username, setUsername] = useState(''); // display_name
    const [employeeId, setEmployeeId] = useState<string | null>(null); // 自動生成された社員番号（表示のみ）
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [departments, setDepartments] = useState<Array<{id:number;name:string}>>([]);
    const [selectedDept, setSelectedDept] = useState<number | ''>('');

    // モーダルが開かれた時、JWTから社員番号を取得して表示
    React.useEffect(() => {
      if (open) {
        const token = localStorage.getItem('token');
        if (token) {
          try {
            const decoded: any = jwtDecode(token);
            setEmployeeId(decoded.employeeId || null);
          } catch (err) {
            console.error('Failed to decode token:', err);
            setEmployeeId(null);
          }
        }
      }
    }, [open]);

    // 部署一覧を取得
    useEffect(() => {
      const fetchDepartments = async () => {
        try {
          const token = localStorage.getItem('token');
          const res = await fetch('http://localhost:3001/api/departments', {
            headers: {
              'Authorization': `Bearer ${token}`,
            },
          });
          if (!res.ok) return;
          const data = await res.json();
          setDepartments(data.departments || []);
        } catch (e) {
          console.error('Failed to fetch departments', e);
        }
      };
      if (open) fetchDepartments();
    }, [open]);

    const handleSubmit = async () => {
      setError('');
      if (!username || !password || !confirmPassword || !selectedDept) { // display_name,password,departmentの確認
        setError('すべての項目（部署含む）を入力してください。');
        return;
      }
      if (password !== confirmPassword) {
        setError('パスワードが一致しません。');
        return;
      }
      if (password.length < 6) { // Basic password strength check
        setError('パスワードは6文字以上である必要があります。');
        return;
      }

      setLoading(true);
      try {
        const token = localStorage.getItem('token');
        const response = await fetch('http://localhost:3001/api/user/setup-profile', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          body: JSON.stringify({ display_name: username, password, department_id: selectedDept || undefined }), //  部署も送信
        });

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || 'プロファイル設定に失敗しました。');
        }

        // プロファイル設定が成功したら、新しいJWTでlocalStorageを更新
        localStorage.setItem('token', data.token);
        onProfileSetupComplete(data.token);
        onClose();
        // 初回登録完了後はホームへリダイレクト
        window.location.href = '/home';
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    return (
      <Modal
        open={open}
        aria-labelledby="profile-setup-modal-title"
        aria-describedby="profile-setup-modal-description"
        disableEscapeKeyDown
        onClose={() => {}} // Prevent closing by clicking outside or ESC key
        slotProps={{
          backdrop: {
            onClick: (e) => e.preventDefault(), // Prevent closing by clicking backdrop
          },
        }}
      >
        <Box sx={modalStyle}>
          <Typography id="profile-setup-modal-title" variant="h6" component="h2" gutterBottom>
            初回ログイン設定
          </Typography>
          <Typography id="profile-setup-modal-description" sx={{ mt: 2, mb: 3 }}>
            社員名とパスワードを設定してください。社員番号は自動で割り振られています。
          </Typography>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Box sx={{ mb: 2, p: 2, bgcolor: '#f5f5f5', borderRadius: 1 }}>
            <Typography variant="body2" color="textSecondary">
              社員番号
            </Typography>
            <Typography variant="h6" sx={{ mt: 0.5 }}>
              {employeeId || '読み込み中...'}
            </Typography>
          </Box>
          <FormControl fullWidth margin="normal">
            <InputLabel id="dept-select-label">部署</InputLabel>
            <Select
              labelId="dept-select-label"
              value={selectedDept}
              label="部署"
              onChange={(e) => setSelectedDept(e.target.value as number)}
            >
              {departments.map((d) => (
                <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <TextField
            label="社員名"
            fullWidth
            margin="normal"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          <TextField
            label="パスワード"
            type="password"
            fullWidth
            margin="normal"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <TextField
            label="パスワード確認"
            type="password"
            fullWidth
            margin="normal"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
          <Button
            variant="contained"
            color="primary"
            fullWidth
            sx={{ mt: 3 }}
            onClick={handleSubmit}
            disabled={loading}
          >
            {loading ? '設定中...' : '設定を完了する'}
          </Button>
        </Box>
      </Modal>
    );
  };

  export default ProfileSetupModal;
