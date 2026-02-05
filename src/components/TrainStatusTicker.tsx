import { Box, Typography, IconButton } from '@mui/material';
import { useEffect, useRef, useState } from 'react';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';

type TrainStatusLevel = 'normal' | 'delay' | 'suspended';

export type TrainStatusItem = {
  symbol?: string;
  line: string;
  status: string;
  level: TrainStatusLevel;
};

function levelColor(level: TrainStatusLevel): string {
  switch (level) {
    case 'delay':
      return '#ed6c02';
    case 'suspended':
      return '#d32f2f';
    case 'normal':
    default:
      return '#2e7d32';
  }
}

export default function TrainStatusTicker({ items }: { items: TrainStatusItem[] }) {
  const [isAutoScrolling, setIsAutoScrolling] = useState(true);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const animationFrameRef = useRef<number | undefined>();
  
  const content = items.length ? items : [];
  const duplicated = [...content, ...content];

  // Auto-scroll functionality
  useEffect(() => {
    if (!isAutoScrolling || !scrollContainerRef.current || content.length === 0) {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      return;
    }

    const scrollContainer = scrollContainerRef.current;
    let scrollPosition = 0;
    const scrollSpeed = 1; // pixels per frame

    const scroll = () => {
      if (!scrollContainer) return;

      // Calculate total scrollable width
      const maxScroll = scrollContainer.scrollWidth - scrollContainer.clientWidth;
      
      // Update scroll position
      scrollPosition += scrollSpeed;

      // Reset to beginning when reaching the end
      if (scrollPosition >= maxScroll) {
        scrollPosition = 0;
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
  }, [isAutoScrolling, content]);

  const toggleAutoScroll = () => {
    setIsAutoScrolling(!isAutoScrolling);
  };

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%' }}>
      <Box
        ref={scrollContainerRef}
        sx={{
          display: 'flex',
          overflowX: 'auto',
          overflowY: 'hidden',
          alignItems: 'center',
          gap: 2,
          minWidth: 0,
          flex: 1,
          height: 24,
          scrollBehavior: isAutoScrolling ? 'auto' : 'smooth',
          cursor: isAutoScrolling ? 'default' : 'grab',
          '&:active': {
            cursor: isAutoScrolling ? 'default' : 'grabbing',
          },
          // Hide scrollbar for all browsers
          '&::-webkit-scrollbar': {
            display: 'none',
          },
          msOverflowStyle: 'none',
          scrollbarWidth: 'none',
          // Enable touch scrolling for mobile devices
          touchAction: 'pan-x',
          // Prevent text selection during swipe
          userSelect: 'none',
          WebkitUserSelect: 'none',
          MozUserSelect: 'none',
          msUserSelect: 'none',
        }}
        onWheel={(e) => {
          // Pause auto-scroll when user manually scrolls
          if (isAutoScrolling && e.deltaX !== 0) {
            setIsAutoScrolling(false);
          }
        }}
        onMouseDown={(e) => {
          // Enable drag scrolling
          if (!isAutoScrolling && scrollContainerRef.current) {
            const container = scrollContainerRef.current;
            const startX = e.pageX - container.offsetLeft;
            const scrollLeft = container.scrollLeft;
            
            const handleMouseMove = (e: MouseEvent) => {
              const x = e.pageX - container.offsetLeft;
              const walk = (x - startX) * 2; // Scroll speed multiplier
              container.scrollLeft = scrollLeft - walk;
            };
            
            const handleMouseUp = () => {
              document.removeEventListener('mousemove', handleMouseMove);
              document.removeEventListener('mouseup', handleMouseUp);
            };
            
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
          }
        }}
        onMouseEnter={() => {
          // Optional: Pause on hover
          if (isAutoScrolling) {
            setIsAutoScrolling(false);
          }
        }}
      >
        {duplicated.map((it, idx) => (
          <Box 
            key={`${it.line}-${idx}`} 
            sx={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: 1,
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            <Typography variant="caption" sx={{ fontWeight: 700, color: levelColor(it.level) }}>
              {it.symbol ? `[${it.symbol}] ` : ''}{it.line}
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {it.status}
            </Typography>
          </Box>
        ))}
      </Box>
      <IconButton
        size="small"
        onClick={toggleAutoScroll}
        sx={{
          p: 0.25,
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
