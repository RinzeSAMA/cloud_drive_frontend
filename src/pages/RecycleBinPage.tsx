import React, { useState, useCallback, useEffect } from 'react';
import {
  Box,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Button,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  CircularProgress,
  Tooltip,
  Checkbox,
  Stack
} from '@mui/material';
import {
  Restore as RestoreIcon,
  Delete as DeleteIcon,
  Refresh as RefreshIcon,
  ClearAll as ClearAllIcon
} from '@mui/icons-material';
import { formatFileSize, formatDate } from '../utils/formatters';
import { getFileIcon } from '../utils/fileIcons';
import { RecycleBinFileInfo } from '../types/file';
import { getRecycleBinFiles, restoreRecycleBinFiles, deleteRecycleBinFiles, clearRecycleBin } from '../services/fileApi';
import { handleApiResponse } from '../utils/apiClient';

const RecycleBinPage: React.FC = () => {
  const [files, setFiles] = useState<RecycleBinFileInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<Set<number>>(new Set());
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    type: 'restore' | 'delete' | 'clear';
    title: string;
    message: string;
    files?: RecycleBinFileInfo[];
  }>({
    open: false,
    type: 'restore',
    title: '',
    message: ''
  });

  // 获取回收站文件列表
  const fetchRecycleBinFiles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getRecycleBinFiles();
      const success = handleApiResponse(response, setError);
      if (success && response.data) {
        // 取分页结构下的 files 字段，保证为数组
        setFiles(Array.isArray(response.data.files) ? response.data.files : []);
      } else {
        setFiles([]);
      }
    } catch (err: any) {
      setError(err.message || '获取回收站文件失败');
      setFiles([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // 还原文件
  const restoreFiles = useCallback(async (fileIds: number[]) => {
    try {
      const response = await restoreRecycleBinFiles(fileIds);
      const success = handleApiResponse(response, setError);
      if (success) {
        await fetchRecycleBinFiles();
        setSelectedFiles(new Set());
        setSuccessMessage(`成功还原 ${fileIds.length} 个文件`);
      }
    } catch (err: any) {
      setError(err.message || '还原文件失败');
    }
  }, [fetchRecycleBinFiles]);

  // 彻底删除文件
  const deleteFilesPermanently = useCallback(async (fileIds: number[]) => {
    try {
      const response = await deleteRecycleBinFiles(fileIds);
      const success = handleApiResponse(response, setError);
      if (success) {
        await fetchRecycleBinFiles();
        setSelectedFiles(new Set());
        setSuccessMessage(`成功删除 ${fileIds.length} 个文件`);
      }
    } catch (err: any) {
      setError(err.message || '删除文件失败');
    }
  }, [fetchRecycleBinFiles]);

  // 清空回收站
  const handleClearRecycleBin = useCallback(async () => {
    try {
      const response = await clearRecycleBin();
      const success = handleApiResponse(response, setError);
      if (success) {
        await fetchRecycleBinFiles();
        setSelectedFiles(new Set());
        setSuccessMessage('回收站已清空');
      }
    } catch (err: any) {
      setError(err.message || '清空回收站失败');
    }
  }, [fetchRecycleBinFiles]);

  // 选择文件
  const handleSelectFile = (fileId: number, checked: boolean) => {
    const newSelected = new Set(selectedFiles);
    if (checked) {
      newSelected.add(fileId);
    } else {
      newSelected.delete(fileId);
    }
    setSelectedFiles(newSelected);
  };

  // 全选/取消全选
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedFiles(new Set(Array.isArray(files) ? files.map(f => f.id) : []));
    } else {
      setSelectedFiles(new Set());
    }
  };

  // 打开确认对话框
  const openConfirmDialog = (type: 'restore' | 'delete' | 'clear', files?: RecycleBinFileInfo[]) => {
    let title = '';
    let message = '';

    switch (type) {
      case 'restore':
        title = '还原文件';
        message = files && files.length === 1
          ? `确定要还原文件 "${files[0].filename}" 吗？`
          : `确定要还原选中的 ${selectedFiles.size} 个文件吗？`;
        break;
      case 'delete':
        title = '彻底删除';
        message = files && files.length === 1
          ? `确定要彻底删除文件 "${files[0].filename}" 吗？此操作不可恢复！`
          : `确定要彻底删除选中的 ${selectedFiles.size} 个文件吗？此操作不可恢复！`;
        break;
      case 'clear':
        title = '清空回收站';
        message = '确定要清空回收站吗？此操作不可恢复！';
        break;
    }

    setConfirmDialog({
      open: true,
      type,
      title,
      message,
      files
    });
  };

  // 确认操作
  const handleConfirmAction = async () => {
    const { type, files } = confirmDialog;
    
    switch (type) {
      case 'restore':
        if (files && files.length > 0) {
          await restoreFiles(files.map(f => f.id));
        } else {
          await restoreFiles(Array.from(selectedFiles));
        }
        break;
      case 'delete':
        if (files && files.length > 0) {
          await deleteFilesPermanently(files.map(f => f.id));
        } else {
          await deleteFilesPermanently(Array.from(selectedFiles));
        }
        break;
      case 'clear':
        await handleClearRecycleBin();
        break;
    }
    
    setConfirmDialog({ ...confirmDialog, open: false });
  };

  // 显示成功消息
  const showSuccess = useCallback((message: string) => {
    setSuccessMessage(message);
    setTimeout(() => setSuccessMessage(null), 3000);
  }, []);

  // 页面初始化
  useEffect(() => {
    fetchRecycleBinFiles();
  }, [fetchRecycleBinFiles]);

  // 监听成功消息
  useEffect(() => {
    if (successMessage) {
      showSuccess(successMessage);
    }
  }, [successMessage, showSuccess]);

  const isAllSelected = files.length > 0 && selectedFiles.size === files.length;
  const isIndeterminate = selectedFiles.size > 0 && selectedFiles.size < files.length;

  return (
    <Box sx={{ p: 3 }}>
      {/* 页面标题 */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <DeleteIcon sx={{ mr: 1, color: 'primary.main', fontSize: 'inherit' }} />
          回收站
        </Typography>
        <Stack direction="row" spacing={2}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={fetchRecycleBinFiles}
            disabled={loading}
          >
            刷新
          </Button>
          {files.length > 0 && (
            <Button
              variant="outlined"
              color="error"
              startIcon={<ClearAllIcon />}
              onClick={() => openConfirmDialog('clear')}
            >
              清空回收站
            </Button>
          )}
        </Stack>
      </Box>

      {/* 错误和成功消息 */}
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {successMessage && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccessMessage(null)}>
          {successMessage}
        </Alert>
      )}

      {/* 批量操作按钮 */}
      {selectedFiles.size > 0 && (
        <Paper sx={{ p: 2, mb: 2 }}>
          <Stack direction="row" spacing={2} alignItems="center">
            <Typography variant="body2" color="text.secondary">
              已选择 {selectedFiles.size} 个文件
            </Typography>
            <Button
              variant="contained"
              color="primary"
              startIcon={<RestoreIcon />}
              onClick={() => openConfirmDialog('restore')}
            >
              还原
            </Button>
            <Button
              variant="contained"
              color="error"
              startIcon={<DeleteIcon />}
              onClick={() => openConfirmDialog('delete')}
            >
              彻底删除
            </Button>
          </Stack>
        </Paper>
      )}

      {/* 文件列表 */}
      <Paper>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox">
                  <Checkbox
                    checked={isAllSelected}
                    indeterminate={isIndeterminate}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                  />
                </TableCell>
                <TableCell align="center">文件名</TableCell>
                <TableCell align="center">类型</TableCell>
                <TableCell align="center">大小</TableCell>
                <TableCell align="center">删除时间</TableCell>
                <TableCell align="center">操作</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} align="center">
                    <CircularProgress />
                  </TableCell>
                </TableRow>
              ) : files.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center">
                    <Typography variant="body2" color="text.secondary">
                      回收站为空
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                files.map((file) => (
                  <TableRow key={file.id} hover>
                    <TableCell padding="checkbox">
                      <Checkbox
                        checked={selectedFiles.has(file.id)}
                        onChange={(e) => handleSelectFile(file.id, e.target.checked)}
                      />
                    </TableCell>
                    <TableCell align="center">
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
                        {getFileIcon(file.fileType, file.isFolder)}
                        <Typography variant="body2">
                          {file.filename}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell align="center">
                      <Chip
                        label={file.isFolder ? '文件夹' : file.fileType || '未知'}
                        size="small"
                        color={file.isFolder ? 'primary' : 'default'}
                      />
                    </TableCell>
                    <TableCell align="center">
                      {file.isFolder ? '-' : formatFileSize(file.fileSize)}
                    </TableCell>
                    <TableCell align="center">
                      {formatDate(file.deletedTime)}
                    </TableCell>
                    <TableCell align="center">
                      <Stack direction="row" spacing={1} justifyContent="center">
                        <Tooltip title="还原">
                          <IconButton
                            size="small"
                            color="primary"
                            onClick={() => restoreFiles([file.id])}
                          >
                            <RestoreIcon />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="彻底删除">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => openConfirmDialog('delete', [file])}
                          >
                            <DeleteIcon />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* 确认对话框 */}
      <Dialog open={confirmDialog.open} onClose={() => setConfirmDialog({ ...confirmDialog, open: false })}>
        <DialogTitle>{confirmDialog.title}</DialogTitle>
        <DialogContent>
          <Typography>{confirmDialog.message}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDialog({ ...confirmDialog, open: false })}>
            取消
          </Button>
          <Button
            onClick={handleConfirmAction}
            color={confirmDialog.type === 'delete' || confirmDialog.type === 'clear' ? 'error' : 'primary'}
            variant="contained"
          >
            确定
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default RecycleBinPage; 