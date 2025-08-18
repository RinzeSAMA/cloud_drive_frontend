import React, { useState, useCallback } from 'react';
import { Box, Typography, Paper, Button, Breadcrumbs, Link, IconButton, Tooltip } from '@mui/material';
import FileListTable from '../components/FileListTable';
import FileGrid from '../components/FileGrid';

import FileSearchBar from '../components/FileSearchBar';
import ConfirmationDialog from '../components/ConfirmationDialog';
import RenameDialog from '../components/RenameDialog';
import ShareDialog from '../components/ShareDialog';
import NotificationAlert from '../components/NotificationAlert';
import UploadProgressList from '../components/UploadProgressList';
import CreateFolderDialog from '../components/CreateFolderDialog';
import { createFolder, buildFolderTree, uploadFolderTree, downloadFileWithProgress } from '../services/fileApi';
import * as fileTransferApi from '../services/fileTransferApi';
import { useFiles } from '../hooks/useFiles';
import { useDialog } from '../hooks/useDialog';
import { useUploadProgress } from '../hooks/useUploadProgress';
import { FileInfo } from '../types/file';

import AddIcon from '@mui/icons-material/Add';
import FilePreviewDialog from '../components/FilePreviewDialog';
import DeleteIcon from '@mui/icons-material/Delete';
import ViewListIcon from '@mui/icons-material/ViewList';
import ViewModuleIcon from '@mui/icons-material/ViewModule';

import UploadSpeedDial from '../components/UploadSpeedDial';
import { increment as incTransferCount, decrement as decTransferCount } from '../utils/transferBus';
// 删除 useSearchParams, useNavigate 的引入
import HomeIcon from '@mui/icons-material/Home';

