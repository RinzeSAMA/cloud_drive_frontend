import React, { useState, useRef } from 'react';
import {
  Box,
  Paper,
  Typography,
  Button,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  LinearProgress,
  Chip,
  IconButton,

  Alert,
  Divider,

  Card,
  CardContent,
  Tooltip,
} from '@mui/material';
import {
  CloudUpload as CloudUploadIcon,
  Upload as UploadIcon,
  FileUpload as FileUploadIcon,
  FolderOpen as FolderOpenIcon,

  Pause as PauseIcon,
  PlayArrow as PlayArrowIcon,
  Delete as DeleteIcon,
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
  Schedule as ScheduleIcon,
  HourglassEmpty as HourglassEmptyIcon,
} from '@mui/icons-material';
import { useChunkUpload } from '../hooks/useChunkUpload';

import * as fileTransferApi from '../services/fileTransferApi';
import { calculateFileMD5, createFileChunks } from '../services/fileTransferApi';
import NotificationAlert from '../components/NotificationAlert';

interface FileTransferPageProps {
  parentId?: number;
}

interface UploadFileInfo {
  uid: string;
  name: string;
  size: number;
  unitSize: string;
  md5: string;
  md5Progress: number;
  progress: number;
  file: File;
  chunkCount: number;
  chunkFileList: Blob[];
  uploadedSize: number;
  status: 'preparation' | 'preupload' | 'uploading' | 'success' | 'error' | 'paused';
  error?: string;
}

const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB

