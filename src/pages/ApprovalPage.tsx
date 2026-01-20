import { useState, useEffect } from 'react';
import { Box, Typography, Tabs, Tab, Paper, Badge } from '@mui/material';
import { HourglassEmpty, CheckCircle } from '@mui/icons-material';
import ApplicationList from '../components/applications/ApplicationList';
import type { ApplicationData } from '../types/ApplicationData'; // 型定義をインポート
import dayjs from 'dayjs';
import { jwtDecode } from 'jwt-decode';
import { useSnackbar } from '../contexts/SnackbarContext';

interface DecodedToken {
  id: number;
  username: string;
  role: string;
  departmentName: string;
  iat: number;
  exp: number;
}

function ApprovalPage() {
  const { showSnackbar } = useSnackbar();
  const [applications, setApplications] = useState<ApplicationData[]>([]);
  
  // タブ選択用のステート
  const [selectedTab, setSelectedTab] = useState<'pending' | 'processed'>('pending'); // 'pending' (申請中) または 'processed' (承認済み/否認)

  // APIから申請一覧を取得する関数
  const fetchApplications = async (statusFilter?: 'pending' | 'processed') => {
    try {
      const token = localStorage.getItem('token');
       if (!token) {
        showSnackbar("認証トークンがありません。", 'error');
        return;
      }
      const decodedToken: DecodedToken = jwtDecode(token);
      const currentUsername = decodedToken.username;

      // 全データを取得
      let apiUrl = `http://localhost:3001/api/approver/applications?limit=1000`;
      if (statusFilter === 'pending') {
        apiUrl += '&status=pending';
      } else if (statusFilter === 'processed') {
        apiUrl += '&status=processed';
      }

      const response = await fetch(apiUrl, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('申請一覧の取得に失敗しました。');
      }

      const { applications: fetchedApplications } = await response.json();
      
      // 自分の申請を除外する (社員番号で比較)
      const filteredApplications = fetchedApplications.filter((app: ApplicationData) => {
        // employeeId が存在し、かつ現在のユーザーの社員番号と一致する申請は除外する
        return !(app.employeeId && app.employeeId === currentUsername);
      });

      // 日付のフォーマットを整える
      const formattedData = filteredApplications.map((app: ApplicationData) => ({
        ...app,
        applicationDate: app.applicationDate ? dayjs(app.applicationDate).format('YYYY/MM/DD HH:mm') : '',
        requestedDate: app.requestedDate ? dayjs(app.requestedDate).format('YYYY/MM/DD') : '',
        processedAt: app.processedAt ? dayjs(app.processedAt).format('YYYY/MM/DD HH:mm') : null,
      }));
      setApplications(formattedData);

    } catch (err: any) {
      showSnackbar(err.message, 'error');
    }
  };

  // コンポーネントのマウント時とタブ変更時に申請一覧を取得
  useEffect(() => {
    fetchApplications(selectedTab);
  }, [selectedTab]);

  // 申請ステータスを更新する関数
  const updateApplicationStatus = async (id: number, newStatus: ApplicationData['status'], denialReason?: string) => {
    try {
      const token = localStorage.getItem('token');
      const requestBody: { newStatus: string; denialReason?: string } = { newStatus };
      
      // 否認の場合は理由を追加
      if (newStatus === '否認' && denialReason) {
        requestBody.denialReason = denialReason;
      }
      
      const response = await fetch(`http://localhost:3001/api/applications/${id}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Unknown error' }));
        throw new Error(`申請ステータスの更新に失敗しました。 Status: ${response.status}, Message: ${errorData.message}`);
      }

      showSnackbar(`申請ID:${id} のステータスを「${newStatus}」に更新しました。`, 'success');
      // 成功したら申請一覧を再取得して画面を更新
      fetchApplications(selectedTab);

    } catch (err: any) {
      showSnackbar(err.message, 'error');
    }
  };

  const title = selectedTab === 'pending' ? '承認待ち一覧' : '承認済み一覧';

  return (
    <Box>
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" gutterBottom sx={{ fontWeight: 'bold' }}>
          承認ページ
        </Typography>
        <Typography variant="body2" color="text.secondary">
          部門の在宅勤務申請を承認・否認できます
        </Typography>
      </Box>

      <Paper elevation={1} sx={{ mb: 3 }}>
        <Tabs 
          value={selectedTab} 
          onChange={(_event: React.SyntheticEvent, newValue: 'pending' | 'processed') => {
            setSelectedTab(newValue);
          }} 
          aria-label="application status tabs"
          sx={{
            '& .MuiTab-root': {
              minHeight: 64,
              fontSize: '1rem',
              fontWeight: 600,
            },
          }}
        >
          <Tab 
            icon={<HourglassEmpty />} 
            iconPosition="start" 
            label={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                申請中
                {selectedTab === 'pending' && applications.length > 0 && (
                  <Badge badgeContent={applications.length} color="warning" max={99} />
                )}
              </Box>
            }
            value="pending" 
          />
          <Tab 
            icon={<CheckCircle />} 
            iconPosition="start" 
            label={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                承認済み / 否認
                {selectedTab === 'processed' && applications.length > 0 && (
                  <Badge badgeContent={applications.length} color="default" max={99} />
                )}
              </Box>
            }
            value="processed" 
          />
        </Tabs>
      </Paper>

      <ApplicationList 
        title={title} 
        applications={applications} 
        updateApplicationStatus={updateApplicationStatus} 
        selectedTab={selectedTab}
        showPagination={true}
      />
      
    </Box>
  );
}

export default ApprovalPage;
