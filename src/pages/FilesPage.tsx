import React, { useState, useCallback } from 'react';
import { Box, Typography, Paper, Divider, Button, Breadcrumbs, Link, Stack } from '@mui/material';
import FileListTable from '../components/FileListTable';

import FileSearchBar from '../components/FileSearchBar';
import ConfirmationDialog from '../components/ConfirmationDialog';
import RenameDialog from '../components/RenameDialog';
import ShareDialog from '../components/ShareDialog';
import NotificationAlert from '../components/NotificationAlert';
import UploadProgressList from '../components/UploadProgressList';
import CreateFolderDialog from '../components/CreateFolderDialog';
import { createFolder, buildFolderTree, uploadFolderTree } from '../services/fileApi';
import { useFiles } from '../hooks/useFiles';
import { useDialog } from '../hooks/useDialog';
import { useUploadProgress } from '../hooks/useUploadProgress';
import { FileInfo } from '../types/file';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import AddIcon from '@mui/icons-material/Add';
import FilePreviewDialog from '../components/FilePreviewDialog';
import DeleteIcon from '@mui/icons-material/Delete';

import UploadSpeedDial from '../components/UploadSpeedDial';
// 删除 useSearchParams, useNavigate 的引入

const FilesPage: React.FC = () => {
  // 先声明所有 useState
  const [currentFolder, setCurrentFolder] = useState<{ id?: number; name: string; parentId?: number } | null>(null);
  const [folderStack, setFolderStack] = useState<Array<{ id?: number; name: string; parentId?: number }>>([]);
  const [selectedFiles, setSelectedFiles] = useState<Set<number>>(new Set());
  const [isBatchDeleteOpen, setBatchDeleteOpen] = useState(false);

  const {
    files,
    loading,
    error,
    page,
    rowsPerPage,
    setPage,
    setRowsPerPage,
    totalElements,
    fetchFilesWithPagination,
    uploadFile,
    downloadFile,
    deleteFile,
    renameFile,
    searchFiles,
    shareFile,
    setError,
    deleteFilesBatch,
  } = useFiles();

  const { isOpen: isDeleteOpen, openDialog: openDeleteDialog, closeDialog: closeDeleteDialog, dialogData: fileToDelete } = useDialog<FileInfo>();
  const { isOpen: isRenameOpen, openDialog: openRenameDialog, closeDialog: closeRenameDialog, dialogData: fileToRename } = useDialog<FileInfo>();
  const { isOpen: isShareOpen, openDialog: openShareDialog, closeDialog: closeShareDialog, dialogData: fileToShare } = useDialog<FileInfo>();

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isCreateFolderOpen, setCreateFolderOpen] = useState(false);
  // const [creating, setCreating] = useState(false); // 暂未用到，可后续用于 loading 状态
  const [previewFile, setPreviewFile] = useState<FileInfo | null>(null);
  const [isPreviewOpen, setPreviewOpen] = useState(false);
  // 分页状态
  // 已由 useFiles 管理当前目录，无需单独追踪 currentFolderId

  const showSuccess = useCallback((message: string) => {
    setSuccessMessage(message);
    setTimeout(() => setSuccessMessage(null), 3000);
  }, []);

  const handleDeleteConfirm = useCallback(async () => {
    if (!fileToDelete) return;
    const success = await deleteFile(fileToDelete.id);
    if (success) {
      showSuccess('文件删除成功');
      const response = await fetchFilesWithPagination(currentFolder?.id);
      if (response) {
        // setPaginationState({ // 移除本地分页状态更新
        //   totalElements: response.totalElements,
        //   totalPages: response.totalPages,
        //   currentPage: response.currentPage,
        //   pageSize: response.pageSize
        // });
      }
    }
    closeDeleteDialog();
  }, [deleteFile, fileToDelete, closeDeleteDialog, showSuccess, currentFolder, fetchFilesWithPagination]);

  const handleRenameConfirm = useCallback(async (newFilename: string) => {
    if (!fileToRename) return;
    const success = await renameFile(fileToRename.id, newFilename);
    if (success) {
      showSuccess('文件重命名成功');
      const response = await fetchFilesWithPagination(currentFolder?.id);
      if (response) {
        // setPaginationState({ // 移除本地分页状态更新
        //   totalElements: response.totalElements,
        //   totalPages: response.totalPages,
        //   currentPage: response.currentPage,
        //   pageSize: response.pageSize
        // });
      }
    }
    closeRenameDialog();
  }, [renameFile, fileToRename, closeRenameDialog, showSuccess, currentFolder, fetchFilesWithPagination]);

  const handleShareConfirm = useCallback(async (expireTime: string, password?: string) => {
    if (!fileToShare) return null;
    const result = await shareFile(fileToShare.id, expireTime, password);
    if (result) {
      showSuccess(`文件分享成功${password ? '，密码：' + password : ''}`);
      return { shareCode: result.shareCode };
    }
    return null;
  }, [shareFile, fileToShare, showSuccess]);

  const handleCreateFolder = async (folderName: string) => {
    // setCreating(true); // 如需 loading 可启用
    try {
      const res = await createFolder(folderName, currentFolder?.id);
      if (res.code === 200) {
        showSuccess('文件夹创建成功');
        const response = await fetchFilesWithPagination(currentFolder?.id);
        if (response) {
          // setPaginationState({ // 移除本地分页状态更新
          //   totalElements: response.totalElements,
          //   totalPages: response.totalPages,
          //   currentPage: response.currentPage,
          //   pageSize: response.pageSize
          // });
        }
        setCreateFolderOpen(false);
      } else {
        setError(res.message || '创建失败');
      }
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'message' in err) {
        setError((err as { message?: string }).message || '创建失败');
      } else {
        setError('创建失败');
      }
    } finally {
      // setCreating(false);
    }
  };

  // 使用上传进度 Hook
  const {
    uploads,
    createUpload,
    updateProgress,
    completeUpload,
    failUpload,
    removeUpload
  } = useUploadProgress();

  const handleUploadWrapper = useCallback(async (file: File, parentId?: number) => {
    // 创建上传任务并获取ID
    const uploadId = createUpload(file);
    
    try {
      // 调用上传API，传入进度回调函数和parentId
      const response = await uploadFile(
        file,
        (progress: number) => updateProgress(uploadId, progress),
        parentId
      );
      
      if (response && response.code === 200) {
        completeUpload(uploadId);
        const fileResponse = await fetchFilesWithPagination(currentFolder?.id);
        if (fileResponse) {
          // setPaginationState({ // 移除本地分页状态更新
          //   totalElements: fileResponse.totalElements,
          //   totalPages: fileResponse.totalPages,
          //   currentPage: fileResponse.currentPage,
          //   pageSize: fileResponse.pageSize
          // });
        }
        showSuccess('文件上传成功');
        return true;
      } else {
        const errorMessage = response ? response.message : '上传失败';
        failUpload(uploadId, errorMessage);
        setError(errorMessage);
        return false;
      }
    } catch (err: unknown) {
      let errorMessage = '上传失败';
      if (err && typeof err === 'object' && 'message' in err) {
        errorMessage = (err as { message?: string }).message || '上传失败';
      }
      failUpload(uploadId, errorMessage);
      setError(errorMessage);
      return false;
    }
  }, [uploadFile, fetchFilesWithPagination, showSuccess, createUpload, updateProgress, completeUpload, failUpload, setError, currentFolder]);
  
  // 注意：我们已经在handleUploadWrapper中实现了上传完成后刷新文件列表的功能

  const handleDownload = useCallback(async (file: FileInfo) => {
    const success = await downloadFile(file);
    if (success) {
      showSuccess('文件下载成功');
    }
  }, [downloadFile, showSuccess]);

  const handlePreview = (file: FileInfo) => {
    setPreviewFile(file);
    setPreviewOpen(true);
  };

  // 多选相关逻辑
  const handleSelectFile = (fileId: number, checked: boolean) => {
    const newSelected = new Set(selectedFiles);
    if (checked) {
      newSelected.add(fileId);
    } else {
      newSelected.delete(fileId);
    }
    setSelectedFiles(newSelected);
  };
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedFiles(new Set(Array.isArray(files) ? files.map(f => f.id) : []));
    } else {
      setSelectedFiles(new Set());
    }
  };
  const isAllSelected = files.length > 0 && selectedFiles.size === files.length;
  const isIndeterminate = selectedFiles.size > 0 && selectedFiles.size < files.length;
  // 批量删除
  const handleBatchDelete = async () => {
    setBatchDeleteOpen(true);
  };
  const handleBatchDeleteConfirm = async () => {
    setBatchDeleteOpen(false);
    if (selectedFiles.size === 0) return;
    const success = await deleteFilesBatch(Array.from(selectedFiles));
    if (success) {
      showSuccess(`成功删除 ${selectedFiles.size} 个文件`);
      setSelectedFiles(new Set());
    }
  };
  const handleBatchDeleteCancel = () => {
    setBatchDeleteOpen(false);
  };

  // 分页处理函数
  const handlePageChange = useCallback(async (_event: unknown, newPage: number) => {
    await fetchFilesWithPagination(currentFolder?.id, newPage, rowsPerPage);
    setPage(newPage);
  }, [fetchFilesWithPagination, currentFolder, rowsPerPage, setPage]);

  const handleRowsPerPageChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const newPageSize = parseInt(event.target.value, 10);
    await fetchFilesWithPagination(currentFolder?.id, 0, newPageSize);
    setRowsPerPage(newPageSize);
    setPage(0);
  }, [fetchFilesWithPagination, currentFolder, setRowsPerPage, setPage]);

  const pagination = {
    page,
    rowsPerPage,
    count: totalElements,
    handlePageChange,
    handleRowsPerPageChange,
  };
  console.log('分页控件参数', page, rowsPerPage, totalElements);


  // 删除与 searchParams, setSearchParams, navigate 相关的所有代码

  // 恢复 fetchFilesWithStack 只管理本地状态，不与 URL 参数同步
  const fetchFilesWithStack = React.useCallback(async (folderId?: number, folderName?: string, parentId?: number) => {
    await fetchFilesWithPagination(folderId, 0, rowsPerPage); // page=0
    setPage(0);
    if (folderId === undefined) {
      setCurrentFolder(null);
      setFolderStack([]);
    } else {
      setCurrentFolder({ id: folderId, name: folderName || '文件夹', parentId });
      setFolderStack((prev) => {
        const idx = prev.findIndex(f => f.id === folderId);
        if (idx !== -1) return prev.slice(0, idx + 1);
        return [...prev, { id: folderId, name: folderName || '文件夹', parentId }];
      });
    }
  }, [fetchFilesWithPagination, rowsPerPage, setPage]);

  // 页面初始化时不再读取 URL 参数，直接加载根目录
  React.useEffect(() => {
    fetchFilesWithStack();
    // eslint-disable-next-line
  }, []);



  return (
    <Box 
      sx={{ 
        // position: "relative", 
        minHeight: "100%",
        p: { xs: 2, sm: 3 },
        bgcolor: 'background.default',
        borderRadius: 2,
        // display: 'flex',
        // flexDirection: 'row',
        // gap: 3
      }}
    >
      {/* 右侧主内容区 */}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        {/* 顶部操作区 */}
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
          <CloudUploadIcon sx={{ color: 'primary.main', mr: 1, fontSize: 32 }} />
          <Typography variant="h4" component="h1" sx={{ fontWeight: 600, color: 'primary.dark' }}>
            我的云盘
          </Typography>
          <Box sx={{ flex: 1 }} />
          <Box sx={{ display: 'flex', gap: 2 }}>
            <UploadSpeedDial
              onFilesUpload={files => Array.from(files).forEach(file => handleUploadWrapper(file, currentFolder?.id))}
              onFoldersUpload={files => {
                const folderTree = buildFolderTree(files);
                uploadFolderTree(folderTree, currentFolder?.id, handleUploadWrapper);
              }}
              parentId={currentFolder?.id}
            />
            <Box>
              <Button
                variant="outlined"
                color="primary"
                startIcon={<AddIcon />}
                onClick={() => setCreateFolderOpen(true)}
                sx={{ ml: 1, height: 40 }}
              >
                新建文件夹
              </Button>
            </Box>
          </Box>
        </Box>
        <Divider sx={{ mb: 3, bgcolor: 'primary.light' }} />
        <NotificationAlert
          error={error}
          success={successMessage}
          clearError={() => setError(null)}
        />
        {/* 面包屑导航 */}
        <Box sx={{ mb: 2 }}>
          <Breadcrumbs aria-label="breadcrumb">
            <Link underline="hover" color="inherit" onClick={() => fetchFilesWithStack(undefined)} sx={{ cursor: 'pointer' }}>
              根目录
            </Link>
            {folderStack.map((folder, idx) => (
              <Link
                key={folder.id}
                underline="hover"
                color={idx === folderStack.length - 1 ? 'text.primary' : 'inherit'}
                onClick={() => fetchFilesWithStack(folder.id, folder.name, folder.parentId)}
                sx={{ cursor: idx === folderStack.length - 1 ? 'default' : 'pointer' }}
              >
                {folder.name}
              </Link>
            ))}
          </Breadcrumbs>
        </Box>
        {/* 批量操作按钮 */}
        {selectedFiles.size > 0 && (
          <Paper sx={{ p: 2, mb: 2 }}>
            <Stack direction="row" spacing={2} alignItems="center">
              <Typography variant="body2" color="text.secondary">
                已选择 {selectedFiles.size} 个文件
              </Typography>
              <Button
                variant="contained"
                color="error"
                startIcon={<DeleteIcon />}
                onClick={handleBatchDelete}
              >
                批量删除
              </Button>
            </Stack>
          </Paper>
        )}
        <Paper 
          sx={{ 
            p: 2, 
            mt: 3,
            boxShadow: '0 4px 20px rgba(0, 0, 0, 0.05)',
            borderRadius: 3
          }}
        >
          <FileSearchBar onSearch={searchFiles} />
          <Box sx={{ mt: 3 }}>
            <FileListTable
              files={files}
              loading={loading}
              pagination={pagination}
              onDownload={handleDownload}
              onDeleteClick={openDeleteDialog}
              onRenameClick={openRenameDialog}
              onShareClick={openShareDialog}
              onPreview={handlePreview}
              onEnterFolder={(file) => fetchFilesWithStack(file.id, file.filename, file.parentId)}
              selectedFiles={selectedFiles}
              onSelectFile={handleSelectFile}
              isAllSelected={isAllSelected}
              isIndeterminate={isIndeterminate}
              onSelectAll={handleSelectAll}
            />
          </Box>
        </Paper>
      </Box>
      {/* 弹窗组件全部移到最外层 */}
      <CreateFolderDialog
        open={isCreateFolderOpen}
        onClose={() => setCreateFolderOpen(false)}
        onConfirm={handleCreateFolder}
      />
      <UploadProgressList
        uploads={uploads}
        onRemove={removeUpload}
      />
      <ConfirmationDialog
        open={isDeleteOpen}
        onClose={closeDeleteDialog}
        onConfirm={handleDeleteConfirm}
        title="确认删除"
        contentText={`确定要删除文件 "${fileToDelete?.filename}" 吗？此操作不可撤销。`}
      />
      <RenameDialog
        open={isRenameOpen}
        onClose={closeRenameDialog}
        onConfirm={handleRenameConfirm}
        initialFilename={fileToRename?.filename || ''}
      />
      <ShareDialog
        open={isShareOpen}
        onClose={closeShareDialog}
        onConfirm={handleShareConfirm}
        fileId={fileToShare?.id || 0}
      />
      <FilePreviewDialog
        open={isPreviewOpen}
        file={previewFile}
        onClose={() => setPreviewOpen(false)}
      />
      <ConfirmationDialog
        open={isBatchDeleteOpen}
        onClose={handleBatchDeleteCancel}
        onConfirm={handleBatchDeleteConfirm}
        title="确认批量删除"
        contentText={`确定要删除选中的 ${selectedFiles.size} 个文件吗？此操作不可撤销。`}
      />
    </Box>
  );
};

export default FilesPage; 