const FileTransferPage: React.FC<FileTransferPageProps> = ({ parentId }) => {
  const [uploadFiles, setUploadFiles] = useState<UploadFileInfo[]>([]);

  const [notification, setNotification] = useState<{
    open: boolean;
    message: string;
    severity: 'success' | 'error' | 'info' | 'warning';
  }>({ open: false, message: '', severity: 'info' });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  // 使用现有的分片上传hook
  const { tasks, pauseUpload, resumeUpload, cancelUpload } = useChunkUpload({
    onComplete: (taskId, result) => {
      console.log('分片上传完成:', taskId, result);
      setNotification({
        open: true,
        message: '文件上传成功！',
        severity: 'success'
      });
    },
    onError: (taskId, error) => {
      console.error('分片上传失败:', taskId, error);
      setNotification({
        open: true,
        message: `文件上传失败: ${error}`,
        severity: 'error'
      });
    }
  });

  // 使用现有的上传进度hook


  // 格式化文件大小
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // 计算文件MD5
  const calculateMD5 = async (file: File): Promise<string> => {
    try {
      return await calculateFileMD5(file);
    } catch (error) {
      console.error('MD5计算失败:', error);
      // 降级方案：使用文件名+大小+修改时间
      return `${file.name}_${file.size}_${file.lastModified}`;
    }
  };

  // 分片文件
  const cutFile = async (file: File): Promise<{ blob: Blob; hash: string }[]> => {
    const chunks = createFileChunks(file, CHUNK_SIZE);
    return chunks.map((chunk, index) => ({
      blob: chunk,
      hash: `${file.name}_${index}_${chunk.size}_${file.lastModified}`
    }));
  };

  // 选择文件并计算MD5
  const selectFile = async (files: FileList) => {
    const fileArray = Array.from(files);
    const newUploadFiles: UploadFileInfo[] = [];

    for (const file of fileArray) {
      const chunkCount = Math.ceil(file.size / CHUNK_SIZE);
      
      const uploadFile: UploadFileInfo = {
        uid: `${file.name}_${file.size}_${file.lastModified}_${Date.now()}`,
        name: file.name,
        size: file.size,
        unitSize: formatFileSize(file.size),
        md5: '',
        md5Progress: 0,
        progress: 0,
        chunkCount,
        file,
        status: 'preparation',
        chunkFileList: [],
        uploadedSize: 0,
      };

      newUploadFiles.push(uploadFile);
    }

    setUploadFiles(prev => [...prev, ...newUploadFiles]);

    // 异步计算MD5和分片
    for (let i = 0; i < newUploadFiles.length; i++) {
      const uploadFile = newUploadFiles[i];
      const fileIndex = uploadFiles.length + i;

      try {
        // 计算MD5
        const md5 = await calculateMD5(uploadFile.file);
        
        // 分片文件
        const chunks = await cutFile(uploadFile.file);
        const chunkFileList = chunks.map(chunk => chunk.blob);

        setUploadFiles(prev => {
          const newFiles = [...prev];
          newFiles[fileIndex] = {
            ...newFiles[fileIndex],
            md5,
            chunkFileList,
            status: 'preupload',
          };
          return newFiles;
        });
      } catch (error) {
        console.error('处理文件失败:', error);
        setUploadFiles(prev => {
          const newFiles = [...prev];
          newFiles[fileIndex] = {
            ...newFiles[fileIndex],
            status: 'error',
            error: '文件处理失败',
          };
          return newFiles;
        });
      }
    }
  };

  // 开始上传
  const startUploadFiles = async () => {
    const preuploadFiles = uploadFiles.filter(file => file.status === 'preupload');
    
    for (const uploadFile of preuploadFiles) {
      try {
        // 检查文件是否已上传
        const checkResult = await fileTransferApi.checkFileByMd5(uploadFile.md5);
        
        if (checkResult.code === 200 && checkResult.data?.url) {
          // 文件已存在，秒传成功
          setUploadFiles(prev => 
            prev.map(file => 
              file.uid === uploadFile.uid 
                ? { ...file, status: 'success' as const, progress: 100 }
                : file
            )
          );
          continue;
        }
        
        // 初始化分片上传
        const initResult = await fileTransferApi.initMultipartUpload({
          originFileName: uploadFile.name,
          size: uploadFile.size,
          chunkCount: uploadFile.chunkCount,
          chunkSize: CHUNK_SIZE,
          md5: uploadFile.md5,
          contentType: uploadFile.file.type
        });
        
        if (initResult.code !== 200) {
          throw new Error(initResult.message || '初始化上传失败');
        }
        
        // 更新状态为上传中
        setUploadFiles(prev => 
          prev.map(file => 
            file.uid === uploadFile.uid 
              ? { ...file, status: 'uploading' as const }
              : file
          )
        );
        
        // 上传分片
        const { urls } = initResult.data || { urls: [] };
        let uploadedChunks = 0;
        
        for (let i = 0; i < uploadFile.chunkFileList.length; i++) {
          const success = await fileTransferApi.uploadChunk(
            uploadFile.chunkFileList[i],
            urls[i],
            uploadFile.file.type
          );
          
          if (success) {
            uploadedChunks++;
            const progress = Math.round((uploadedChunks / uploadFile.chunkCount) * 100);
            
            setUploadFiles(prev => 
              prev.map(file => 
                file.uid === uploadFile.uid 
                  ? { ...file, progress, uploadedSize: uploadedChunks * CHUNK_SIZE }
                  : file
              )
            );
          }
        }
        
        // 合并分片
        const mergeResult = await fileTransferApi.mergeMultipartUpload(uploadFile.md5, parentId);
        
        if (mergeResult.code === 200) {
          setUploadFiles(prev => 
            prev.map(file => 
              file.uid === uploadFile.uid 
                ? { ...file, status: 'success' as const, progress: 100 }
                : file
            )
          );
        } else {
          throw new Error(mergeResult.message || '合并文件失败');
        }
        
      } catch (error) {
        console.error('上传失败:', error);
        setUploadFiles(prev => 
          prev.map(file => 
            file.uid === uploadFile.uid 
              ? { ...file, status: 'error' as const, error: error instanceof Error ? error.message : '上传失败' }
              : file
          )
        );
      }
    }
  };

  // 暂停上传
  const pauseUploadFile = (uid: string) => {
    const uploadFile = uploadFiles.find(file => file.uid === uid);
    if (uploadFile) {
      // 查找对应的任务ID
      const task = tasks.find(t => t.filename === uploadFile.name);
      if (task) {
        pauseUpload(task.taskId);
      }
      
      setUploadFiles(prev => 
        prev.map(file => 
          file.uid === uid 
            ? { ...file, status: 'paused' as const }
            : file
        )
      );
    }
  };

  // 恢复上传
  const resumeUploadFile = (uid: string) => {
    const uploadFile = uploadFiles.find(file => file.uid === uid);
    if (uploadFile) {
      // 查找对应的任务ID
      const task = tasks.find(t => t.filename === uploadFile.name);
      if (task) {
        resumeUpload(task.taskId);
      }
      
      setUploadFiles(prev => 
        prev.map(file => 
          file.uid === uid 
            ? { ...file, status: 'uploading' as const }
            : file
        )
      );
    }
  };

  // 取消上传
  const cancelUploadFile = (uid: string) => {
    const uploadFile = uploadFiles.find(file => file.uid === uid);
    if (uploadFile) {
      // 查找对应的任务ID
      const task = tasks.find(t => t.filename === uploadFile.name);
      if (task) {
        cancelUpload(task.taskId);
      }
      
      setUploadFiles(prev => prev.filter(file => file.uid !== uid));
    }
  };

  // 清空已完成的上传
  const clearCompletedUploads = () => {
    setUploadFiles(prev => prev.filter(file => file.status !== 'success'));
  };

  // 状态标签配置
  const getStatusConfig = (status: UploadFileInfo['status']) => {
    switch (status) {
      case 'preparation':
        return { color: 'warning' as const, text: '准备中', icon: <HourglassEmptyIcon /> };
      case 'preupload':
        return { color: 'info' as const, text: '等待上传', icon: <ScheduleIcon /> };
      case 'uploading':
        return { color: 'primary' as const, text: '上传中', icon: <UploadIcon /> };
      case 'paused':
        return { color: 'warning' as const, text: '已暂停', icon: <PauseIcon /> };
      case 'success':
        return { color: 'success' as const, text: '上传成功', icon: <CheckCircleIcon /> };
      case 'error':
        return { color: 'error' as const, text: '上传失败', icon: <ErrorIcon /> };
      default:
        return { color: 'default' as const, text: '未知状态', icon: <HourglassEmptyIcon /> };
    }
  };

  // 获取文件进度
  const getFileProgress = (uid: string): number => {
    const uploadFile = uploadFiles.find(file => file.uid === uid);
    if (!uploadFile) return 0;

    // 查找对应的任务
    const task = tasks.find(t => t.filename === uploadFile.name);
    if (task) {
      return task.totalProgress;
    }

    return uploadFile.progress;
  };

  return (
    <Box sx={{ p: 3, maxWidth: 1200, mx: 'auto' }}>
      <Paper sx={{ p: 3, borderRadius: 2 }}>
        {/* 页面标题 */}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <CloudUploadIcon sx={{ fontSize: 32, color: 'primary.main' }} />
            <Typography variant="h5" sx={{ fontWeight: 600 }}>
              文件传输中心
            </Typography>
          </Box>
          
          <Box sx={{ display: 'flex', gap: 2 }}>
            <Button
              variant="outlined"
              startIcon={<FolderOpenIcon />}
              onClick={() => folderInputRef.current?.click()}
              sx={{ borderRadius: 2 }}
            >
              选择文件夹
            </Button>
            <Button
              variant="outlined"
              startIcon={<FileUploadIcon />}
              onClick={() => fileInputRef.current?.click()}
              sx={{ borderRadius: 2 }}
            >
              选择文件
            </Button>
            <Button
              variant="contained"
              startIcon={<UploadIcon />}
              onClick={startUploadFiles}
              disabled={!uploadFiles.some(file => file.status === 'preupload')}
              sx={{ borderRadius: 2 }}
            >
              开始上传
            </Button>
          </Box>
        </Box>

        {/* 隐藏的文件输入 */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          style={{ display: 'none' }}
          onChange={e => {
            if (e.target.files) {
              selectFile(e.target.files);
            }
            e.target.value = '';
          }}
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          // @ts-ignore
          webkitdirectory=""
          style={{ display: 'none' }}
          onChange={e => {
            if (e.target.files) {
              selectFile(e.target.files);
            }
            e.target.value = '';
          }}
        />

        {/* 统计信息 */}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 2, mb: 3 }}>
          <Card sx={{ bgcolor: 'primary.light', color: 'white' }}>
            <CardContent sx={{ p: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>
                {uploadFiles.length}
              </Typography>
              <Typography variant="body2">总文件数</Typography>
            </CardContent>
          </Card>
          <Card sx={{ bgcolor: 'success.light', color: 'white' }}>
            <CardContent sx={{ p: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>
                {uploadFiles.filter(f => f.status === 'success').length}
              </Typography>
              <Typography variant="body2">上传成功</Typography>
            </CardContent>
          </Card>
          <Card sx={{ bgcolor: 'warning.light', color: 'white' }}>
            <CardContent sx={{ p: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>
                {uploadFiles.filter(f => f.status === 'uploading' || f.status === 'preupload').length}
              </Typography>
              <Typography variant="body2">等待上传</Typography>
            </CardContent>
          </Card>
          <Card sx={{ bgcolor: 'error.light', color: 'white' }}>
            <CardContent sx={{ p: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>
                {uploadFiles.filter(f => f.status === 'error').length}
              </Typography>
              <Typography variant="body2">上传失败</Typography>
            </CardContent>
          </Card>
        </Box>

        {/* 文件列表 */}
        {uploadFiles.length > 0 && (
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>
                上传列表
              </Typography>
              <Button
                variant="outlined"
                size="small"
                onClick={clearCompletedUploads}
                sx={{ borderRadius: 1 }}
              >
                清空已完成
              </Button>
            </Box>
            
            <List sx={{ bgcolor: 'background.paper', borderRadius: 2, border: '1px solid', borderColor: 'grey.200' }}>
              {uploadFiles.map((file, index) => {
                const statusConfig = getStatusConfig(file.status);
                const progress = getFileProgress(file.uid);
                
                return (
                  <React.Fragment key={file.uid}>
                    <ListItem
                      sx={{
                        py: 2,
                        '&:hover': {
                          bgcolor: 'grey.50',
                        },
                      }}
                    >
                      <ListItemIcon sx={{ minWidth: 40 }}>
                        {statusConfig.icon}
                      </ListItemIcon>
                      
                      <ListItemText
                        primary={
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1 }}>
                            <Typography variant="body1" sx={{ fontWeight: 500, flex: 1 }}>
                              {file.name}
                            </Typography>
                            <Chip
                              label={file.unitSize}
                              size="small"
                              variant="outlined"
                              sx={{ fontSize: '11px' }}
                            />
                            <Chip
                              label={statusConfig.text}
                              color={statusConfig.color}
                              size="small"
                              icon={statusConfig.icon}
                            />
                          </Box>
                        }
                        secondary={
                          <Box sx={{ mt: 1 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, mb: 1 }}>
                              <Typography variant="caption" color="text.secondary">
                                MD5: {file.md5 || '计算中...'}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                分片: {file.chunkCount} 个
                              </Typography>
                            </Box>
                            
                            {file.status === 'uploading' && (
                              <LinearProgress
                                variant="determinate"
                                value={progress}
                                sx={{ height: 6, borderRadius: 3 }}
                              />
                            )}
                            
                            {file.error && (
                              <Alert severity="error" sx={{ mt: 1, py: 0 }}>
                                {file.error}
                              </Alert>
                            )}
                          </Box>
                        }
                      />
                      
                      <Box sx={{ display: 'flex', gap: 1 }}>
                        {file.status === 'uploading' && (
                          <Tooltip title="暂停上传">
                            <IconButton
                              size="small"
                              onClick={() => pauseUploadFile(file.uid)}
                              sx={{ color: 'warning.main' }}
                            >
                              <PauseIcon />
                            </IconButton>
                          </Tooltip>
                        )}
                        
                        {file.status === 'paused' && (
                          <Tooltip title="恢复上传">
                            <IconButton
                              size="small"
                              onClick={() => resumeUploadFile(file.uid)}
                              sx={{ color: 'success.main' }}
                            >
                              <PlayArrowIcon />
                            </IconButton>
                          </Tooltip>
                        )}
                        
                        {(file.status === 'preupload' || file.status === 'error') && (
                          <Tooltip title="取消上传">
                            <IconButton
                              size="small"
                              onClick={() => cancelUploadFile(file.uid)}
                              sx={{ color: 'error.main' }}
                            >
                              <DeleteIcon />
                            </IconButton>
                          </Tooltip>
                        )}
                      </Box>
                    </ListItem>
                    
                    {index < uploadFiles.length - 1 && <Divider />}
                  </React.Fragment>
                );
              })}
            </List>
          </Box>
        )}

        {/* 空状态 */}
        {uploadFiles.length === 0 && (
          <Box sx={{ 
            display: 'flex', 
            flexDirection: 'column', 
            alignItems: 'center', 
            py: 8,
            color: 'text.secondary'
          }}>
            <CloudUploadIcon sx={{ fontSize: 64, mb: 2, opacity: 0.5 }} />
            <Typography variant="h6" sx={{ mb: 1 }}>
              暂无上传任务
            </Typography>
            <Typography variant="body2">
              点击上方按钮选择文件开始上传
            </Typography>
          </Box>
        )}
      </Paper>

             {/* 通知提示 */}
       <NotificationAlert
         error={notification.severity === 'error' ? notification.message : null}
         success={notification.severity === 'success' ? notification.message : null}
         clearError={() => setNotification(prev => ({ ...prev, open: false }))}
       />
    </Box>
  );
};

export default FileTransferPage;
