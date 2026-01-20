import { useState, useEffect } from 'react';
import { Box, Typography, Paper, Grid, Button, Modal, Card, CardContent, List, ListItem, ListItemText, ListItemIcon, Chip } from '@mui/material';
import { AccessTime, EventNote, CalendarMonth, Close as CloseIcon, Home as HomeIcon, CheckCircle as CheckCircleIcon, Cancel as CancelIcon, AccessTime as AccessTimeIcon, TrendingUp } from '@mui/icons-material';
import Calendar from 'react-calendar';
import 'react-calendar/dist/Calendar.css';
import dayjs from 'dayjs';
import type { ApplicationData } from '../types/ApplicationData';

interface UserStats {
  username: string;
  remote_work_count: number;
}

interface ApprovedDate {
  id: number;
  requested_date: string;
  start_time: string;
  end_time: string;
  username: string;
}

function HomePage() {
  const [userStats, setUserStats] = useState<UserStats | null>(null);
  const [error, setError] = useState('');
  const [time, setTime] = useState(dayjs());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [approvedDates, setApprovedDates] = useState<ApprovedDate[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [recentApplications, setRecentApplications] = useState<ApplicationData[]>([]);

  const getStatusIcon = (status: ApplicationData['status']) => {
    switch (status) {
      case '承認':
        return <CheckCircleIcon fontSize="small" color="success" />;
      case '否認':
        return <CancelIcon fontSize="small" color="error" />;
      case '申請中':
        return <AccessTimeIcon fontSize="small" color="warning" />;
      default:
        return null;
    }
  };

  const getStatusColor = (status: ApplicationData['status']) => {
    switch (status) {
      case '承認': return 'success';
      case '否認': return 'error';
      case '申請中': return 'warning';
      default: return 'default';
    }
  };

  // 今週の在宅勤務回数を計算
  const weeklyRemoteWorkCount = approvedDates.filter(date => {
    const d = dayjs(date.requested_date);
    const startOfWeek = dayjs().startOf('week');
    const endOfWeek = dayjs().endOf('week');
    return d.isAfter(startOfWeek) && d.isBefore(endOfWeek);
  }).length;

  // 次の在宅勤務日を取得
  const nextRemoteWorkDate = approvedDates
    .filter(date => dayjs(date.requested_date).isAfter(dayjs(), 'day'))
    .sort((a, b) => dayjs(a.requested_date).diff(dayjs(b.requested_date)))[0];

  useEffect(() => {
    const fetchUserStats = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await fetch('http://localhost:3001/api/user/stats', {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        if (!response.ok) throw new Error('ユーザー統計の取得に失敗しました。');
        const data = await response.json();
        setUserStats(data);
      } catch (err: any) {
        setError(err.message);
      }
    };

    const fetchApprovedDates = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await fetch('http://localhost:3001/api/calendar/my-approved', {
          headers: { 'Authorization': `Bearer ${token}` },
        });
        if (!response.ok) throw new Error('承認済み日程の取得に失敗しました。');
        const data = await response.json();
        setApprovedDates(data);
      } catch (err: any) {
        console.error('承認済み日程の取得エラー:', err);
      }
    };

    const fetchRecentApplications = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await fetch('http://localhost:3001/api/applications/my?page=1&limit=3', {
          headers: { 'Authorization': `Bearer ${token}` },
        });

        if (!response.ok) throw new Error('申請履歴の取得に失敗しました。');

        const { applications: fetchedApplications } = await response.json();

        const formattedData = fetchedApplications.map((app: ApplicationData) => ({
          ...app,
          applicationDate: app.applicationDate
            ? dayjs(app.applicationDate).format('YYYY/MM/DD HH:mm')
            : '',
          requestedDate: app.requestedDate
            ? dayjs(app.requestedDate).format('YYYY/MM/DD')
            : '',
          processedAt: app.processedAt
            ? dayjs(app.processedAt).format('YYYY/MM/DD HH:mm')
            : null,
        }));

        setRecentApplications(formattedData);
      } catch (err) {
        console.error('申請履歴の取得エラー:', err);
      }
    };

    fetchUserStats();
    fetchApprovedDates();
    fetchRecentApplications();

    const timer = setInterval(() => {
      setTime(dayjs());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  return (
    <Box sx={{ pb: 4 }}>
      {userStats && (
        <Box sx={{ mb: 4, textAlign: 'center' }}>
          <Typography variant="h4" gutterBottom sx={{ fontWeight: 'bold', color: 'primary.main' }}>
            ようこそ、{userStats.username}さん
          </Typography>
          <Typography variant="body1" color="text.secondary">
            効率的な在宅勤務ライフをサポートします
          </Typography>
        </Box>
      )}

      {error && (
        <Paper sx={{ p: 2, mb: 3, bgcolor: 'error.light', color: 'error.contrastText', mx: 2 }}>
          <Typography>{error}</Typography>
        </Paper>
      )}

      <Box sx={{ maxWidth: 1200, mx: 'auto', px: 2 }}>
        <Grid spacing={3} container>

          {/* 1. 現在の時刻 & カレンダーボタン */}
          <Grid size={{ xs: 12, md: 6 }}>
            <Card elevation={3} sx={{ height: '100%', borderRadius: 4, overflow: 'visible' }}>
              <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <AccessTime color="primary" />
                    <Typography variant="h6" fontWeight="bold" color="text.secondary">現在時刻</Typography>
                  </Box>
                  <Button
                    variant="contained"
                    size="small"
                    startIcon={<CalendarMonth />}
                    onClick={() => setCalendarOpen(true)}
                    sx={{ borderRadius: 20, textTransform: 'none', boxShadow: 2 }}
                  >
                    カレンダー
                  </Button>
                </Box>

                <Box sx={{ textAlign: 'center', py: 2 }}>
                  <Typography variant="h2" sx={{ fontWeight: 'bold', fontFamily: 'monospace', letterSpacing: 4, color: 'primary.main' }}>
                    {time.format('HH:mm:ss')}
                  </Typography>
                  <Typography variant="h6" color="text.secondary" sx={{ mt: 1 }}>
                    {time.format('YYYY年MM月DD日 (ddd)')}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          </Grid>

          {/* 2. 在宅勤務推移グラフ */}
          <Grid size={{ xs: 12, md: 6 }}>
            <Card elevation={3} sx={{ height: '100%', borderRadius: 4 }}>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                  <TrendingUp color="primary" />
                  <Typography variant="h6" fontWeight="bold" color="text.secondary">直近30日の推移</Typography>
                </Box>

                <Box sx={{ height: 160, width: '100%' }}>
                  {(() => {
                    const width = 500;
                    const height = 160;
                    const padding = 20;
                    const today = dayjs();
                    const start = today.subtract(29, 'day').startOf('day');

                    const days = Array.from({ length: 30 }, (_, i) => {
                      const d = start.add(i, 'day');
                      return {
                        date: d,
                        label: d.format('MM/DD'),
                        key: d.format('YYYY-MM-DD'),
                        count: 0
                      };
                    });

                    approvedDates.forEach(date => {
                      const d = dayjs(date.requested_date);
                      const dayObj = days.find(day => day.key === d.format('YYYY-MM-DD'));
                      if (dayObj) dayObj.count++;
                    });

                    const maxCount = Math.max(...days.map(d => d.count), 1);

                    const points = days.map((d, i) => {
                      const x = padding + (i * (width - padding * 2) / (days.length - 1));
                      const y = height - padding - (d.count / maxCount) * (height - padding * 2);
                      return `${x},${y}`;
                    }).join(' ');

                    return (
                      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: '100%' }}>
                        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#e0e0e0" strokeWidth="1" />
                        <line x1={padding} y1={padding} x2={width - padding} y2={padding} stroke="#e0e0e0" strokeWidth="1" strokeDasharray="4" />
                        <polyline fill="none" stroke="#1976d2" strokeWidth="3" points={points} strokeLinecap="round" strokeLinejoin="round" />
                        {days.map((d, i) => {
                          const x = padding + (i * (width - padding * 2) / (days.length - 1));
                          const y = height - padding - (d.count / maxCount) * (height - padding * 2);
                          return (
                            <g key={i}>
                              <circle cx={x} cy={y} r={d.count > 0 ? 4 : 2} fill={d.count > 0 ? "#1976d2" : "#bdbdbd"} />
                              {i % 7 === 0 && (
                                <text x={x} y={height - 5} fontSize="10" textAnchor="middle" fill="#757575">
                                  {d.label}
                                </text>
                              )}
                            </g>
                          );
                        })}
                      </svg>
                    );
                  })()}
                </Box>
              </CardContent>
            </Card>
          </Grid>

          {/* 3. 今週の在宅勤務数 */}
          <Grid size={{ xs: 12, md: 4 }}>
            <Card elevation={3} sx={{ height: '100%', borderRadius: 4, bgcolor: 'success.light', color: 'white' }}>
              <CardContent sx={{ textAlign: 'center', py: 4 }}>
                <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 1, mb: 1 }}>
                  <HomeIcon sx={{ fontSize: 32 }} />
                  <Typography variant="h6" fontWeight="bold">今週の在宅勤務</Typography>
                </Box>
                <Typography variant="h1" fontWeight="bold" sx={{ my: 2 }}>
                  {weeklyRemoteWorkCount}
                </Typography>
                <Typography variant="h6">回</Typography>
              </CardContent>
            </Card>
          </Grid>

          {/* 4. 次の在宅勤務日 */}
          <Grid size={{ xs: 12, md: 4 }}>
            <Card elevation={3} sx={{ height: '100%', borderRadius: 4, bgcolor: 'info.light', color: 'white' }}>
              <CardContent sx={{ textAlign: 'center', py: 4 }}>
                <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 1, mb: 1 }}>
                  <EventNote sx={{ fontSize: 32 }} />
                  <Typography variant="h6" fontWeight="bold">次の在宅勤務日</Typography>
                </Box>
                {nextRemoteWorkDate ? (
                  <>
                    <Typography variant="h3" fontWeight="bold" sx={{ my: 2 }}>
                      {dayjs(nextRemoteWorkDate.requested_date).format('MM/DD')}
                    </Typography>
                    <Typography variant="h6">
                      {dayjs(nextRemoteWorkDate.requested_date).format('(ddd)')} {nextRemoteWorkDate.start_time.substring(0, 5)}~
                    </Typography>
                  </>
                ) : (
                  <Box sx={{ my: 4 }}>
                    <Typography variant="h5" sx={{ opacity: 0.8 }}>予定なし</Typography>
                  </Box>
                )}
              </CardContent>
            </Card>
          </Grid>

          {/* 5. 直近の申請ステータス */}
          <Grid size={{ xs: 12, md: 4 }}>
            <Card elevation={3} sx={{ height: '100%', borderRadius: 4 }}>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                  <AccessTimeIcon color="warning" />
                  <Typography variant="h6" fontWeight="bold" color="text.secondary">申請ステータス</Typography>
                </Box>

                {recentApplications.length > 0 ? (
                  <List disablePadding>
                    {recentApplications.map((app) => (
                      <ListItem key={app.id} sx={{ px: 0, py: 1, borderBottom: '1px solid #f0f0f0' }}>
                        <ListItemIcon sx={{ minWidth: 40 }}>
                          {getStatusIcon(app.status)}
                        </ListItemIcon>
                        <ListItemText
                          primary={
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Typography variant="body2" fontWeight="bold">
                                {dayjs(app.requestedDate).format('YYYY/MM/DD')}
                              </Typography>
                              <Chip
                                label={app.status}
                                size="small"
                                color={getStatusColor(app.status) as any}
                                variant="outlined"
                              />
                            </Box>
                          }
                          secondary={app.reason}
                          secondaryTypographyProps={{ noWrap: true, fontSize: '0.75rem' }}
                        />
                      </ListItem>
                    ))}
                  </List>
                ) : (
                  <Box sx={{ textAlign: 'center', py: 4, color: 'text.disabled' }}>
                    <Typography>履歴なし</Typography>
                  </Box>
                )}
              </CardContent>
            </Card>
          </Grid>

        </Grid>
      </Box>

      {/* カレンダーモーダル */}
      <Modal
        open={calendarOpen}
        onClose={() => {
          setCalendarOpen(false);
          setSelectedDate(null);
        }}
      >
        <Paper sx={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          p: 3,
          width: '90%',
          maxWidth: 600,
          maxHeight: '90vh',
          overflow: 'auto',
          borderRadius: 4,
          outline: 'none'
        }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
            <Typography variant="h5" fontWeight="bold" color="primary">
              在宅勤務カレンダー
            </Typography>
            <Button onClick={() => setCalendarOpen(false)} color="inherit">
              <CloseIcon />
            </Button>
          </Box>

          <Calendar
            locale="ja-JP"
            onClickDay={(date: Date) => setSelectedDate(date)}
            tileClassName={({ date }) => {
              const dateStr = dayjs(date).format('YYYY-MM-DD');
              const isApproved = approvedDates.some(d => dayjs(d.requested_date).format('YYYY-MM-DD') === dateStr);
              return isApproved ? 'approved-date' : '';
            }}
            tileContent={({ date }) => {
              const dateStr = dayjs(date).format('YYYY-MM-DD');
              const isApproved = approvedDates.some(d => dayjs(d.requested_date).format('YYYY-MM-DD') === dateStr);
              return isApproved ? <Box sx={{ fontSize: '10px', color: 'success.main' }}>●</Box> : null;
            }}
          />

          <style>{`
            .react-calendar { width: 100%; border: none; font-family: inherit; }
            .react-calendar__tile { padding: 10px 0; }
            .react-calendar__tile--now { background: #fff3e0; }
            .react-calendar__tile--active { background: #e3f2fd !important; color: black !important; }
            .approved-date { background-color: #e8f5e9; color: #2e7d32; font-weight: bold; }
          `}</style>

          {selectedDate && (
            <Box sx={{ mt: 3, p: 2, bgcolor: 'grey.50', borderRadius: 2 }}>
              <Typography variant="subtitle1" fontWeight="bold" sx={{ mb: 1 }}>
                {dayjs(selectedDate).format('YYYY年MM月DD日')} の予定
              </Typography>
              {(() => {
                const dateStr = dayjs(selectedDate).format('YYYY-MM-DD');
                const dayApps = approvedDates.filter(d => dayjs(d.requested_date).format('YYYY-MM-DD') === dateStr);

                if (dayApps.length === 0) return <Typography color="text.secondary">予定はありません</Typography>;

                return dayApps.map(app => (
                  <Box key={app.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                    <CheckCircleIcon color="success" fontSize="small" />
                    <Typography variant="body2">
                      {app.start_time.substring(0, 5)} - {app.end_time.substring(0, 5)} 在宅勤務
                    </Typography>
                  </Box>
                ));
              })()}
            </Box>
          )}
        </Paper>
      </Modal>
    </Box>
  );
}

export default HomePage;