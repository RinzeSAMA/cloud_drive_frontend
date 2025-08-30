import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Box, Typography, Paper, Button, Breadcrumbs, Link, IconButton, Tooltip } from '@mui/material';
import FileListTable from '../components/FileListTable';
import FileGrid from '../components/FileGrid';

import FileSearchBar from '../components/FileSearchBar';
import ConfirmationDialog from '../components/ConfirmationDialog';
import RenameDialog from '../components/RenameDialog';
import ShareDialog from '../components/ShareDialog';
import NotificationAlert from '../components/NotificationAlert';

import CreateFolderDialog from '../components/CreateFolderDialog';
import { createFolder, buildFolderTree, uploadFolderTree, downloadFileWithProgress } from '../services/fileApi';
import * as fileTransferApi from '../services/fileTransferApi';
import { useFiles } from '../hooks/useFiles';
import { useDialog } from '../hooks/useDialog';

import { useTransferContext, UploadFileInfo } from '../contexts/TransferContext';
import { removeUploadTask, removeUploadTasksByMd5 } from '../utils/transferUploadStore';
import { forgetFile, recallFile, rememberFile } from '../utils/uploadMemory';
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

  // 使用传输状态
  const { addUploadFile, updateUploadFile, removeUploadFile, uploadFiles } = useTransferContext();
  
  // 用于控制上传的 AbortController
  const uploadControllersRef = useRef<Map<string, AbortController>>(new Map());
  // 记录暂停的任务
  const pausedUidsRef = useRef<Set<string>>(new Set());

  const handleUploadWrapper = useCallback(async (file: File, parentId?: number) => {
    // 创建全局传输任务
    const uid = `upload_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const uploadTask: UploadFileInfo = {
      uid,
      name: file.name,
      size: file.size,
      unitSize: (file.size / (1024 * 1024)).toFixed(2) + ' MB',
      md5: '',
      md5Progress: 0,
      progress: 0,
      file,
      chunkCount: 0,
      chunkFileList: [],
      urls: undefined,
      uploadId: undefined,
      currentChunkIndex: 0,
      uploadedSize: 0,
      targetParentId: parentId,
      parentId: parentId,
      status: 'preparation',
    };
    
    addUploadFile(uploadTask);
    incTransferCount(1);
    
    // 缓存 File 对象到内存，用于页面内恢复
    try {
      rememberFile(uid, file);
    } catch (e) {
      console.warn('Failed to remember file:', e);
    }
    
    try {
      // 1) 计算 MD5 并检查是否已存在（秒传）
      const md5 = await fileTransferApi.calculateFileMD5(file);
      updateUploadFile(uid, { 
        md5, 
        md5Progress: 100, 
        status: 'preupload' 
      });
      
      const check = await fileTransferApi.checkFileByMd5(md5);
      if (check.code === 200 && check.data?.url) {
        updateUploadFile(uid, { 
          status: 'success', 
          progress: 100 
        });
        decTransferCount(1);
        await fetchFilesWithPagination(currentFolder?.id);
        showSuccess('文件上传成功');
        return true;
      }

      // 2) 初始化分片
      const chunks = fileTransferApi.createFileChunks(file, 5 * 1024 * 1024);
      updateUploadFile(uid, {
        chunkCount: chunks.length,
        chunkFileList: chunks,
        status: 'uploading',
        progress: 1
      });
      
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
      updateUploadFile(uid, {
        urls: init.data.urls,
        uploadId: init.data.uploadId
      });
      
      // 3) 上传分片并更新进度
      for (let i = 0; i < chunks.length; i++) {
        // 检查是否被暂停
        if (pausedUidsRef.current.has(uid)) {
          console.log(`任务 ${uid} 已暂停，停止上传`);
        return false;
      }
        
        const controller = new AbortController();
        uploadControllersRef.current.set(uid, controller);
        
        try {
          const ok = await fileTransferApi.uploadChunk(chunks[i], urls[i], file.type, controller.signal);
          if (!ok) throw new Error(`分片上传失败: 第 ${i + 1}/${chunks.length} 片`);
          
          const percent = Math.max(2, Math.round(((i + 1) / chunks.length) * 98));
          updateUploadFile(uid, {
            progress: percent,
            currentChunkIndex: i + 1,
            uploadedSize: (i + 1) * 5 * 1024 * 1024
          });
        } catch (err: any) {
          if (err?.name === 'AbortError') {
            console.log(`任务 ${uid} 被中止`);
            return false;
          } else {
            throw err;
          }
        } finally {
          uploadControllersRef.current.delete(uid);
        }
      }

      // 4) 合并
      const merge = await fileTransferApi.mergeMultipartUpload(md5, parentId);
      if (merge.code !== 200) throw new Error(merge.message || '合并文件失败');

      updateUploadFile(uid, { 
        status: 'success', 
        progress: 100 
      });
      decTransferCount(1);
      await fetchFilesWithPagination(currentFolder?.id);
      showSuccess('文件上传成功');
      return true;
    } catch (err: any) {
      const errorMessage = err?.message || '上传失败';
      updateUploadFile(uid, { 
        status: 'error', 
        error: errorMessage 
      });
      decTransferCount(1);
      setError(errorMessage);
      return false;
    }
  }, [addUploadFile, updateUploadFile, setError, fetchFilesWithPagination, currentFolder, showSuccess]);
  
  // 恢复上传的函数
  const resumeUploadTask = useCallback(async (uid: string) => {
    const task = uploadFiles.find(f => f.uid === uid);
    if (!task || !task.file || !task.md5) {
      console.log(`无法恢复任务 ${uid}：缺少必要信息`);
      return;
    }

    console.log(`开始恢复任务 ${uid}`);
    
    try {
      // 1. 检查文件是否已存在（秒传）
      const check = await fileTransferApi.checkFileByMd5(task.md5);
      if (check && check.code === 200 && (check.data as any)?.url) {
        // 文件已存在，直接标记为完成
        updateUploadFile(uid, { 
          status: 'success', 
          progress: 100 
        });
        decTransferCount(1);
        await fetchFilesWithPagination(currentFolder?.id);
        showSuccess('文件上传成功');
        return;
      }

      // 3. 确保有分片信息（必须在计算 nextIndex 之前）
      let chunks = task.chunkFileList;
      if (!chunks || chunks.length === 0) {
        console.log('重新创建分片信息');
        
        // 优先尝试从 uploadMemory 恢复真实的 File 对象
        let realFile = task.file;
        if (!realFile || realFile.size === 0) {
          const recalledFile = recallFile(uid);
          if (recalledFile && recalledFile.size > 0) {
            console.log('从 uploadMemory 恢复了真实的 File 对象');
            realFile = recalledFile;
            // 更新任务中的 file 对象
            updateUploadFile(uid, { file: realFile });
          } else {
            console.warn('无法恢复真实的 File 对象');
            console.warn('页面刷新后无法恢复 File 对象，请用户重新选择文件或使用支持 FileHandle 的上传方式');
            
            // 标记任务为错误状态，提示用户重新选择文件
            updateUploadFile(uid, { 
              status: 'error', 
              error: '页面刷新后文件对象丢失，请删除此任务并重新上传' 
            });
            return;
          }
        }
        
        console.log('使用的 file 对象:', realFile);
        console.log('file.size:', realFile?.size);
        console.log('file.name:', realFile?.name);
        
        chunks = fileTransferApi.createFileChunks(realFile, 5 * 1024 * 1024);
        updateUploadFile(uid, { 
          chunkFileList: chunks, 
          chunkCount: chunks.length 
        });
        console.log(`重新创建了 ${chunks.length} 个分片`);
      }

      // 2. 计算续传起点（必须在确保分片存在之后）
      let nextIndex = 0;
      if (check?.data?.listParts && Array.isArray(check.data.listParts) && check.data.listParts.length > 0) {
        const maxPartNumber = Math.max(...check.data.listParts);
        // 关键：后端 partNumber 从1开始，对应前端数组索引是 maxPartNumber-1
        // 下一个要上传的分片索引是 maxPartNumber
        nextIndex = Math.min(chunks.length, maxPartNumber);
        console.log(`续传起点：已上传 ${check.data.listParts.length} 个分片 [${check.data.listParts.join(',')}]，从第 ${nextIndex + 1} 分片开始续传`);
      } else {
        console.log('没有已上传的分片，从第1分片开始上传');
      }

      // 4. 重新获取预签名URL（必须执行 init）
      console.log('重新初始化上传获取预签名URLs');
      const init = await fileTransferApi.initMultipartUpload({
        originFileName: task.name,
        size: task.size,
        chunkCount: chunks.length,
        chunkSize: 5 * 1024 * 1024,
        md5: task.md5,
        contentType: task.file.type
      });
      
      if (init.code !== 200 || !init.data) {
        throw new Error(init.message || '重新初始化上传失败');
      }
      
      const urls = init.data.urls;
      const uploadId = init.data.uploadId;
      updateUploadFile(uid, {
        urls: urls,
        uploadId: uploadId,
        status: 'uploading',
        error: undefined
      });
      console.log(`成功获取分片上传 URLs: ${urls?.length} 个`);

      // 5. 同步UI到已完成的分片
      if (nextIndex > 0) {
        const progress = Math.round((nextIndex / chunks.length) * 100);
        updateUploadFile(uid, {
          currentChunkIndex: nextIndex,
          progress,
          uploadedSize: nextIndex * 5 * 1024 * 1024
        });
        console.log(`同步 UI 进度到 ${progress}%`);
      }

      // 6. 从断点处继续上传
      console.log(`开始续传分片，从索引 ${nextIndex} 到 ${chunks.length - 1}`);
      for (let i = nextIndex; i < chunks.length; i++) {
        // 检查是否被暂停
        if (pausedUidsRef.current.has(uid)) {
          console.log(`任务 ${uid} 被暂停，停止续传`);
          return;
        }

        const controller = new AbortController();
        uploadControllersRef.current.set(uid, controller);
        
        try {
          console.log(`开始上传第 ${i + 1}/${chunks.length} 分片`);
          const ok = await fileTransferApi.uploadChunk(chunks[i], urls[i], task.file.type, controller.signal);
          if (!ok) throw new Error(`分片上传失败: 第 ${i + 1}/${chunks.length} 片`);
          
          console.log(`第 ${i + 1} 分片上传成功`);
          const uploadedChunks = i + 1;
          const progress = Math.round((uploadedChunks / chunks.length) * 100);
          updateUploadFile(uid, {
            progress,
            currentChunkIndex: uploadedChunks,
            uploadedSize: uploadedChunks * 5 * 1024 * 1024
          });
          console.log(`上传进度：${progress}% (${uploadedChunks}/${chunks.length})`);
        } catch (err: any) {
          if (err?.name === 'AbortError') {
            console.log(`任务 ${uid} 被暂停`);
            return;
          } else {
            throw err;
          }
        } finally {
          uploadControllersRef.current.delete(uid);
        }
      }

      // 7. 检查是否被暂停
      if (pausedUidsRef.current.has(uid)) {
        console.log(`任务 ${uid} 在上传完成后被暂停，不执行合并`);
        updateUploadFile(uid, { status: 'paused' });
        return;
      }

      // 8. 合并前校验：确保所有分片都已上传
      console.log('合并前校验：检查所有分片是否已上传');
      if (chunks.length > 1) {
        const recheck = await fileTransferApi.checkFileByMd5(task.md5);
        const parts = (recheck?.data?.listParts as number[]) || [];
        console.log(`后端返回的分片列表: ${parts.join(', ')}`);
        if (!Array.isArray(parts) || parts.length < chunks.length) {
          throw new Error(`合并条件未达成：需要 ${chunks.length} 个分片，但只上传了 ${parts.length} 个`);
        }
        console.log('合并前校验通过，所有分片已上传');
      }

      // 9. 合并文件
      console.log('开始合并文件');
      const merge = await fileTransferApi.mergeMultipartUpload(task.md5, task.parentId || task.targetParentId);
      
      // 10. 成功判定（参考文件传输页面的宽松判定）
      const mergeSuccess =
        merge.code === 200 ||
        /success|成功/i.test(merge.message || '') ||
        /success|成功/i.test(String((merge as any)?.data || ''));
      
      if (mergeSuccess) {
        // 合并成功，清理所有相关数据
        console.log('合并成功，开始清理');
        
        // 1. 清理 IndexedDB
        try {
          await removeUploadTask(uid);
          await removeUploadTasksByMd5(task.md5);
        } catch (e) {
          console.warn('清理 IndexedDB 失败:', e);
        }
        
        // 2. 清理内存缓存
        try {
          forgetFile(uid);
        } catch (e) {
          console.warn('清理内存缓存失败:', e);
        }
        
        // 3. 从状态中移除任务
        updateUploadFile(uid, { status: 'success', progress: 100 });
        // 延迟移除，确保UI能显示成功状态
        setTimeout(() => {
          removeUploadFile(uid);
        }, 1000);
        
        decTransferCount(1);
        await fetchFilesWithPagination(currentFolder?.id);
        showSuccess('文件上传成功');
        console.log(`任务 ${uid} 恢复上传完成`);
      } else {
        // 兜底：若 check 已有 url 也视为成功
        console.log('合并返回失败，尝试兜底检查');
        const postCheck = await fileTransferApi.checkFileByMd5(task.md5);
        if (postCheck && postCheck.code === 200 && (postCheck.data as any)?.url) {
          console.log('兜底检查成功，文件已存在');
          
          // 同样的清理流程
          try {
            await removeUploadTask(uid);
            await removeUploadTasksByMd5(task.md5);
            forgetFile(uid);
          } catch (e) {
            console.warn('兜底清理失败:', e);
          }
          
          updateUploadFile(uid, { status: 'success', progress: 100 });
          // 延迟移除任务
          setTimeout(() => {
            removeUploadFile(uid);
          }, 1000);
          
          decTransferCount(1);
          await fetchFilesWithPagination(currentFolder?.id);
          showSuccess('文件上传成功');
          console.log(`任务 ${uid} 兜底恢复完成`);
        } else {
          throw new Error(merge.message || '合并文件失败');
        }
      }
      
    } catch (err: any) {
      console.error(`任务 ${uid} 恢复失败:`, err);
      const errorMessage = err?.message || '恢复上传失败';
      updateUploadFile(uid, { 
        status: 'error', 
        error: errorMessage 
      });
      setError(errorMessage);
    }
  }, [uploadFiles, updateUploadFile, removeUploadFile, fetchFilesWithPagination, currentFolder, showSuccess, setError]);

  // 监听上传状态变化，处理暂停和恢复
  useEffect(() => {
    uploadFiles.forEach(file => {
      if (file.status === 'paused') {
        // 任务被暂停，中止当前上传
        const controller = uploadControllersRef.current.get(file.uid);
        if (controller) {
          controller.abort();
          uploadControllersRef.current.delete(file.uid);
        }
        pausedUidsRef.current.add(file.uid);
      } else if (file.status === 'uploading' && pausedUidsRef.current.has(file.uid)) {
        // 任务从暂停恢复，清除暂停标记并开始续传
        pausedUidsRef.current.delete(file.uid);
        console.log(`检测到任务 ${file.uid} 从暂停恢复，开始续传`);
        // 延迟执行以避免状态冲突
        setTimeout(() => resumeUploadTask(file.uid), 0);
      }
    });
  }, [uploadFiles, resumeUploadTask]);
  
  // 注意：我们已经在handleUploadWrapper中实现了上传完成后刷新文件列表的功能

  const handleDownload = useCallback(async (file: FileInfo) => {
    // 暂时使用简化的下载逻辑，后续可以添加到全局传输状态
    try {
      const token = localStorage.getItem('token') || undefined;
      const res = await downloadFileWithProgress(String(file.id), file.filename, () => {}, token);
      if (res.code === 200) {
      showSuccess('文件下载成功');
      } else {
        setError(res.message || '下载失败');
      }
    } catch (e: any) {
      setError(e?.message || '下载失败');
    }
  }, [showSuccess, setError]);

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
              onFilesUpload={files => Array.from(files).forEach(file => handleUploadWrapper(file, currentFolder?.id ?? 0))}
              onFoldersUpload={files => {
                const folderTree = buildFolderTree(files);
                uploadFolderTree(folderTree, currentFolder?.id ?? 0, handleUploadWrapper);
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
             {/* 传输列表现在在顶部导航栏中 */}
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
