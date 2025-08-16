import { createTheme } from '@mui/material';

// 创建简约风格主题，参考百度网盘配色
const theme = createTheme({
  palette: {
    primary: {
      main: '#2D7FF9', // 百度网盘主蓝色
      light: '#E8F2FF', // 浅蓝色背景
      dark: '#1E5FD9', // 深蓝色
      contrastText: '#fff',
    },
    secondary: {
      main: '#F5F5F5', // 浅灰色
      dark: '#E0E0E0', // 中灰色
      contrastText: '#333',
    },
    error: {
      main: '#FF4D4F', // 红色
      light: '#FFE7E7',
      dark: '#D9363E',
    },
    success: {
      main: '#52C41A', // 绿色
      light: '#F6FFED',
      dark: '#389E0D',
    },
    warning: {
      main: '#FAAD14', // 橙色
      light: '#FFFBE6',
      dark: '#D48806',
    },
    background: {
      default: '#F8FAFC', // 浅灰色背景
      paper: '#fff',
    },
    text: {
      primary: '#2D3748', // 深灰色主文字
      secondary: '#718096', // 中灰色次要文字
    },
    grey: {
      50: '#F8FAFC',
      100: '#F1F5F9',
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
          borderRadius: 6,
          fontWeight: 500,
          textTransform: 'none',
          boxShadow: 'none',
          padding: '8px 16px',
          '&:hover': {
            boxShadow: '0px 2px 8px rgba(45, 127, 249, 0.2)',
          },
        },
        containedPrimary: {
          backgroundColor: '#2D7FF9',
          '&:hover': {
            backgroundColor: '#1E5FD9',
          },
        },
        containedSecondary: {
          backgroundColor: '#F5F5F5',
          color: '#333',
          '&:hover': {
            backgroundColor: '#E0E0E0',
          },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          boxShadow: '0px 1px 3px rgba(0, 0, 0, 0.1)',
          border: '1px solid #E2E8F0',
        },
      },
    },
    MuiDivider: {
      styleOverrides: {
        root: {
          backgroundColor: '#E2E8F0',
        },
      },
    },
    MuiTextField: {
      styleOverrides: {
        root: {
          '& .MuiOutlinedInput-root': {
            borderRadius: 6,
            '&:hover fieldset': {
              borderColor: '#2D7FF9',
            },
            '&.Mui-focused fieldset': {
              borderColor: '#2D7FF9',
            },
          },
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          borderColor: '#E2E8F0',
        },
        head: {
          fontWeight: 600,
          backgroundColor: '#F8FAFC',
          color: '#2D3748',
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: '#fff',
          color: '#2D3748',
          boxShadow: '0px 1px 3px rgba(0, 0, 0, 0.1)',
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          fontWeight: 500,
          '&.Mui-selected': {
            color: '#2D7FF9',
          },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 12,
          boxShadow: '0px 4px 20px rgba(0, 0, 0, 0.15)',
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          boxShadow: '0px 1px 3px rgba(0, 0, 0, 0.1)',
          border: '1px solid #E2E8F0',
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          borderRadius: 6,
          '&:hover': {
            backgroundColor: '#F1F5F9',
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
      color: '#2D3748',
    },
    h5: {
      fontWeight: 600,
      color: '#2D3748',
    },
    h6: {
      fontWeight: 600,
      color: '#2D3748',
    },
    subtitle1: {
      fontWeight: 500,
      color: '#4A5568',
    },
    body1: {
      color: '#2D3748',
    },
    body2: {
      color: '#718096',
    },
    button: {
      fontWeight: 500,
    },
  },
  shape: {
    borderRadius: 8,
  },
  shadows: [
    'none',
    '0px 1px 3px rgba(0, 0, 0, 0.1)',
    '0px 2px 8px rgba(0, 0, 0, 0.1)',
    '0px 4px 12px rgba(0, 0, 0, 0.1)',
    '0px 6px 16px rgba(0, 0, 0, 0.1)',
    '0px 8px 20px rgba(0, 0, 0, 0.1)',
    '0px 10px 24px rgba(0, 0, 0, 0.1)',
    '0px 12px 28px rgba(0, 0, 0, 0.1)',
    '0px 14px 32px rgba(0, 0, 0, 0.1)',
    '0px 16px 36px rgba(0, 0, 0, 0.1)',
    '0px 18px 40px rgba(0, 0, 0, 0.1)',
    '0px 20px 44px rgba(0, 0, 0, 0.1)',
    '0px 22px 48px rgba(0, 0, 0, 0.1)',
    '0px 24px 52px rgba(0, 0, 0, 0.1)',
    '0px 26px 56px rgba(0, 0, 0, 0.1)',
    '0px 28px 60px rgba(0, 0, 0, 0.1)',
    '0px 30px 64px rgba(0, 0, 0, 0.1)',
    '0px 32px 68px rgba(0, 0, 0, 0.1)',
    '0px 34px 72px rgba(0, 0, 0, 0.1)',
    '0px 36px 76px rgba(0, 0, 0, 0.1)',
    '0px 38px 80px rgba(0, 0, 0, 0.1)',
    '0px 40px 84px rgba(0, 0, 0, 0.1)',
    '0px 42px 88px rgba(0, 0, 0, 0.1)',
    '0px 44px 92px rgba(0, 0, 0, 0.1)',
    '0px 46px 96px rgba(0, 0, 0, 0.1)',
  ],
});

export default theme; 