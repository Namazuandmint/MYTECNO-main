import { Box, Typography } from '@mui/material';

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
  const content = items.length ? items : [];
  const duplicated = [...content, ...content];

  return (
    <Box
      sx={{
        position: 'relative',
        overflow: 'hidden',
        width: '100%',
        height: 24,
        display: 'flex',
        alignItems: 'center',
        '&:hover .train-ticker-track': {
          animationPlayState: 'paused',
        },
        '@keyframes trainTickerScroll': {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
      }}
    >
      <Box
        className="train-ticker-track"
        sx={{
          display: 'flex',
          gap: 2,
          alignItems: 'center',
          whiteSpace: 'nowrap',
          willChange: 'transform',
          animation: 'trainTickerScroll 25s linear infinite',
          minWidth: '200%',
        }}
      >
        {duplicated.map((it, idx) => (
          <Box key={`${it.line}-${idx}`} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography variant="caption" sx={{ fontWeight: 700, color: levelColor(it.level) }}>
              {it.symbol ? `[${it.symbol}] ` : ''}{it.line}
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {it.status}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