const FilesPage: React.FC = () => {
  // 先声明所有 useState
  const [currentFolder, setCurrentFolder] = useState<{ id?: number; name: string; parentId?: number } | null>(null);
  const [folderStack, setFolderStack] = useState<Array<{ id?: number; name: string; parentId?: number }>>([]);
  const [selectedFiles, setSelectedFiles] = useState<Set<number>>(new Set());
  const [isBatchDeleteOpen, setBatchDeleteOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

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
    // uploadFile,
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
    const uploadId = createUpload(file);
    incTransferCount(1);
    try {
      // 1) 计算 MD5 并检查是否已存在（秒传）
      updateProgress(uploadId, 1);
      const md5 = await fileTransferApi.calculateFileMD5(file);
      const check = await fileTransferApi.checkFileByMd5(md5);
      if (check.code === 200 && check.data?.url) {
        updateProgress(uploadId, 100);
        completeUpload(uploadId);
        decTransferCount(1);
        await fetchFilesWithPagination(currentFolder?.id);
        showSuccess('文件上传成功');
        return true;
      }

      // 2) 初始化分片
      const chunks = fileTransferApi.createFileChunks(file, 5 * 1024 * 1024);
      const init = await fileTransferApi.initMultipartUpload({
        originFileName: file.name,
        size: file.size,
        chunkCount: chunks.length,
        chunkSize: 5 * 1024 * 1024,
        md5,
        contentType: file.type
      });
      if (init.code !== 200 || !init.data) {
        throw new Error(init.message || '初始化上传失败');
      }

      const { urls } = init.data;
      // 3) 上传分片并更新进度
      for (let i = 0; i < chunks.length; i++) {
        const ok = await fileTransferApi.uploadChunk(chunks[i], urls[i], file.type);
        if (!ok) throw new Error(`分片上传失败: 第 ${i + 1}/${chunks.length} 片`);
        const percent = Math.max(2, Math.round(((i + 1) / chunks.length) * 98));
        updateProgress(uploadId, percent);
      }

      // 4) 合并
      const merge = await fileTransferApi.mergeMultipartUpload(md5, parentId);
      if (merge.code !== 200) throw new Error(merge.message || '合并文件失败');

      updateProgress(uploadId, 100);
      completeUpload(uploadId);
      decTransferCount(1);
      await fetchFilesWithPagination(currentFolder?.id);
      showSuccess('文件上传成功');
      return true;
    } catch (err: any) {
      const errorMessage = err?.message || '上传失败';
      failUpload(uploadId, errorMessage);
      decTransferCount(1);
      setError(errorMessage);
      return false;
    }
  }, [createUpload, updateProgress, completeUpload, failUpload, setError, fetchFilesWithPagination, currentFolder, showSuccess]);
  
  // 注意：我们已经在handleUploadWrapper中实现了上传完成后刷新文件列表的功能

  const handleDownload = useCallback(async (file: FileInfo) => {
    // 新增到传输列表
    const taskId = createUpload(new File([""], file.filename));
    incTransferCount(1);
    try {
      const token = localStorage.getItem('token') || undefined;
      const res = await downloadFileWithProgress(String(file.id), file.filename, (p) => updateProgress(taskId, p), token);
      if (res.code === 200) {
        completeUpload(taskId);
        decTransferCount(1);
        showSuccess('文件下载成功');
      } else {
        failUpload(taskId, res.message || '下载失败');
        decTransferCount(1);
      }
    } catch (e: any) {
      failUpload(taskId, e?.message || '下载失败');
      decTransferCount(1);
    }
  }, [createUpload, updateProgress, completeUpload, failUpload, showSuccess]);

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
        minHeight: "100%",
        bgcolor: 'background.default',
        borderRadius: 0,
      }}
    >
      {/* 主内容区域 - 统一容器 */}
      <Box sx={{ px: 1, py: 1, height: '100vh', display: 'flex', flexDirection: 'column' }}>
        {/* 批量操作按钮 */}
        {selectedFiles.size > 0 && (
          <Paper sx={{ 
            p: 2, 
            mb: 3, 
            bgcolor: 'primary.light',
            border: '1px solid',
            borderColor: 'primary.main',
            borderRadius: 2,
          }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <Typography variant="body2" sx={{ color: 'primary.main', fontWeight: 600, mr: 2 }}>
                  已选择 {selectedFiles.size} 个文件
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  可进行批量操作
                </Typography>
              </Box>
              <Button
                variant="contained"
                color="error"
                startIcon={<DeleteIcon />}
                onClick={handleBatchDelete}
                sx={{ 
                  fontWeight: 500,
                  borderRadius: 1,
                  py: 1,
                  px: 2,
                }}
              >
                批量删除
              </Button>
            </Box>
          </Paper>
        )}

        {/* 通知提示 */}
        <NotificationAlert
          error={error}
          success={successMessage}
          clearError={() => setError(null)}
        />

        {/* 统一的文件管理区域 */}
        <Paper 
          sx={{ 
            boxShadow: 'none',
            borderRadius: 0,
            overflow: 'hidden',
            border: 'none',
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {/* 顶部操作区 */}
          <Box sx={{ 
            bgcolor: 'background.paper', 
            borderBottom: '1px solid', 
            borderColor: 'grey.200',
            px: 3,
            py: 2,
            flexShrink: 0,
          }}>
            {/* 操作栏 - 水平布局 */}
            <Box sx={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'space-between',
              gap: 2,
            }}>
              {/* 左侧操作按钮 */}
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <UploadSpeedDial
                  onFilesUpload={files => Array.from(files).forEach(file => handleUploadWrapper(file, currentFolder?.id))}
                  onFoldersUpload={files => {
                    const folderTree = buildFolderTree(files);
                    uploadFolderTree(folderTree, currentFolder?.id, handleUploadWrapper);
                  }}
                />
                <Button
                  variant="outlined"
                  color="primary"
                  startIcon={<AddIcon />}
                  onClick={() => setCreateFolderOpen(true)}
                  sx={{ 
                    height: 40, 
                    px: 3,
                    fontWeight: 500,
                    borderRadius: 2,
                    borderWidth: '1.5px',
                  }}
                >
                  新建文件夹
                </Button>
              </Box>

              {/* 右侧搜索栏 */}
              <Box sx={{ minWidth: 300 }}>
                <FileSearchBar onSearch={searchFiles} />
              </Box>
            </Box>

            {/* 面包屑导航 - 独立行 */}
            <Box sx={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'space-between',
              mt: 2,
              pt: 2,
              borderTop: '1px solid',
              borderColor: 'grey.200',
            }}>
              <Breadcrumbs 
                aria-label="breadcrumb" 
                sx={{ 
                  '& .MuiBreadcrumbs-ol': { 
                    alignItems: 'center' 
                  } 
                }}
              >
                <Link 
                  underline="hover" 
                  color="inherit" 
                  onClick={() => fetchFilesWithStack(undefined)} 
                  sx={{ 
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    color: 'text.secondary',
                    fontSize: '14px',
                    '&:hover': {
                      color: 'primary.main',
                    },
                    transition: 'color 0.2s ease',
                  }}
                >
                  <HomeIcon sx={{ mr: 0.5, fontSize: 16 }} />
                  我的网盘
                </Link>
                {folderStack.map((folder, idx) => (
                  <Link
                    key={folder.id}
                    underline="hover"
                    color={idx === folderStack.length - 1 ? 'text.primary' : 'text.secondary'}
                    onClick={() => fetchFilesWithStack(folder.id, folder.name, folder.parentId)}
                    sx={{ 
                      cursor: idx === folderStack.length - 1 ? 'default' : 'pointer',
                      fontSize: '14px',
                      '&:hover': {
                        color: 'primary.main',
                      },
                      transition: 'color 0.2s ease',
                    }}
                  >
                    {folder.name}
                  </Link>
                ))}
              </Breadcrumbs>

              {/* 视图切换按钮 */}
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Tooltip title="列表视图" placement="top">
                  <IconButton
                    size="small"
                    onClick={() => setViewMode('list')}
                    sx={{
                      bgcolor: viewMode === 'list' ? 'primary.main' : 'transparent',
                      color: viewMode === 'list' ? 'white' : 'grey.600',
                      '&:hover': {
                        bgcolor: viewMode === 'list' ? 'primary.dark' : 'grey.200',
                      },
                    }}
                  >
                    <ViewListIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="网格视图" placement="top">
                  <IconButton
                    size="small"
                    onClick={() => setViewMode('grid')}
                    sx={{
                      bgcolor: viewMode === 'grid' ? 'primary.main' : 'transparent',
                      color: viewMode === 'grid' ? 'white' : 'grey.600',
                      '&:hover': {
                        bgcolor: viewMode === 'grid' ? 'primary.dark' : 'grey.200',
                      },
                    }}
                  >
                    <ViewModuleIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            </Box>
          </Box>

          {/* 文件列表区域 */}
          <Box sx={{ 
            flex: 1, 
            overflow: 'auto',
            p: 1,
            display: 'flex',
            flexDirection: 'column',
          }}>
            {viewMode === 'list' ? (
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
            ) : (
              <FileGrid
                files={files}
                loading={loading}
                onDownload={handleDownload}
                onDeleteClick={openDeleteDialog}
                onRenameClick={openRenameDialog}
                onShareClick={openShareDialog}
                onPreview={handlePreview}
                onEnterFolder={(file) => fetchFilesWithStack(file.id, file.filename, file.parentId)}
                selectedFiles={selectedFiles}
                onSelectFile={handleSelectFile}
              />
            )}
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
