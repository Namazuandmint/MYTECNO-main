import { useState } from 'react';
import { Box, TextField, Button, Typography, Checkbox, FormControlLabel, Paper, Card, CardContent, Divider } from '@mui/material';
import { Send as SendIcon, Info as InfoIcon } from '@mui/icons-material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs'
import dayjs, { Dayjs } from 'dayjs';
import 'dayjs/locale/ja';
import { jwtDecode } from 'jwt-decode';
import { useSnackbar } from '../contexts/SnackbarContext';

dayjs.locale('ja');

interface DecodedToken {
  id: number;
  username: string;
  role: string;
  departmentName: string;
  iat: number;
  exp: number;
}

export default function ApplicationForm() {
  const { showSnackbar } = useSnackbar();
  const [reason, setReason] = useState('');
  const [requestedDate, setRequestedDate] = useState<Dayjs | null>(dayjs());
  const [isSpecialApproval, setIsSpecialApproval] = useState(false);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const [isOvertime, setIsOvertime] = useState(false);
  const [isPartialTelework, setIsPartialTelework] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!reason.trim() || !requestedDate) {
      showSnackbar('申請希望日と理由を両方入力してください。', 'error');
      return;
    }

    const today = dayjs().format('YYYY-MM-DD');
    const selectedDate = requestedDate.format('YYYY-MM-DD');

    if (today === selectedDate && !isSpecialApproval) {
      showSnackbar('申請日と申請希望日が同日の場合、特認チェックボックスにチェックが必要です。', 'error');
      return;
    }

    // 勤務時間の計算
    const start = dayjs(`2000-01-01 ${startTime}`);
    const end = dayjs(`2000-01-01 ${endTime}`);
    const duration = end.diff(start, 'hour', true); // 時間単位で差を計算

    if (duration > 8 && !isOvertime) {
      showSnackbar('8時間を超えて勤務する場合は、チェックボックスにチェックを入れてください。', 'error');
      return;
    }

    try {
      const token = localStorage.getItem('token');
      if (!token) {
        showSnackbar('認証トークンが見つかりません。', 'error');
        return;
      }
      const decodedToken: DecodedToken = jwtDecode(token);
      const employeeId = decodedToken.username; // JWTのusernameはemployeeId

      const applicationDate = dayjs().format('YYYY-MM-DD HH:mm:ss');

      const response = await fetch('http://localhost:3001/api/applications', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          employeeId, // 社員番号を追加
          reason,
          applicationDate,
          requestedDate: requestedDate.format('YYYY-MM-DD'),
          isSpecialApproval,
          startTime,
          endTime,
          isOvertime,
          isPartialTelework
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || '申請の作成に失敗しました。');
      }

      showSnackbar('申請が正常に作成されました。', 'success');
      setReason('');
      setRequestedDate(dayjs());
      setIsSpecialApproval(false);
      setIsOvertime(false);
      setIsPartialTelework(false);
    } catch (err: any) {
      showSnackbar(err.message, 'error');
    }
  };

  return (
    <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale="ja">
      <Box>
      <Typography variant="h4" gutterBottom sx={{ fontWeight: 'bold', mb: 3 }}>
        新規申請
      </Typography>
      
      {/* 注意事項 */}
      <Card sx={{ mb: 3, bgcolor: 'info.lighter', borderLeft: 4, borderColor: 'info.main' }}>
        <CardContent>
          <Box sx={{ display: 'flex', alignItems: 'flex-start' }}>
            <InfoIcon sx={{ mr: 1, color: 'info.main', mt: 0.5 }} />
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>
                申請時の注意事項
              </Typography>
              <Typography variant="body2" component="div">
                ・ 申請希望日は本日以降の日付を選択してください<br />
                ・ 当日申請の場合は「特認」にチェックが必要です<br />
                ・ 理由は具体的に記載してください
              </Typography>
            </Box>
          </Box>
        </CardContent>
      </Card>

      <Paper elevation={2} sx={{ p: 3 }}>
        <form onSubmit={handleSubmit}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {/* 申請希望日 */}
            <Box>
              <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold' }}>
                申請希望日 *
              </Typography>
              <DatePicker
                label="日付を選択"
                value={requestedDate}
                onChange={(newValue: Dayjs | null) => setRequestedDate(newValue)}
                minDate={dayjs()}
                sx={{ width: '100%', maxWidth: '300px' }}
              />
            </Box>

            <Divider />

            {/* 勤務時間 */}
            <Box>
              <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold' }}>
                勤務時間
              </Typography>
              <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                <TextField
                  label="開始時刻"
                  type="time"
                  value={startTime}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setStartTime(e.target.value)}
                  InputLabelProps={{
                    shrink: true,
                  }}
                  sx={{ flex: 1, minWidth: '150px' }}
                />
                <TextField
                  label="終了時刻"
                  type="time"
                  value={endTime}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEndTime(e.target.value)}
                  InputLabelProps={{
                    shrink: true,
                  }}
                  sx={{ flex: 1, minWidth: '150px' }}
                />
              </Box>
               <FormControlLabel
                control={
                  <Checkbox
                    checked={isOvertime}
                    onChange={(e) => setIsOvertime(e.target.checked)}
                    name="isOvertime"
                  />
                }
                label="8時間以上の勤務"
              />
            </Box>

            <Divider />

            {/* 理由 */}
            <Box>
              <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold' }}>
                理由 *
              </Typography>
              <TextField
                placeholder="在宅勤務を希望する理由を具体的に記載してください"
                variant="outlined"
                fullWidth
                multiline
                rows={4}
                value={reason}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setReason(e.target.value)}
                required
              />
            </Box>

            <Divider />

            {/* 特認チェックボックスと送信ボタン */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={isSpecialApproval}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setIsSpecialApproval(e.target.checked)}
                    name="specialApproval"
                    color="warning"
                  />
                }
                label={
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                      特認申請
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      当日申請の場合はチェックが必要です
                    </Typography>
                  </Box>
                }
              />
              <FormControlLabel
                control={
                  <Checkbox
                    checked={isPartialTelework}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setIsPartialTelework(e.target.checked)}
                    name="isPartialTelework"
                    color="primary" // または別の色
                  />
                }
                label={
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                      部分在宅勤務申請
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      特定の時間帯のみ在宅勤務を希望する場合
                    </Typography>
                  </Box>
                }
              />
              <Button 
                type="submit" 
                variant="contained" 
                size="large"
                startIcon={<SendIcon />}
                sx={{ minWidth: '150px' }}
              >
                申請する
              </Button>
            </Box>
          </Box>
        </form>
      </Paper>
      </Box>
    </LocalizationProvider>
  );
}
