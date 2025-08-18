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
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  Divider,
  Card,
  CardContent,
  Tooltip,
  ListItemButton,
} from '@mui/material';
import {
  CloudUpload as CloudUploadIcon,
  Upload as UploadIcon,
  FileUpload as FileUploadIcon,
  FolderOpen as FolderOpenIcon,
  Folder as FolderIcon,
  Pause as PauseIcon,
  PlayArrow as PlayArrowIcon,
  Delete as DeleteIcon,
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
  Schedule as ScheduleIcon,
  HourglassEmpty as HourglassEmptyIcon,
} from '@mui/icons-material';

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
  urls?: string[];
  currentChunkIndex: number;
  uploadedSize: number;
  status: 'preparation' | 'preupload' | 'uploading' | 'success' | 'error' | 'paused';
  error?: string;
}

interface FolderInfo {
  id: number;
  name: string;
  path: string;
  parentId?: number;
}

interface BreadcrumbItem {
  id: number;
  name: string;
  path: string;
}

const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB

const FileTransferPage: React.FC<FileTransferPageProps> = ({ parentId }) => {
  const [uploadFiles, setUploadFiles] = useState<UploadFileInfo[]>([]);
  const [selectedParentId, setSelectedParentId] = useState<number | undefined>(parentId);
  const [showFolderDialog, setShowFolderDialog] = useState(false);
  const [folders, setFolders] = useState<FolderInfo[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [currentPath, setCurrentPath] = useState<BreadcrumbItem[]>([{ id: 0, name: '根目录', path: '/' }]);
  const [currentParentId, setCurrentParentId] = useState<number>(0);

  const [notification, setNotification] = useState<{
    open: boolean;
    message: string;
    severity: 'success' | 'error' | 'info' | 'warning';
  }>({ open: false, message: '', severity: 'info' });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const uploadControllersRef = useRef<Map<string, AbortController>>(new Map());
  const pausedUidsRef = useRef<Set<string>>(new Set());

  // 移除旧的分片上传hook，统一改为本页控制的可中断直传

  // 使用现有的上传进度hook

  // 获取文件夹列表
  const fetchFolders = async (parentId: number = 0) => {
    try {
      setLoadingFolders(true);
      // 调用现有的文件列表API获取指定文件夹下的内容
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/files?parentId=${parentId}&page=1&size=100`, {
        headers: {
          'Authorization': token || ''
        }
      });
      
      if (!response.ok) {
        throw new Error('获取文件夹列表失败');
      }
      
      const result = await response.json();
      console.log('API返回结果:', result);
      
      if (result.code === 200 && result.data) {
        // 过滤出文件夹
        const folderList: FolderInfo[] = [];
        
        if (result.data.files) {
          result.data.files.forEach((item: any) => {
            if (item.isFolder) {
              folderList.push({
                id: parseInt(item.id),
                name: item.filename,
                path: item.path || `/${item.filename}`,
                parentId: item.parentId ? parseInt(item.parentId) : undefined
              });
            }
          });
        }
        
        console.log('处理后的文件夹列表:', folderList);
        setFolders(folderList);
        setCurrentParentId(parentId);
      } else {
        throw new Error(result.message || '获取文件夹列表失败');
      }
    } catch (error) {
      console.error('获取文件夹列表失败:', error);
      setNotification({
        open: true,
        message: '获取文件夹列表失败',
        severity: 'error'
      });
    } finally {
      setLoadingFolders(false);
    }
  };

  // 进入文件夹
  const enterFolder = (folder: FolderInfo) => {
    const newPath = [...currentPath, { id: folder.id, name: folder.name, path: folder.path }];
    setCurrentPath(newPath);
    fetchFolders(folder.id);
  };

  // 返回上级目录
  const goBack = (targetId: number) => {
    // 如果点击的是当前目录，不刷新
    if (targetId === currentParentId) {
      return;
    }
    
    const targetIndex = currentPath.findIndex(item => item.id === targetId);
    if (targetIndex !== -1) {
      const newPath = currentPath.slice(0, targetIndex + 1);
      setCurrentPath(newPath);
      fetchFolders(targetId);
    }
  };

  // 打开文件夹选择弹窗
  const openFolderDialog = () => {
    // 重置到根目录
    setCurrentPath([{ id: 0, name: '根目录', path: '/' }]);
    setCurrentParentId(0);
    fetchFolders(0);
    setShowFolderDialog(true);
  };

  // 选择文件夹
  const selectFolder = (folderId: number) => {
    setSelectedParentId(folderId);
    setShowFolderDialog(false);
  };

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
        urls: [],
        currentChunkIndex: 0,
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
            currentChunkIndex: 0,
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
    // 检查是否选择了文件夹
    if (selectedParentId === undefined) {
      setNotification({
        open: true,
        message: '请先选择要上传到的文件夹',
        severity: 'warning'
      });
      openFolderDialog();
      return;
    }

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
        
        // 更新状态为上传中，并保存 URLs
        const urls = (initResult.data && initResult.data.urls) ? initResult.data.urls : [];
        setUploadFiles(prev => 
          prev.map(file => 
            file.uid === uploadFile.uid 
              ? { ...file, status: 'uploading' as const, urls }
              : file
          )
        );

        // 上传分片（可暂停）
        let uploadedChunks = uploadFile.currentChunkIndex || 0;
        for (let i = uploadedChunks; i < uploadFile.chunkFileList.length; i++) {
          // 若已请求暂停，退出循环
          if (pausedUidsRef.current.has(uploadFile.uid)) {
            break;
          }
          // 若被标记为暂停/错误，停止继续
          const current = uploadFiles.find(f => f.uid === uploadFile.uid);
          if (current && (current.status === 'paused' || current.status === 'error')) {
            break;
          }

          const controller = new AbortController();
          uploadControllersRef.current.set(uploadFile.uid, controller);
          try {
            const success = await fileTransferApi.uploadChunk(
              uploadFile.chunkFileList[i],
              urls[i],
              uploadFile.file.type,
              controller.signal
            );
            if (!success) throw new Error(`分片上传失败: 第 ${i + 1}/${uploadFile.chunkFileList.length} 片`);
          } catch (err: any) {
            if (err?.name === 'AbortError') {
              // 中断属于预期的“暂停”，不要向外抛错
              setUploadFiles(prev => prev.map(file => file.uid === uploadFile.uid ? { ...file, status: 'paused' as const } : file));
              break;
            } else {
              // 其他错误才抛出
              throw err;
            }
          } finally {
            uploadControllersRef.current.delete(uploadFile.uid);
          }

          uploadedChunks = i + 1;
          const progress = Math.round((uploadedChunks / uploadFile.chunkCount) * 100);
          setUploadFiles(prev => 
            prev.map(file => 
              file.uid === uploadFile.uid 
                ? { ...file, progress, uploadedSize: uploadedChunks * CHUNK_SIZE, currentChunkIndex: uploadedChunks }
                : file
            )
          );
        }
        
        // 合并分片，使用选择的文件夹ID
        if (pausedUidsRef.current.has(uploadFile.uid)) {
          // 暂停状态下不触发合并
          continue;
        }
        const mergeResult = await fileTransferApi.mergeMultipartUpload(uploadFile.md5, selectedParentId);
        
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
      // 取消当前片请求（分片直传）
      const controller = uploadControllersRef.current.get(uid);
      if (controller) controller.abort();
      pausedUidsRef.current.add(uid);
      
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
  const resumeUploadFile = async (uid: string) => {
    const uploadFile = uploadFiles.find(file => file.uid === uid);
    if (uploadFile) {
      pausedUidsRef.current.delete(uid);
      // 继续后续分片
      setUploadFiles(prev => prev.map(file => file.uid === uid ? { ...file, status: 'uploading' as const } : file));
      // 若有已保存的urls则直接继续，否则重新初始化
      let urls = uploadFile.urls;
      if (!urls || urls.length === 0) {
        const initResult = await fileTransferApi.initMultipartUpload({
          originFileName: uploadFile.name,
          size: uploadFile.size,
          chunkCount: uploadFile.chunkCount,
          chunkSize: CHUNK_SIZE,
          md5: uploadFile.md5,
          contentType: uploadFile.file.type
        });
        urls = (initResult.data && initResult.data.urls) ? initResult.data.urls : [];
        setUploadFiles(prev => prev.map(file => file.uid === uid ? { ...file, urls } : file));
      }

      for (let i = uploadFile.currentChunkIndex || 0; i < uploadFile.chunkFileList.length; i++) {
        if (pausedUidsRef.current.has(uid)) break;

        const controller = new AbortController();
        uploadControllersRef.current.set(uid, controller);
        try {
          const ok = await fileTransferApi.uploadChunk(
            uploadFile.chunkFileList[i],
            urls[i],
            uploadFile.file.type,
            controller.signal
          );
          if (!ok) throw new Error('分片上传失败');
        } catch (err: any) {
          if (err?.name === 'AbortError') {
            break;
          } else {
            throw err;
          }
        } finally {
          uploadControllersRef.current.delete(uid);
        }
        const uploadedChunks = i + 1;
        const progress = Math.round((uploadedChunks / uploadFile.chunkCount) * 100);
        setUploadFiles(prev => prev.map(file => file.uid === uid ? { ...file, progress, uploadedSize: uploadedChunks * CHUNK_SIZE, currentChunkIndex: uploadedChunks } : file));
      }

      // 分片全部完成，且未处于暂停，触发合并
      if (!pausedUidsRef.current.has(uid)) {
        try {
          const mergeResult = await fileTransferApi.mergeMultipartUpload(uploadFile.md5, selectedParentId);
          if (mergeResult.code === 200) {
            setUploadFiles(prev => prev.map(file => file.uid === uid ? { ...file, status: 'success' as const, progress: 100, uploadedSize: uploadFile.size } : file));
          } else {
            throw new Error(mergeResult.message || '合并文件失败');
          }
        } catch (error) {
          setUploadFiles(prev => prev.map(file => file.uid === uid ? { ...file, status: 'error' as const, error: error instanceof Error ? error.message : '合并失败' } : file));
        }
      }
    }
  };

  // 取消上传
  const cancelUploadFile = (uid: string) => {
    const uploadFile = uploadFiles.find(file => file.uid === uid);
    if (uploadFile) {
      const controller = uploadControllersRef.current.get(uid);
      if (controller) controller.abort();
      pausedUidsRef.current.add(uid);
      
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

  // 获取文件进度（本页自管，不再依赖旧hook任务）
  const getFileProgress = (uid: string): number => {
    const uploadFile = uploadFiles.find(file => file.uid === uid);
    if (!uploadFile) return 0;
    return uploadFile.progress;
  };

  return (
    <Box sx={{ p: 0, width: '100%' }}>
      <Paper
        sx={{
          p: 0,
          borderRadius: 0,
          boxShadow: 'none',
          border: 'none',
          display: 'flex',
          flexDirection: 'column',
          minHeight: '100vh'
        }}
      >
        {/* 顶部工具栏 */}
        <Box sx={{
          bgcolor: 'background.paper',
          borderBottom: '1px solid',
          borderColor: 'grey.200',
          px: 3,
          py: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <CloudUploadIcon sx={{ fontSize: 24, color: 'primary.main' }} />
            <Typography variant="h6" sx={{ fontWeight: 600 }}>
              文件传输
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', gap: 1.5 }}>
            <Button
              variant="outlined"
              startIcon={<FolderOpenIcon />}
              onClick={openFolderDialog}
              sx={{ borderRadius: 1 }}
            >
              选择文件夹
            </Button>
            <Button
              variant="outlined"
              startIcon={<FileUploadIcon />}
              onClick={() => fileInputRef.current?.click()}
              sx={{ borderRadius: 1 }}
            >
              选择文件
            </Button>
            <Button
              variant="contained"
              startIcon={<UploadIcon />}
              onClick={startUploadFiles}
              disabled={!uploadFiles.some(file => file.status === 'preupload')}
              sx={{ borderRadius: 1 }}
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

        {/* 统计信息（简约描边卡片） */}
        <Box sx={{ px: 3, py: 2 }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 1.5 }}>
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 1.5 }}>
              <Typography variant="body2" color="text.secondary">总文件数</Typography>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>{uploadFiles.length}</Typography>
            </Paper>
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 1.5 }}>
              <Typography variant="body2" color="text.secondary">上传成功</Typography>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>{uploadFiles.filter(f => f.status === 'success').length}</Typography>
            </Paper>
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 1.5 }}>
              <Typography variant="body2" color="text.secondary">进行中</Typography>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>{uploadFiles.filter(f => f.status === 'uploading' || f.status === 'preupload').length}</Typography>
            </Paper>
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 1.5 }}>
              <Typography variant="body2" color="text.secondary">上传失败</Typography>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>{uploadFiles.filter(f => f.status === 'error').length}</Typography>
            </Paper>
          </Box>
        </Box>

        {/* 文件列表 */}
        {uploadFiles.length > 0 && (
          <Box sx={{ px: 3, pb: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>
                上传列表
              </Typography>
              <Button
                variant="outlined"
                size="small"
                onClick={clearCompletedUploads}
                sx={{ borderRadius: 1, height: 32 }}
              >
                清空已完成
              </Button>
            </Box>
            
            <List sx={{ bgcolor: 'background.paper', borderRadius: 1.5, border: '1px solid', borderColor: 'grey.200' }}>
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
                          <React.Fragment>
                            <Typography variant="body1" sx={{ fontWeight: 500, flex: 1, display: 'inline-block', mr: 2 }}>
                              {file.name}
                            </Typography>
                            <Chip
                              label={file.unitSize}
                              size="small"
                              variant="outlined"
                              sx={{ fontSize: '11px', display: 'inline-block', mr: 1 }}
                            />
                            <Chip
                              label={file.status === 'paused' ? `已暂停 ${progress}%` : statusConfig.text}
                              color={statusConfig.color}
                              size="small"
                              icon={statusConfig.icon}
                              sx={{ display: 'inline-block' }}
                            />
                          </React.Fragment>
                        }
                        secondary={
                          <React.Fragment>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                              MD5: {file.md5 || '计算中...'}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                              分片: {file.chunkCount} 个
                            </Typography>
                            
                            {(file.status === 'uploading' || file.status === 'paused') && (
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
                                <LinearProgress
                                  variant="determinate"
                                  value={progress}
                                  sx={{ flex: 1, height: 6, borderRadius: 3 }}
                                />
                                <Typography variant="caption" color="text.secondary" sx={{ minWidth: 120, textAlign: 'right' }}>
                                  {formatFileSize(file.uploadedSize)} / {formatFileSize(file.size)}
                                </Typography>
                              </Box>
                            )}
                            
                            {file.error && (
                              <Alert severity="error" sx={{ mt: 1, py: 0 }}>
                                {file.error}
                              </Alert>
                            )}
                          </React.Fragment>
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

        {/* 文件夹选择弹窗 */}
        <Dialog 
          open={showFolderDialog} 
          onClose={() => setShowFolderDialog(false)}
          maxWidth="md"
          fullWidth
        >
          <DialogTitle>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <FolderIcon />
              <Typography variant="h6">选择上传文件夹</Typography>
            </Box>
          </DialogTitle>
          <DialogContent>
            {/* 面包屑导航 */}
            <Box sx={{ mb: 2, p: 1, bgcolor: 'grey.50', borderRadius: 1 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.5 }}>
                {currentPath.map((item, index) => (
                  <React.Fragment key={item.id}>
                    {index > 0 && <Typography variant="body2" color="text.secondary">/</Typography>}
                    <Button
                      size="small"
                      onClick={() => goBack(item.id)}
                      sx={{ 
                        minWidth: 'auto', 
                        px: 1, 
                        py: 0.5,
                        textTransform: 'none',
                        color: index === currentPath.length - 1 ? 'primary.main' : 'text.primary'
                      }}
                    >
                      {item.name}
                    </Button>
                  </React.Fragment>
                ))}
              </Box>
            </Box>

            {loadingFolders ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
                <Typography>加载中...</Typography>
              </Box>
            ) : (
              <List>
                {folders.map((folder) => (
                  <ListItemButton
                    key={folder.id}
                    onClick={() => enterFolder(folder)}
                    sx={{
                      '&:hover': { bgcolor: 'grey.50' },
                      borderRadius: 1,
                      mb: 1,
                      cursor: 'pointer'
                    }}
                  >
                    <ListItemIcon>
                      <FolderIcon color="primary" />
                    </ListItemIcon>
                    <ListItemText primary={folder.name} />
                  </ListItemButton>
                ))}
              </List>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setShowFolderDialog(false)}>
              取消
            </Button>
            <Button 
              variant="contained" 
              onClick={() => selectFolder(currentParentId)}
              startIcon={<FolderIcon />}
            >
              选择当前文件夹
            </Button>
          </DialogActions>
        </Dialog>

        {/* 通知提示 */}
        <NotificationAlert
          error={notification.open && notification.severity === 'error' ? notification.message : null}
          success={notification.open && notification.severity !== 'error' ? notification.message : null}
          clearError={() => setNotification({ ...notification, open: false, message: '' })}
        />
      </Paper>
    </Box>
  );
};

export default FileTransferPage;
