import { Box, Chip, Typography, Tooltip, Skeleton, IconButton } from '@mui/material';
import { useEffect, useState, useRef } from 'react';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';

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
 '上野東京ライン',
  '高崎線',
  '常磐線',
  '成田線',
  '内房線',
  '外房線',
  '川越線',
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
  const [jrLines, setJrLines] = useState<TrainStatusItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAutoScrolling, setIsAutoScrolling] = useState(true);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const animationFrameRef = useRef<number>();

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
          const filteredJrLines = data.items.filter((item: TrainStatusItem) => 
            JR_LINES.has(item.line) || item.line.includes('JR')
          );
          setJrLines(filteredJrLines);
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

  // Auto-scroll functionality
  useEffect(() => {
    if (!isAutoScrolling || !scrollContainerRef.current) {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      return;
    }

    const scrollContainer = scrollContainerRef.current;
    let scrollPosition = 0;
    let scrollDirection = 1;
    const scrollSpeed = 1; // pixels per frame

    const scroll = () => {
      if (!scrollContainer) return;

      // Calculate total scrollable width
      const maxScroll = scrollContainer.scrollWidth - scrollContainer.clientWidth;
      
      // Update scroll position
      scrollPosition += scrollSpeed * scrollDirection;

      // Check boundaries and reverse direction
      if (scrollPosition >= maxScroll) {
        scrollPosition = maxScroll;
        scrollDirection = -1;
      } else if (scrollPosition <= 0) {
        scrollPosition = 0;
        scrollDirection = 1;
      }

      // Apply scroll
      scrollContainer.scrollLeft = scrollPosition;

      // Continue animation
      animationFrameRef.current = requestAnimationFrame(scroll);
    };

    // Start scrolling
    animationFrameRef.current = requestAnimationFrame(scroll);

    // Cleanup
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [isAutoScrolling, jrLines]); // Re-run when auto-scroll state or data changes

  const toggleAutoScroll = () => {
    setIsAutoScrolling(!isAutoScrolling);
  };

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
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0, maxWidth: '90%' }}>
      <Typography
        variant="caption"
        sx={{ color: 'text.secondary', whiteSpace: 'nowrap', flexShrink: 0, fontWeight: 'bold' }}
      >
        運行情報
      </Typography>
      <Box
        ref={scrollContainerRef}
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 0.75,
          overflowX: 'auto',
          minWidth: 0,
          scrollBehavior: isAutoScrolling ? 'auto' : 'smooth',
          '&::-webkit-scrollbar': { 
            height: 4,
            borderRadius: 2,
            backgroundColor: 'rgba(0, 0, 0, 0.1)',
          },
          '&::-webkit-scrollbar-thumb': {
            borderRadius: 2,
            backgroundColor: 'rgba(0, 0, 0, 0.3)',
            '&:hover': {
              backgroundColor: 'rgba(0, 0, 0, 0.5)',
            },
          },
          scrollbarWidth: 'thin',
          scrollbarColor: 'rgba(0, 0, 0, 0.3) rgba(0, 0, 0, 0.1)',
          py: 0.5,
        }}
        onWheel={(e) => {
          // Pause auto-scroll when user manually scrolls
          if (isAutoScrolling && e.deltaX !== 0) {
            setIsAutoScrolling(false);
          }
        }}
        onMouseEnter={() => {
          // Optional: Pause on hover
          if (isAutoScrolling) {
            setIsAutoScrolling(false);
          }
        }}
      >
        {loading ? (
          renderSkeletons(3)
        ) : error ? (
          <Typography variant="caption" color="error">
            {error}
          </Typography>
        ) : (
          jrLines.map(renderStatusChip)
        )}
      </Box>
      <IconButton
        size="small"
        onClick={toggleAutoScroll}
        sx={{
          p: 0.5,
          color: 'text.secondary',
          '&:hover': {
            backgroundColor: 'action.hover',
          },
        }}
        title={isAutoScrolling ? '自動スクロールを停止' : '自動スクロールを開始'}
      >
        {isAutoScrolling ? <PauseIcon fontSize="small" /> : <PlayArrowIcon fontSize="small" />}
      </IconButton>
    </Box>
  );
}
