import React from 'react';
import { Alert, Snackbar, Box, Typography } from '@mui/material';
import { createPortal } from 'react-dom';
import {
  CheckCircle as SuccessIcon,
  Error as ErrorIcon,
  Info as InfoIcon,
  Warning as WarningIcon,
} from '@mui/icons-material';

interface NotificationAlertProps {
  error: string | null;
  success: string | null;
  clearError: () => void;
}

const NotificationAlert: React.FC<NotificationAlertProps> = ({
  error,
  success,
  clearError,
}) => {
  // 只显示一个提示，优先显示error
  const open = Boolean(error || success);
  const message = error || success || '';
  const severity = error ? 'error' : 'success';

  const getIcon = (severity: string) => {
    switch (severity) {
      case 'success':
        return <SuccessIcon sx={{ fontSize: 20 }} />;
      case 'error':
        return <ErrorIcon sx={{ fontSize: 20 }} />;
      case 'warning':
        return <WarningIcon sx={{ fontSize: 20 }} />;
      case 'info':
        return <InfoIcon sx={{ fontSize: 20 }} />;
      default:
        return <InfoIcon sx={{ fontSize: 20 }} />;
    }
  };

  const getBackgroundColor = (severity: string) => {
    switch (severity) {
      case 'success':
        return 'linear-gradient(135deg, #2ED573 0%, #7bed9f 100%)';
      case 'error':
        return 'linear-gradient(135deg, #FF4757 0%, #ff6b7a 100%)';
      case 'warning':
        return 'linear-gradient(135deg, #FFA502 0%, #ffb142 100%)';
      case 'info':
        return 'linear-gradient(135deg, #2D7FF9 0%, #70a1ff 100%)';
      default:
        return 'linear-gradient(135deg, #2D7FF9 0%, #70a1ff 100%)';
    }
  };

  // 用Portal将Snackbar渲染到body下，保证全局层级
  return createPortal(
    <Snackbar
      open={open}
      autoHideDuration={4000}
      onClose={clearError}
      anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      sx={{ 
        zIndex: 1400,
        '& .MuiSnackbar-root': {
          top: 24,
          right: 24,
        },
      }}
      TransitionProps={{
        enter: {
          transform: 'translateX(100%)',
          transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        },
        exit: {
          transform: 'translateX(100%)',
          transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        },
      }}
    >
      <Alert
        onClose={clearError}
        severity={severity as 'error' | 'success'}
        icon={getIcon(severity)}
        sx={{
          borderRadius: 3,
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.12), 0 4px 16px rgba(0, 0, 0, 0.08)',
          fontSize: '0.95rem',
          minWidth: 320,
          maxWidth: 400,
          background: getBackgroundColor(severity),
          color: 'white',
          border: 'none',
          '& .MuiAlert-icon': {
            color: 'white',
            fontSize: 20,
          },
          '& .MuiAlert-message': {
            color: 'white',
            fontWeight: 500,
          },
          '& .MuiAlert-action': {
            color: 'white',
            '& .MuiIconButton-root': {
              color: 'white',
              '&:hover': {
                backgroundColor: 'rgba(255, 255, 255, 0.1)',
              },
            },
          },
          '& .MuiAlert-standardSuccess, & .MuiAlert-standardError, & .MuiAlert-standardWarning, & .MuiAlert-standardInfo': {
            backgroundColor: 'transparent',
          },
        }}
        elevation={0}
        variant="standard"
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, color: 'white' }}>
            {severity === 'success' ? '操作成功' : severity === 'error' ? '操作失败' : '提示信息'}
          </Typography>
          <Typography variant="body2" sx={{ color: 'white', opacity: 0.9 }}>
            {message}
          </Typography>
        </Box>
      </Alert>
    </Snackbar>,
    document.body
  );
};

export default NotificationAlert; 