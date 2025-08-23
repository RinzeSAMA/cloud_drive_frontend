import React, { useState, useEffect } from 'react';
import { 
  Box, 
  Paper, 
  Typography, 
  IconButton, 
  List, 
  ListItem, 
 
  LinearProgress, 
  Collapse, 
  Badge,
  Chip,
  Tooltip,
  Fade,
} from '@mui/material';
import { 
  CloudUpload as UploadIcon,
  Close as CloseIcon, 
  ExpandMore as ExpandMoreIcon, 
  ExpandLess as ExpandLessIcon,
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
  FileUpload as FileUploadIcon,

} from '@mui/icons-material';

export interface UploadItem {
  id: string;
  file: File;
  progress: number;
  status: 'uploading' | 'completed' | 'error' | 'paused';
  error?: string;
}

interface UploadProgressListProps {
  uploads: UploadItem[];
  onRemove: (id: string) => void;
  onPause?: (id: string) => void;
  onResume?: (id: string) => void;
  compact?: boolean;
}

const UploadProgressList: React.FC<UploadProgressListProps> = ({ 
  uploads, 
  onRemove, 
  onPause, 
  onResume, 
  compact = false 
}) => {
  const [open, setOpen] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  
  // 自动展开列表当有新上传任务时
  useEffect(() => {
    if (uploads.length > 0) {
      setOpen(true);
    }
  }, [uploads.length]);

  // 如果没有上传任务，不显示组件
  if (uploads.length === 0) {
    return null;
  }

  const activeUploads = uploads.filter(upload => upload.status === 'uploading').length;
  const completedUploads = uploads.filter(upload => upload.status === 'completed').length;
  const failedUploads = uploads.filter(upload => upload.status === 'error').length;

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'success';
      case 'error':
        return 'error';
      case 'uploading':
        return 'primary';
      case 'paused':
        return 'warning';
      default:
        return 'default';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircleIcon sx={{ fontSize: 16, color: 'success.main' }} />;
      case 'error':
        return <ErrorIcon sx={{ fontSize: 16, color: 'error.main' }} />;
      case 'uploading':
        return <FileUploadIcon sx={{ fontSize: 16, color: 'primary.main' }} />;
      case 'paused':
        return <FileUploadIcon sx={{ fontSize: 16, color: 'warning.main' }} />;
      default:
        return <FileUploadIcon sx={{ fontSize: 16 }} />;
    }
  };

  return (
    <Fade in={uploads.length > 0} timeout={300}>
      <Box
        sx={{
          position: compact ? 'static' : 'fixed',
          bottom: compact ? 'auto' : 80,
          right: compact ? 'auto' : 24,
          width: compact ? '100%' : (isHovered || open ? 360 : 'auto'),
          zIndex: compact ? 'auto' : 1000,
          transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        }}
        onMouseEnter={compact ? undefined : () => setIsHovered(true)}
        onMouseLeave={compact ? undefined : () => setIsHovered(false)}
      >
        <Paper
          elevation={8}
          sx={{
            borderRadius: 3,
            overflow: 'hidden',
            border: '1px solid',
            borderColor: 'grey.200',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.12), 0 4px 16px rgba(0, 0, 0, 0.08)',
          }}
        >
          {/* 头部 */}
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              p: compact ? 1.5 : 2,
              background: compact ? 'transparent' : 'linear-gradient(135deg, #2D7FF9 0%, #70a1ff 100%)',
              color: compact ? 'text.primary' : 'white',
              cursor: compact ? 'default' : 'pointer',
              borderBottom: compact ? '1px solid' : 'none',
              borderColor: compact ? 'grey.200' : 'transparent',
            }}
            onClick={compact ? undefined : () => setOpen(!open)}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Badge
                badgeContent={activeUploads}
                color="error"
                sx={{ 
                  '& .MuiBadge-badge': {
                    bgcolor: '#FF4757',
                    color: 'white',
                    fontWeight: 600,
                  }
                }}
              >
                <UploadIcon sx={{ fontSize: 20 }} />
              </Badge>
              <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                {compact ? '传输列表' : '文件上传'}
              </Typography>
              <Box sx={{ display: 'flex', gap: 0.5, ml: 1 }}>
                {completedUploads > 0 && (
                  <Chip
                    label={`${completedUploads} 完成`}
                    size="small"
                    sx={{
                      height: 20,
                      fontSize: '10px',
                      bgcolor: 'rgba(46, 213, 115, 0.2)',
                      color: 'white',
                      border: '1px solid rgba(46, 213, 115, 0.3)',
                    }}
                  />
                )}
                {failedUploads > 0 && (
                  <Chip
                    label={`${failedUploads} 失败`}
                    size="small"
                    sx={{
                      height: 20,
                      fontSize: '10px',
                      bgcolor: 'rgba(255, 71, 87, 0.2)',
                      color: 'white',
                      border: '1px solid rgba(255, 71, 87, 0.3)',
                    }}
                  />
                )}
              </Box>
            </Box>
            
            {!compact && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                {open ? (
                  <ExpandLessIcon sx={{ fontSize: 20 }} />
                ) : (
                  <ExpandMoreIcon sx={{ fontSize: 20 }} />
                )}
              </Box>
            )}
          </Box>

          {/* 上传列表 */}
          <Collapse in={open}>
            <List sx={{ p: 0, maxHeight: 300, overflow: 'auto' }}>
              {uploads.map((upload) => (
                <ListItem
                  key={upload.id}
                  sx={{
                    borderBottom: '1px solid',
                    borderColor: 'grey.100',
                    '&:last-child': {
                      borderBottom: 'none',
                    },
                    px: 2,
                    py: 1.5,
                  }}
                >
                  <Box sx={{ width: '100%' }}>
                    {/* 文件名和状态 */}
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1, minWidth: 0 }}>
                        {getStatusIcon(upload.status)}
                        <Typography
                          variant="body2"
                          sx={{
                            fontWeight: 500,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            color: 'text.primary',
                          }}
                        >
                          {upload.file.name}
                        </Typography>
                      </Box>
                      
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <Chip
                          label={
                            upload.status === 'uploading' ? '上传中' : 
                            upload.status === 'completed' ? '已完成' : 
                            upload.status === 'paused' ? '已暂停' : '失败'
                          }
                          size="small"
                          color={getStatusColor(upload.status) as any}
                          variant="outlined"
                          sx={{
                            height: 20,
                            fontSize: '10px',
                            fontWeight: 500,
                          }}
                        />
                        
                        {/* 暂停/恢复按钮 */}
                        {(upload.status === 'uploading' || upload.status === 'paused') && onPause && onResume && (
                          <Tooltip title={upload.status === 'uploading' ? '暂停' : '恢复'}>
                            <IconButton
                              size="small"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (upload.status === 'uploading') {
                                  onPause(upload.id);
                                } else {
                                  onResume(upload.id);
                                }
                              }}
                              sx={{
                                color: 'text.secondary',
                                '&:hover': {
                                  color: 'primary.main',
                                  bgcolor: 'primary.light',
                                },
                              }}
                            >
                              {upload.status === 'uploading' ? (
                                <Box sx={{ width: 16, height: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  <Box sx={{ width: 2, height: 8, bgcolor: 'currentColor', mx: 0.5 }} />
                                  <Box sx={{ width: 2, height: 8, bgcolor: 'currentColor', mx: 0.5 }} />
                                </Box>
                              ) : (
                                <Box sx={{ width: 16, height: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  <Box sx={{ 
                                    width: 0, 
                                    height: 0, 
                                    borderTop: '4px solid transparent',
                                    borderBottom: '4px solid transparent',
                                    borderLeft: '6px solid currentColor',
                                  }} />
                                </Box>
                              )}
                            </IconButton>
                          </Tooltip>
                        )}
                        <Tooltip title="移除">
                          <IconButton
                            size="small"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemove(upload.id);
                            }}
                            sx={{
                              color: 'text.secondary',
                              '&:hover': {
                                color: 'error.main',
                                bgcolor: 'error.light',
                              },
                            }}
                          >
                            <CloseIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    </Box>

                    {/* 进度条 */}
                    {(upload.status === 'uploading' || upload.status === 'paused') && (
                      <Box sx={{ width: '100%' }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                          <Typography variant="caption" color="text.secondary">
                            {upload.status === 'uploading' ? '上传进度' : '暂停进度'}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 500 }}>
                            {upload.progress}%
                          </Typography>
                        </Box>
                        <LinearProgress
                          variant="determinate"
                          value={upload.progress}
                          sx={{
                            height: 6,
                            borderRadius: 3,
                            bgcolor: 'grey.200',
                            '& .MuiLinearProgress-bar': {
                              borderRadius: 3,
                              background: upload.status === 'uploading' 
                                ? 'linear-gradient(90deg, #2D7FF9 0%, #70a1ff 100%)'
                                : 'linear-gradient(90deg, #FF9500 0%, #FFB74D 100%)',
                            },
                          }}
                        />
                      </Box>
                    )}

                    {/* 错误信息 */}
                    {upload.status === 'error' && upload.error && (
                      <Typography
                        variant="caption"
                        color="error.main"
                        sx={{
                          display: 'block',
                          mt: 1,
                          fontSize: '11px',
                          fontStyle: 'italic',
                        }}
                      >
                        {upload.error}
                      </Typography>
                    )}
                  </Box>
                </ListItem>
              ))}
            </List>
          </Collapse>
        </Paper>
      </Box>
    </Fade>
  );
};

export default UploadProgressList;
