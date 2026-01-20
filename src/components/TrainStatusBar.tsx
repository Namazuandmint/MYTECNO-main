import { Box, Chip, Typography, Tooltip, Skeleton } from '@mui/material';
import { useEffect, useState } from 'react';

type TrainStatusLevel = 'normal' | 'delay' | 'suspended';

type TrainStatusItem = {
  symbol: string;
  line: string;
  status: string;
  level: TrainStatusLevel;
  sourceUrl: string;
};

const JR_LINES = new Set([
  '山手線',
  '京浜東北線',
  '宇都宮線',
  '東海道線',
  '横須賀線',
  '総武快速線',
  '京葉線',
  '中央線',
  '埼京線',
  '湘南新宿ライン',
  '高崎線',
  '常磐線',
  '成田線',
  '内房線',
  '外房線',
  '京葉線',
]);

function openInNewTab(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}

function getStatusColor(level: TrainStatusLevel) {
  switch (level) {
    case 'normal':
      return 'success.main';
    case 'delay':
      return 'warning.main';
    case 'suspended':
      return 'error.main';
    default:
      return 'text.secondary';
  }
}

export default function TrainStatusBar() {
  const [trainStatus, setTrainStatus] = useState<{
    jr: TrainStatusItem[];
    private: TrainStatusItem[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchTrainStatus = async () => {
      try {
        setLoading(true);
        const token = localStorage.getItem('token');
        const response = await fetch('http://localhost:3001/api/train-status', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });

        if (!response.ok) {
          throw new Error('運行情報の取得に失敗しました');
        }

        const data = await response.json();
        if (data?.items && Array.isArray(data.items)) {
          const jrLines = data.items.filter((item: TrainStatusItem) => 
            JR_LINES.has(item.line) || item.line.includes('JR')
          );
          const privateLines = data.items.filter(
            (item: TrainStatusItem) => !JR_LINES.has(item.line) && !item.line.includes('JR')
          );
          setTrainStatus({ jr: jrLines, private: privateLines });
        }
      } catch (err) {
        console.error('運行情報の取得中にエラーが発生しました:', err);
        setError('運行情報の取得に失敗しました');
      } finally {
        setLoading(false);
      }
    };

    fetchTrainStatus();
    const interval = setInterval(fetchTrainStatus, 60000); // Update every minute
    return () => clearInterval(interval);
  }, []);

  const renderStatusChip = (item: TrainStatusItem) => (
    <Tooltip 
      key={`${item.symbol}-${item.line}`} 
      title={`${item.status} (${item.sourceUrl ? 'クリックで詳細を表示' : '詳細情報なし'})`} 
      arrow
    >
      <Chip
        size="small"
        label={`[${item.symbol}] ${item.line}`}
        variant="outlined"
        clickable={!!item.sourceUrl}
        onClick={() => item.sourceUrl && openInNewTab(item.sourceUrl)}
        sx={{
          height: 22,
          '& .MuiChip-label': { 
            px: 1, 
            fontSize: '0.75rem',
          },
          borderColor: getStatusColor(item.level),
          color: getStatusColor(item.level),
          '&:hover': {
            bgcolor: `${getStatusColor(item.level)}15`,
          },
        }}
      />
    </Tooltip>
  );

  const renderSkeletons = (count: number) => (
    <Box sx={{ display: 'flex', gap: 0.75 }}>
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} variant="rectangular" width={80} height={22} />
      ))}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
        <Typography
          variant="caption"
          sx={{ color: 'text.secondary', whiteSpace: 'nowrap', flexShrink: 0, fontWeight: 'bold' }}
        >
          JR線
        </Typography>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.75,
            overflowX: 'auto',
            minWidth: 0,
            '&::-webkit-scrollbar': { display: 'none' },
            msOverflowStyle: 'none',
            scrollbarWidth: 'none',
            py: 0.5,
          }}
        >
          {loading ? (
            renderSkeletons(3)
          ) : error ? (
            <Typography variant="caption" color="error">
              {error}
            </Typography>
          ) : (
            trainStatus?.jr.map(renderStatusChip)
          )}
        </Box>
      </Box>
      
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
        <Typography
          variant="caption"
          sx={{ color: 'text.secondary', whiteSpace: 'nowrap', flexShrink: 0, fontWeight: 'bold' }}
        >
          私鉄
        </Typography>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.75,
            overflowX: 'auto',
            minWidth: 0,
            '&::-webkit-scrollbar': { display: 'none' },
            msOverflowStyle: 'none',
            scrollbarWidth: 'none',
            py: 0.5,
          }}
        >
          {loading ? (
            renderSkeletons(3)
          ) : error ? null : (
            trainStatus?.private.map(renderStatusChip)
          )}
        </Box>
      </Box>
    </Box>
  );
}
