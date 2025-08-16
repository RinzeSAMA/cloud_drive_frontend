import { createTheme } from '@mui/material';

// 创建自定义主题，仿照百度网盘的现代设计风格
const theme = createTheme({
  palette: {
    primary: {
      main: '#2D7FF9', // 百度蓝
      light: '#E8F2FF', // 浅蓝色背景
      dark: '#1E5FD9', // 深蓝色
      contrastText: '#fff',
    },
    secondary: {
      main: '#FF6B35', // 橙色
      light: '#FFE8E0', // 浅橙色背景
      dark: '#E55A2B', // 深橙色
      contrastText: '#fff',
    },
    error: {
      main: '#FF4757', // 红色
      light: '#FFE8E8', // 浅红色背景
    },
    success: {
      main: '#2ED573', // 绿色
      light: '#E8F8F0', // 浅绿色背景
    },
    warning: {
      main: '#FFA502', // 黄色
      light: '#FFF8E8', // 浅黄色背景
    },
    background: {
      default: '#F8FAFC', // 浅灰色背景
      paper: '#fff',
    },
    text: {
      primary: '#2D3748', // 深灰色文字
      secondary: '#718096', // 中灰色次要文字
    },
    grey: {
      50: '#F7FAFC',
      100: '#EDF2F7',
      200: '#E2E8F0',
      300: '#CBD5E0',
      400: '#A0AEC0',
      500: '#718096',
      600: '#4A5568',
      700: '#2D3748',
      800: '#1A202C',
      900: '#171923',
    },
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          fontWeight: 500,
          textTransform: 'none',
          boxShadow: 'none',
          padding: '8px 16px',
          fontSize: '14px',
          '&:hover': {
            boxShadow: '0px 4px 12px rgba(45, 127, 249, 0.3)',
            transform: 'translateY(-1px)',
            transition: 'all 0.2s ease-in-out',
          },
        },
        containedPrimary: {
          backgroundColor: '#2D7FF9',
          '&:hover': {
            backgroundColor: '#1E5FD9',
          },
        },
        containedSecondary: {
          backgroundColor: '#FF6B35',
          '&:hover': {
            backgroundColor: '#E55A2B',
          },
        },
        outlined: {
          borderWidth: '1.5px',
          '&:hover': {
            borderWidth: '1.5px',
          },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          boxShadow: '0px 2px 8px rgba(0, 0, 0, 0.06), 0px 1px 3px rgba(0, 0, 0, 0.1)',
          border: '1px solid rgba(226, 232, 240, 0.8)',
        },
        elevation1: {
          boxShadow: '0px 2px 8px rgba(0, 0, 0, 0.06), 0px 1px 3px rgba(0, 0, 0, 0.1)',
        },
        elevation2: {
          boxShadow: '0px 4px 16px rgba(0, 0, 0, 0.08), 0px 2px 6px rgba(0, 0, 0, 0.12)',
        },
        elevation3: {
          boxShadow: '0px 8px 24px rgba(0, 0, 0, 0.1), 0px 4px 12px rgba(0, 0, 0, 0.15)',
        },
      },
    },
    MuiDivider: {
      styleOverrides: {
        root: {
          backgroundColor: '#E2E8F0', // 浅灰色分隔线
        },
      },
    },
    MuiTextField: {
      styleOverrides: {
        root: {
          '& .MuiOutlinedInput-root': {
            borderRadius: 8,
            '&:hover fieldset': {
              borderColor: '#2D7FF9',
            },
            '&.Mui-focused fieldset': {
              borderColor: '#2D7FF9',
              borderWidth: '2px',
            },
          },
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          borderColor: '#E2E8F0',
          padding: '16px',
        },
        head: {
          fontWeight: 600,
          backgroundColor: '#F8FAFC',
          color: '#2D3748',
          fontSize: '14px',
        },
        body: {
          fontSize: '14px',
          color: '#4A5568',
        },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: {
          '&:hover': {
            backgroundColor: '#F8FAFC',
          },
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: '#fff',
          color: '#2D3748',
          boxShadow: '0px 2px 8px rgba(0, 0, 0, 0.06)',
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          fontWeight: 500,
          fontSize: '14px',
          '&.Mui-selected': {
            color: '#2D7FF9',
          },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 16,
          boxShadow: '0px 20px 60px rgba(0, 0, 0, 0.15)',
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          boxShadow: '0px 2px 8px rgba(0, 0, 0, 0.06), 0px 1px 3px rgba(0, 0, 0, 0.1)',
          border: '1px solid rgba(226, 232, 240, 0.8)',
          transition: 'all 0.2s ease-in-out',
          '&:hover': {
            boxShadow: '0px 4px 16px rgba(0, 0, 0, 0.08), 0px 2px 6px rgba(0, 0, 0, 0.12)',
            transform: 'translateY(-2px)',
          },
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          '&:hover': {
            backgroundColor: 'rgba(45, 127, 249, 0.08)',
          },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 16,
          fontWeight: 500,
        },
      },
    },
  },
  typography: {
    fontFamily: '"PingFang SC", "Microsoft YaHei", "Helvetica Neue", "Helvetica", "Arial", sans-serif',
    h4: {
      fontWeight: 600,
      fontSize: '28px',
      lineHeight: 1.3,
    },
    h5: {
      fontWeight: 600,
      fontSize: '24px',
      lineHeight: 1.3,
    },
    h6: {
      fontWeight: 600,
      fontSize: '20px',
      lineHeight: 1.3,
    },
    subtitle1: {
      fontWeight: 500,
      fontSize: '16px',
      lineHeight: 1.5,
    },
    subtitle2: {
      fontWeight: 500,
      fontSize: '14px',
      lineHeight: 1.5,
    },
    body1: {
      fontSize: '14px',
      lineHeight: 1.6,
    },
    body2: {
      fontSize: '13px',
      lineHeight: 1.6,
    },
    button: {
      fontWeight: 500,
      fontSize: '14px',
    },
    caption: {
      fontSize: '12px',
      lineHeight: 1.4,
    },
  },
  shape: {
    borderRadius: 8,
  },
  shadows: [
    'none',
    '0px 2px 8px rgba(0, 0, 0, 0.06), 0px 1px 3px rgba(0, 0, 0, 0.1)',
    '0px 4px 16px rgba(0, 0, 0, 0.08), 0px 2px 6px rgba(0, 0, 0, 0.12)',
    '0px 8px 24px rgba(0, 0, 0, 0.1), 0px 4px 12px rgba(0, 0, 0, 0.15)',
    '0px 16px 32px rgba(0, 0, 0, 0.12), 0px 8px 16px rgba(0, 0, 0, 0.18)',
    '0px 24px 48px rgba(0, 0, 0, 0.15), 0px 12px 24px rgba(0, 0, 0, 0.2)',
    '0px 32px 64px rgba(0, 0, 0, 0.18), 0px 16px 32px rgba(0, 0, 0, 0.25)',
    '0px 40px 80px rgba(0, 0, 0, 0.2), 0px 20px 40px rgba(0, 0, 0, 0.3)',
    '0px 48px 96px rgba(0, 0, 0, 0.22), 0px 24px 48px rgba(0, 0, 0, 0.35)',
    '0px 56px 112px rgba(0, 0, 0, 0.25), 0px 28px 56px rgba(0, 0, 0, 0.4)',
    '0px 64px 128px rgba(0, 0, 0, 0.28), 0px 32px 64px rgba(0, 0, 0, 0.45)',
    '0px 72px 144px rgba(0, 0, 0, 0.3), 0px 36px 72px rgba(0, 0, 0, 0.5)',
    '0px 80px 160px rgba(0, 0, 0, 0.32), 0px 40px 80px rgba(0, 0, 0, 0.55)',
    '0px 88px 176px rgba(0, 0, 0, 0.35), 0px 44px 88px rgba(0, 0, 0, 0.6)',
    '0px 96px 192px rgba(0, 0, 0, 0.38), 0px 48px 96px rgba(0, 0, 0, 0.65)',
    '0px 104px 208px rgba(0, 0, 0, 0.4), 0px 52px 104px rgba(0, 0, 0, 0.7)',
    '0px 112px 224px rgba(0, 0, 0, 0.42), 0px 56px 112px rgba(0, 0, 0, 0.75)',
    '0px 120px 240px rgba(0, 0, 0, 0.45), 0px 60px 120px rgba(0, 0, 0, 0.8)',
    '0px 128px 256px rgba(0, 0, 0, 0.48), 0px 64px 128px rgba(0, 0, 0, 0.85)',
    '0px 136px 272px rgba(0, 0, 0, 0.5), 0px 68px 136px rgba(0, 0, 0, 0.9)',
    '0px 144px 288px rgba(0, 0, 0, 0.52), 0px 72px 144px rgba(0, 0, 0, 0.95)',
    '0px 152px 304px rgba(0, 0, 0, 0.55), 0px 76px 152px rgba(0, 0, 0, 1)',
    '0px 160px 320px rgba(0, 0, 0, 0.58), 0px 80px 160px rgba(0, 0, 0, 1)',
    '0px 168px 336px rgba(0, 0, 0, 0.6), 0px 84px 168px rgba(0, 0, 0, 1)',
    '0px 176px 352px rgba(0, 0, 0, 0.62), 0px 88px 176px rgba(0, 0, 0, 1)',
    '0px 184px 368px rgba(0, 0, 0, 0.65), 0px 92px 184px rgba(0, 0, 0, 1)',
    '0px 192px 384px rgba(0, 0, 0, 0.68), 0px 96px 192px rgba(0, 0, 0, 1)',
  ],
});

export default theme; 