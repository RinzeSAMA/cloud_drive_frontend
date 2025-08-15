import React from 'react';
import { Alert, Snackbar } from '@mui/material';
import { createPortal } from 'react-dom';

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

  // 用Portal将Snackbar渲染到body下，保证全局层级
  return createPortal(
    <Snackbar
      open={open}
      autoHideDuration={3000}
      onClose={clearError}
      anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      sx={{ zIndex: 1400 }}
    >
      <Alert
        onClose={clearError}
        severity={severity as 'error' | 'success'}
        sx={{
          borderRadius: 2,
          boxShadow: '0 2px 12px rgba(0, 0, 0, 0.08)',
          fontSize: '0.95rem',
          minWidth: 280,
        }}
        elevation={6}
        variant="filled"
      >
        {message}
      </Alert>
    </Snackbar>,
    document.body
  );
};

export default NotificationAlert; 