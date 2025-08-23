import React, { useState } from 'react';
import {
  AppBar,
  Toolbar,
  Typography,
  Avatar,
  IconButton,
  Badge,
  Box,
  Popper,
  Paper,
  Fade,
  ClickAwayListener,
  Divider,
  List,
  ListItem,
  LinearProgress,
  Chip,
  Tooltip,
} from '@mui/material';
import {
  Person as PersonIcon,
  SwapVertRounded as TransferIcon,
  Notifications as NotificationsIcon,
  CloudUpload as UploadIcon,
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
  FileUpload as FileUploadIcon,
  Close as CloseIcon,
  Pause as PauseIcon,
  PlayArrow as PlayArrowIcon,
} from '@mui/icons-material';
import { useTransferContext } from '../contexts/TransferContext';

interface TopNavBarProps {
  title?: string;
}

const TopNavBar: React.FC<TopNavBarProps> = ({ title = '云盘' }) => {
  const [transferAnchorEl, setTransferAnchorEl] = useState<HTMLElement | null>(null);
  const [userAnchorEl, setUserAnchorEl] = useState<HTMLElement | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  
  const { uploadFiles, pauseUpload, resumeUpload, removeUploadFile } = useTransferContext();
  
  const handleTransferClick = (event: React.MouseEvent<HTMLElement>) => {
    setTransferAnchorEl(transferAnchorEl ? null : event.currentTarget);
  };
  
  const handleTransferMouseEnter = (event: React.MouseEvent<HTMLElement>) => {
    setIsHovered(true);
    if (!transferAnchorEl) {
      setTransferAnchorEl(event.currentTarget);
    }
  };
  
  const handleTransferMouseLeave = () => {
    setIsHovered(false);
    // 延迟关闭，给用户时间移动到弹出层
    setTimeout(() => {
      if (!isHovered) {
        setTransferAnchorEl(null);
      }
    }, 200);
  };
  
  const handleUserClick = (event: React.MouseEvent<HTMLElement>) => {
    setUserAnchorEl(userAnchorEl ? null : event.currentTarget);
  };
  
  const handleClose = () => {
    setTransferAnchorEl(null);
    setUserAnchorEl(null);
    setIsHovered(false);
  };
  
  const openTransfer = Boolean(transferAnchorEl);
  const openUser = Boolean(userAnchorEl);
  
  // 计算传输任务数量
  const activeUploads = uploadFiles.filter(upload => 
    upload.status === 'uploading' || upload.status === 'paused'
  ).length;
  
  // 暂停任务
  const handlePause = (uid: string) => {
    pauseUpload(uid);
  };
  
  // 恢复任务
  const handleResume = (uid: string) => {
    resumeUpload(uid);
  };
  
  // 获取状态图标
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'success':
        return <CheckCircleIcon sx={{ fontSize: 16, color: 'success.main' }} />;
      case 'error':
        return <ErrorIcon sx={{ fontSize: 16, color: 'error.main' }} />;
      case 'uploading':
        return <FileUploadIcon sx={{ fontSize: 16, color: 'primary.main' }} />;
      case 'paused':
        return <PauseIcon sx={{ fontSize: 16, color: 'warning.main' }} />;
      default:
        return <FileUploadIcon sx={{ fontSize: 16 }} />;
    }
  };
  
  // 获取状态颜色
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'success':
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

  return (
    <AppBar 
      position="fixed" 
      sx={{ 
        zIndex: (theme) => theme.zIndex.drawer + 1,
        bgcolor: 'background.paper',
        color: 'text.primary',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)',
        borderBottom: '1px solid',
        borderColor: 'grey.200',
      }}
    >
      <Toolbar sx={{ justifyContent: 'space-between' }}>
        {/* 左侧：标题 */}
        <Typography variant="h6" component="div" sx={{ fontWeight: 600 }}>
          {title}
        </Typography>
        
        {/* 右侧：操作区域 */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {/* 传输列表按钮 */}
          <IconButton
            onClick={handleTransferClick}
            onMouseEnter={handleTransferMouseEnter}
            onMouseLeave={handleTransferMouseLeave}
            sx={{
              color: 'text.secondary',
              '&:hover': {
                bgcolor: 'action.hover',
                color: 'primary.main',
              },
            }}
          >
            <Badge badgeContent={activeUploads} color="primary">
              <TransferIcon />
            </Badge>
          </IconButton>
          
          {/* 通知按钮 */}
          <IconButton
            sx={{
              color: 'text.secondary',
              '&:hover': {
                bgcolor: 'action.hover',
                color: 'primary.main',
              },
            }}
          >
            <Badge badgeContent={0} color="error">
              <NotificationsIcon />
            </Badge>
          </IconButton>
          
          <Divider orientation="vertical" flexItem sx={{ mx: 1 }} />
          
          {/* 用户头像 */}
          <IconButton
            onClick={handleUserClick}
            sx={{
              p: 0.5,
              '&:hover': {
                bgcolor: 'action.hover',
              },
            }}
          >
            <Avatar
              sx={{
                width: 36,
                height: 36,
                bgcolor: 'primary.main',
                color: 'white',
                fontSize: '16px',
                fontWeight: 600,
              }}
            >
              <PersonIcon />
            </Avatar>
          </IconButton>
        </Box>
      </Toolbar>
      
      {/* 传输列表弹出层 */}
      <Popper
        open={openTransfer}
        anchorEl={transferAnchorEl}
        placement="bottom-end"
        sx={{ zIndex: 1400 }}
      >
        <Fade in={openTransfer} timeout={200}>
          <Box>
            <ClickAwayListener onClickAway={handleClose}>
              <Paper
                sx={{
                  mt: 1,
                  minWidth: 400,
                  maxWidth: 500,
                  maxHeight: 500,
                  overflow: 'hidden',
                  boxShadow: '0 8px 32px rgba(0, 0, 0, 0.12)',
                  border: '1px solid',
                  borderColor: 'grey.200',
                  borderRadius: 3,
                }}
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={() => setIsHovered(false)}
              >
                {/* 蓝色头部 */}
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    p: 2,
                    background: 'linear-gradient(135deg, #2D7FF9 0%, #70a1ff 100%)',
                    color: 'white',
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Badge
                      badgeContent={uploadFiles.filter(f => f.status === 'uploading').length}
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
                      文件传输
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 0.5, ml: 1 }}>
                      {uploadFiles.filter(f => f.status === 'success').length > 0 && (
                        <Chip
                          label={`${uploadFiles.filter(f => f.status === 'success').length} 完成`}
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
                      {uploadFiles.filter(f => f.status === 'error').length > 0 && (
                        <Chip
                          label={`${uploadFiles.filter(f => f.status === 'error').length} 失败`}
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
                </Box>

                {/* 传输列表 */}
                <List sx={{ p: 0, maxHeight: 400, overflow: 'auto' }}>
                  {uploadFiles.length === 0 ? (
                    <ListItem sx={{ textAlign: 'center', py: 4 }}>
                      <Typography variant="body2" color="text.secondary">
                        暂无传输任务
                      </Typography>
                    </ListItem>
                  ) : (
                    uploadFiles.map((upload) => (
                      <ListItem
                        key={upload.uid}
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
                                {upload.name}
                              </Typography>
                            </Box>
                            
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                              <Chip
                                label={
                                  upload.status === 'uploading' ? '上传中' :
                                  upload.status === 'success' ? '已完成' :
                                  upload.status === 'paused' ? '已暂停' :
                                  upload.status === 'error' ? '失败' : '准备中'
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
                              {(upload.status === 'uploading' || upload.status === 'paused') && (
                                <Tooltip title={upload.status === 'uploading' ? '暂停' : '恢复'}>
                                  <IconButton
                                    size="small"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (upload.status === 'uploading') {
                                        handlePause(upload.uid);
                                      } else {
                                        handleResume(upload.uid);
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
                                      <PauseIcon fontSize="small" />
                                    ) : (
                                      <PlayArrowIcon fontSize="small" />
                                    )}
                                  </IconButton>
                                </Tooltip>
                              )}
                              
                              <Tooltip title="移除">
                                <IconButton
                                  size="small"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeUploadFile(upload.uid);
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
                    ))
                  )}
                </List>
              </Paper>
            </ClickAwayListener>
          </Box>
        </Fade>
        </Popper>
      
      {/* 用户菜单弹出层 */}
      <Popper
        open={openUser}
        anchorEl={userAnchorEl}
        placement="bottom-end"
        sx={{ zIndex: 1400 }}
      >
        <Fade in={openUser} timeout={200}>
          <Box>
            <ClickAwayListener onClickAway={handleClose}>
              <Paper
                sx={{
                  mt: 1,
                  minWidth: 200,
                  boxShadow: '0 8px 32px rgba(0, 0, 0, 0.12)',
                  border: '1px solid',
                  borderColor: 'grey.200',
                }}
              >
                <Box sx={{ p: 2 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>
                    用户名
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    用户邮箱
                  </Typography>
                </Box>
                <Divider />
                <Box sx={{ p: 1 }}>
                  <Box
                    sx={{
                      px: 2,
                      py: 1.5,
                      cursor: 'pointer',
                      borderRadius: 1,
                      '&:hover': {
                        bgcolor: 'action.hover',
                      },
                    }}
                  >
                    <Typography variant="body2">个人设置</Typography>
                  </Box>
                  <Box
                    sx={{
                      px: 2,
                      py: 1.5,
                      cursor: 'pointer',
                      borderRadius: 1,
                      '&:hover': {
                        bgcolor: 'action.hover',
                      },
                    }}
                  >
                    <Typography variant="body2">退出登录</Typography>
                  </Box>
                </Box>
              </Paper>
            </ClickAwayListener>
          </Box>
        </Fade>
        </Popper>
      </AppBar>
  );
};

export default TopNavBar;
