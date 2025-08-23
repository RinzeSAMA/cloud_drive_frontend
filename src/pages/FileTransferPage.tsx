import React, { useState, useRef, useEffect } from 'react';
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
  Tooltip,
  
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
import { createFolderWithId } from '../services/fileApi';
import { calculateFileMD5, createFileChunks } from '../services/fileTransferApi';
import NotificationAlert from '../components/NotificationAlert';
import { loadUploadTasks, saveUploadTasks, removeUploadTask, clearCompletedUploadTasks, PersistedUploadTask, removeUploadTasksByMd5 } from '../utils/transferUploadStore';
import { rememberFile, recallFile, forgetFile } from '../utils/uploadMemory';
import { useTransferContext, UploadFileInfo } from '../contexts/TransferContext';

interface FileTransferPageProps {
  parentId?: number;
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
  const { uploadFiles, setUploadFiles } = useTransferContext();
  const [selectedParentId, setSelectedParentId] = useState<number | undefined>(parentId);
  const [showFolderDialog, setShowFolderDialog] = useState(false);
  const [folders, setFolders] = useState<FolderInfo[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);
  const [currentPath, setCurrentPath] = useState<BreadcrumbItem[]>([{ id: 0, name: '根目录', path: '/' }]);
  const [currentParentId, setCurrentParentId] = useState<number>(0);
  const [creating, setCreating] = useState<boolean>(false);
  const [newFolderName, setNewFolderName] = useState<string>('');

  const [notification, setNotification] = useState<{
    open: boolean;
    message: string;
    severity: 'success' | 'error' | 'info' | 'warning';
  }>({ open: false, message: '', severity: 'info' });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const rebindInputRef = useRef<HTMLInputElement>(null);
  const pendingRebindUidRef = useRef<string | null>(null);
  const supportsFSAccess = typeof (window as any).showOpenFilePicker === 'function';

  // FS Access 权限校验
  const verifyPermission = async (handle: any, mode: 'read' | 'readwrite' = 'read'): Promise<boolean> => {
    if (!handle?.queryPermission || !handle?.requestPermission) return true;
    try {
      const opts = { mode } as any;
      const state = await handle.queryPermission(opts);
      if (state === 'granted') return true;
      const req = await handle.requestPermission(opts);
      return req === 'granted';
    } catch {
      return false;
    }
  };
  const uploadControllersRef = useRef<Map<string, AbortController>>(new Map());
  const pausedUidsRef = useRef<Set<string>>(new Set());
  const isStartingRef = useRef<boolean>(false);
  const uploadFilesRef = useRef<UploadFileInfo[]>([]);
  const processingUidsRef = useRef<Set<string>>(new Set());
  // 首次挂载后“快照恢复完成”标记，以及等待恢复的 resume 队列
  const hydratedRef = useRef<boolean>(false);
  const pendingResumeUidsRef = useRef<Set<string>>(new Set());

  // 移除旧的分片上传hook，统一改为本页控制的可中断直传

  // 使用现有的上传进度hook

  // 仅当从“开始上传”触发且需要选择父目录时，选择后自动开始；平时选择父目录不自动开始
  const shouldStartAfterSelectRef = useRef<boolean>(false);
  // 当用户点击了开始但文件仍在准备（MD5/分片）时，准备完成后自动开始
  const pendingStartRef = useRef<boolean>(false);
  const pendingStartTimerRef = useRef<number | null>(null);
  // 用户已经开始过一次上传后，后续新进入 preupload 的文件自动续传
  const autoContinueRef = useRef<boolean>(false);

  // 同步最新的 uploadFiles 到 ref，供定时器等闭包读取
  useEffect(() => {
    uploadFilesRef.current = uploadFiles;
  }, [uploadFiles]);

  // 即时持久化：关键状态变化后立刻落盘，避免切路由时节流未触发
  const persistNow = React.useCallback(() => {
    const toPersist: PersistedUploadTask[] = uploadFilesRef.current
      .filter(f => f.status !== 'success')
      .map(f => ({
      uploadId: (f as any).uploadId,
      uid: f.uid,
      name: f.name,
      size: f.size,
      unitSize: f.unitSize,
      md5: f.md5,
      progress: f.progress,
      chunkCount: f.chunkCount,
      currentChunkIndex: f.currentChunkIndex,
      uploadedSize: f.uploadedSize,
      targetParentId: f.targetParentId ?? selectedParentId,
      parentId: (f as any).parentId,
      relativePath: f.relativePath,
      status: f.status,
      error: f.error,
      updatedAt: Date.now(),
      fileHandle: (f as any).fileHandle,
    }));
    saveUploadTasks(toPersist).catch(() => {});
  }, [selectedParentId]);

  // 启动时：从 IndexedDB 恢复任务快照（无法恢复原始 File 对象，刷新后仅能恢复 UI 和状态）
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const persisted = await loadUploadTasks(1000);
        if (!mounted) return;
        if (persisted.length > 0) {
          const restored: UploadFileInfo[] = persisted.map((p) => ({
            uploadId: (p as any).uploadId,
            uid: p.uid,
            name: p.name,
            size: p.size,
            unitSize: p.unitSize,
            md5: p.md5,
            md5Progress: 100,
            progress: p.progress,
            // 刷新后无法还原 Blob/URLs，因此这些字段置空；如需断点续传，需用户手动重新选择文件
            file: new File([""], p.name),
            chunkCount: p.chunkCount,
            chunkFileList: [],
            urls: [],
            currentChunkIndex: p.currentChunkIndex,
            uploadedSize: p.uploadedSize,
            targetParentId: p.targetParentId,
            parentId: (p as any).parentId,
            relativePath: p.relativePath,
            // 恢复时，正在上传的任务一律置为暂停，避免误继续
            status: p.status === 'uploading' ? 'paused' : p.status,
            error: p.error,
            fileHandle: (p as any).fileHandle,
          }));
          // 恢复时带回选过的 targetParentId，确保合并时有 parentId
          setUploadFiles(restored);
          // 额外清理：如果服务端已存在（已合并），清除对应快照，避免刷新后仍显示
          try {
            const md5List = Array.from(new Set(restored.map(r => r.md5).filter(Boolean)));
            for (const md5 of md5List) {
              try {
                const chk = await fileTransferApi.checkFileByMd5(md5);
                if (chk && chk.code === 200 && (chk.data?.url)) {
                  await removeUploadTasksByMd5(md5);
                  if (!mounted) return;
                  setUploadFiles(prev => prev.filter(f => f.md5 !== md5));
                }
              } catch {}
            }
          } catch {}
        }
      } catch (_) {
        // 忽略
      } finally {
        hydratedRef.current = true;
        if (pendingResumeUidsRef.current.size > 0) {
          const queued = Array.from(pendingResumeUidsRef.current);
          pendingResumeUidsRef.current.clear();
          queued.forEach((id) => setTimeout(() => resumeUploadFile(id), 0));
        }
      }
    })();
    return () => { mounted = false; };
  }, []);

  // 当任务列表变化且已完成初始恢复后，若仍有排队的恢复请求，继续触发
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (pendingResumeUidsRef.current.size === 0) return;
    const queued = Array.from(pendingResumeUidsRef.current);
    pendingResumeUidsRef.current.clear();
    queued.forEach((id) => setTimeout(() => resumeUploadFile(id), 0));
  }, [uploadFiles]);

  // 任务变化：节流写入 IndexedDB（仅轻量字段）
  const saveTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      const toPersist: PersistedUploadTask[] = uploadFiles
        .filter(f => f.status !== 'success')
        .map(f => ({
        uploadId: (f as any).uploadId,
        uid: f.uid,
        name: f.name,
        size: f.size,
        unitSize: f.unitSize,
        md5: f.md5,
        progress: f.progress,
        chunkCount: f.chunkCount,
        currentChunkIndex: f.currentChunkIndex,
        uploadedSize: f.uploadedSize,
        targetParentId: f.targetParentId ?? selectedParentId,
        relativePath: f.relativePath,
        // uploading 刷新后无法自动续传，这里照实持久化，但恢复时会降级为 paused
        status: f.status,
        error: f.error,
        updatedAt: Date.now(),
        fileHandle: (f as any).fileHandle,
      }));
      saveUploadTasks(toPersist).catch(() => {});
    }, 1200);
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [uploadFiles]);

  // 文件准备完成后自动开始（仅在 pendingStartRef 开启时）
  useEffect(() => {
    if (pendingStartRef.current && selectedParentId !== undefined) {
      const hasPreupload = uploadFiles.some(f => f.status === 'preupload');
      const hasUploading = uploadFiles.some(f => f.status === 'uploading');
      if (hasPreupload && !hasUploading) {
        pendingStartRef.current = false;
        if (pendingStartTimerRef.current) {
          window.clearInterval(pendingStartTimerRef.current);
          pendingStartTimerRef.current = null;
        }
        // 使用已选父目录继续开始
        setTimeout(() => startUploadFiles(), 0);
      }
    }
  }, [uploadFiles, selectedParentId]);

  // 当已经开始过上传后，新的 preupload 文件出现则自动继续（避免需要点第二次）
  useEffect(() => {
    if (!autoContinueRef.current) return;
    if (selectedParentId === undefined) return;
    const hasPreupload = uploadFiles.some(f => f.status === 'preupload');
    const hasUploading = uploadFiles.some(f => f.status === 'uploading');
    if (hasPreupload && !hasUploading) {
      setTimeout(() => startUploadFiles(), 0);
    }
  }, [uploadFiles, selectedParentId]);

  // 监听状态变化：当任务状态发生变化时，同步处理
  useEffect(() => {
    if (!hydratedRef.current) return;
    
    uploadFiles.forEach(file => {
      if (file.status === 'uploading' && file.__started__) {
        // 检查是否是从暂停状态恢复的
        const wasPaused = pausedUidsRef.current.has(file.uid);
        if (wasPaused) {
          pausedUidsRef.current.delete(file.uid);
          // 触发恢复逻辑
          setTimeout(() => resumeUploadFile(file.uid), 0);
        }
      } else if (file.status === 'paused') {
        // 检查是否是从上传中状态暂停的
        if (!pausedUidsRef.current.has(file.uid)) {
          pausedUidsRef.current.add(file.uid);
          // 中止当前上传
          const controller = uploadControllersRef.current.get(file.uid);
          if (controller) {
            controller.abort();
            uploadControllersRef.current.delete(file.uid);
          }
          console.log(`任务 ${file.uid} 被顶部导航栏暂停`);
        }
      }
    });
  }, [uploadFiles]);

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
  // 选择上传目标文件夹（仅设置 parentId）
  const openFolderDialog = () => {
    setCurrentPath([{ id: 0, name: '根目录', path: '/' }]);
    setCurrentParentId(0);
    fetchFolders(0);
    setShowFolderDialog(true);
  };

  // 使用 File System Access 选择多个文件
  const pickFilesWithFSAccess = async () => {
    try {
      if (!supportsFSAccess) {
        fileInputRef.current?.click();
        return;
      }
      const handles: any[] = await (window as any).showOpenFilePicker({ multiple: true });
      const files: File[] = [];
      for (const h of handles) {
        const ok = await verifyPermission(h, 'read');
        if (!ok) continue;
        const f = await h.getFile();
        (f as any).__handle__ = h;
        files.push(f);
      }
      // 异步加入任务，先弹出父文件夹选择，避免等待 MD5/分片造成“无反应”错觉
      Promise.resolve().then(() => selectFile(files)).catch((e) => { console.error('selectFile(files) error:', e); });
      setTimeout(() => openFolderDialog(), 0);
      // 将句柄写入对应任务（按 name|size|lastModified 匹配）
      setUploadFiles(prev => prev.map(p => {
        const matched = files.find(ff => ff.name === p.name && ff.size === p.size && (ff as any).lastModified === p.file.lastModified);
        if (matched && (matched as any).__handle__) {
          return { ...p, fileHandle: (matched as any).__handle__ };
        }
        return p;
      }));
      setTimeout(persistNow, 0);
    } catch (err) {
      console.error('选择文件失败:', err);
      setNotification({ open: true, message: '选择文件失败', severity: 'error' });
    }
  };

  // 使用 File System Access 选择目录上传
  const pickDirectoryWithFSAccess = async () => {
    try {
      if (!supportsFSAccess) {
        folderInputRef.current?.click();
        return;
      }
      const dirHandle: any = await (window as any).showDirectoryPicker();
      const ok = await verifyPermission(dirHandle, 'read');
      if (!ok) {
        setNotification({ open: true, message: '未授予读取权限', severity: 'warning' });
        return;
      }
      const rootName = (dirHandle && typeof dirHandle.name === 'string') ? dirHandle.name : '';
      // 遍历目录
      const fileEntries: { handle: any; file: File; relativePath: string }[] = [];
      const walk = async (handle: any, prefix: string = '') => {
        for await (const [name, entry] of handle.entries()) {
          if (entry.kind === 'file') {
            const fh = entry;
            const granted = await verifyPermission(fh, 'read');
            if (!granted) continue;
            const f = await fh.getFile();
            (f as any).__handle__ = fh;
            fileEntries.push({ handle: fh, file: f, relativePath: `${prefix}${name}` });
          } else if (entry.kind === 'directory') {
            await walk(entry, `${prefix}${name}/`);
          }
        }
      };
      // 为了在后端创建同名根目录，需要把所选目录名作为相对路径的首段
      await walk(dirHandle, rootName ? `${rootName}/` : '');
      if (fileEntries.length === 0) {
        setNotification({ open: true, message: '所选文件夹为空或无读取权限', severity: 'warning' });
        return;
      }
      // 直接传递文件数组给 selectFile，并附带自定义相对路径字段
      const pickedFiles: File[] = [];
      for (const fe of fileEntries) {
        const originalFile = fe.file as File;
        (originalFile as any).__relativePath = fe.relativePath;
        (originalFile as any).__handle__ = fe.handle;
        pickedFiles.push(originalFile);
      }
      // 异步加入任务，先弹出父文件夹选择
      Promise.resolve().then(() => selectFile(pickedFiles)).catch((e) => { console.error('selectFile(pickedFiles) error:', e); });
      // 回填句柄到任务
      setUploadFiles(prev => prev.map(p => {
        const match = fileEntries.find(fe => fe.file.name === p.name && fe.file.size === p.size && fe.file.lastModified === p.file.lastModified && p.relativePath === fe.relativePath);
        if (match) return { ...p, fileHandle: match.handle };
        return p;
      }));
      setTimeout(() => openFolderDialog(), 0);
      setTimeout(persistNow, 0);
    } catch (err) {
      console.error('选择文件夹失败:', err);
      setNotification({ open: true, message: '选择文件夹失败', severity: 'error' });
    }
  };

  // 选择文件夹
  const selectFolder = (folderId: number) => {
    setSelectedParentId(folderId);
    // 将当前选择的父目录写入所有待上传任务的 targetParentId，便于刷新/恢复后合并
    setUploadFiles(prev => prev.map(f => (
      f.status === 'preupload' || f.status === 'uploading' || f.status === 'paused'
        ? { ...f, targetParentId: folderId }
        : f
    )));
    setShowFolderDialog(false);
    // 选择父文件夹后立即开始上传
    setTimeout(() => startUploadFiles(folderId), 0);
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

  // 选择文件（单文件/多文件），加入任务并计算MD5
  const selectFile = async (files: FileList | File[]) => {
    const fileArray: File[] = Array.from(files as any as ArrayLike<File>);
    const newUploadFiles: UploadFileInfo[] = [];

    for (const file of fileArray) {
      const chunkCount = Math.ceil(file.size / CHUNK_SIZE);
      // 生成稳定且唯一的 uid，避免 key 冲突
      const uid = typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? (crypto as any).randomUUID()
        : `${file.name}_${file.size}_${file.lastModified}_${performance.now()}_${Math.random()}`;

      const uploadFile: UploadFileInfo = {
        uid,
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
        relativePath: (file as any).__relativePath || (file as any).webkitRelativePath || undefined,
      };

      newUploadFiles.push(uploadFile);
    }

    // 去重：同名且同 size、同 lastModified、同 relativePath 的文件不重复加入
    setUploadFiles(prev => {
      const existing = new Set(
        prev.map(p => `${p.name}|${p.size}|${p.file.lastModified}|${p.relativePath || ''}`)
      );
      const dedupNew = newUploadFiles.filter(n => !existing.has(`${n.name}|${n.size}|${n.file.lastModified}|${n.relativePath || ''}`));
      return [...prev, ...dedupNew];
    });
    // 立即持久化新任务
    setTimeout(persistNow, 0);

    // 异步计算MD5和分片
    for (let i = 0; i < newUploadFiles.length; i++) {
      const uploadFile = newUploadFiles[i];

      try {
        // 计算MD5
        const md5 = await calculateMD5(uploadFile.file);
        
        // 分片文件
        const chunks = await cutFile(uploadFile.file);
        const chunkFileList = chunks.map(chunk => chunk.blob);

        setUploadFiles(prev => prev.map(f => f.uid === uploadFile.uid ? {
          ...f,
          md5,
          chunkFileList,
          currentChunkIndex: 0,
          status: 'preupload',
          error: undefined,
        } : f));
        // 记住原始 File（跨路由切换不刷新的情况下可用于恢复）
        try { rememberFile(uploadFile.uid, uploadFile.file); } catch {}
        setTimeout(persistNow, 0);

        // 如果支持 File System Access，稳定方式是用 showOpenFilePicker 获取句柄；
        // 通过 FileList 直接拿句柄并不通用，这里不再尝试，后续可在专用入口提供“记住文件访问权限”。
        // （此处保留占位注释，避免语法错误）
      } catch (error) {
        console.error('处理文件失败:', error);
        setUploadFiles(prev => prev.map(f => f.uid === uploadFile.uid ? {
          ...f,
          status: 'error',
          error: '文件处理失败',
        } : f));
        setTimeout(persistNow, 0);
      }
    }
  };

  // 开始上传（可显式指定父目录，避免选择弹窗后还需再次点击）
  const startUploadFiles = async (overrideParentId?: number) => {
    // 标记：已开始过上传，后续有新就绪文件应自动续传
    autoContinueRef.current = true;
    // 防重入：避免并发多次启动导致重复
    if (isStartingRef.current) return;
    isStartingRef.current = true;
    try {
    // 检查是否选择了文件夹
    const baseParentId = overrideParentId ?? selectedParentId;
    if (baseParentId === undefined) {
      setNotification({
        open: true,
        message: '请先选择要上传到的文件夹',
        severity: 'warning'
      });
      // 标记：选择完父目录后应自动开始
      shouldStartAfterSelectRef.current = true;
      openFolderDialog();
      return;
    }

    // 仅挑选尚未处理过的文件
    const preuploadFiles = uploadFiles
      .filter(file => file.status === 'preupload' && !file.__started__)
      .map(f => ({ ...f }));
    if (preuploadFiles.length === 0) {
      // 标记待开始，待文件准备完成后自动继续
      pendingStartRef.current = true;
      setNotification({ open: true, message: '文件准备中，完成后将自动开始上传…', severity: 'info' });
      // 兜底轮询：避免偶发未触发的场景
      if (!pendingStartTimerRef.current) {
        pendingStartTimerRef.current = window.setInterval(() => {
          const current = uploadFilesRef.current;
          const hasPre = current.some(f => f.status === 'preupload');
          const hasUp = current.some(f => f.status === 'uploading');
          if (pendingStartRef.current && selectedParentId !== undefined && hasPre && !hasUp) {
            pendingStartRef.current = false;
            if (pendingStartTimerRef.current) {
              window.clearInterval(pendingStartTimerRef.current);
              pendingStartTimerRef.current = null;
            }
            startUploadFiles();
          }
        }, 500);
      }
      return;
    }
    // 缓存已创建的子文件夹，避免重复创建：key = `${baseParentId}|${path}`
    const folderIdCache = new Map<string, number>();

    // 解析本地根目录名：取所有文件 relativePath 的首段，必须一致才能作为根；否则不创建根目录
    const splitPath = (p: string) => p.split(/[\\/]+/).filter(Boolean);
    const relFirstSegments = preuploadFiles
      .map(f => f.relativePath ? splitPath(f.relativePath)[0] : undefined)
      .filter(Boolean) as string[];
    const allSameRoot = relFirstSegments.length > 0 && relFirstSegments.every(seg => seg === relFirstSegments[0]);
    const rootFolderName = allSameRoot ? relFirstSegments[0] : undefined;

    // 工具：在 parentId 下查找已存在的子文件夹名
    const findChildFolderId = async (parentId: number, name: string): Promise<number | undefined> => {
      try {
        const token = localStorage.getItem('token');
        const resp = await fetch(`/api/files?parentId=${parentId}&page=1&size=100`, {
          headers: { 'Authorization': token || '' }
        });
        if (!resp.ok) return undefined;
        const json = await resp.json();
        const list = json?.data?.files || [];
        const found = list.find((it: any) => it?.isFolder && it?.filename === name);
        return found ? parseInt(found.id) : undefined;
      } catch {
        return undefined;
      }
    };

    // 通用：根据名称确保在指定 parentId 下存在文件夹，返回其 id
    const ensureFolderIdByName = async (parentIdNum: number, name: string): Promise<number> => {
      // 1) 先查
      const existed = await findChildFolderId(parentIdNum, name);
      if (typeof existed === 'number') return existed;
      // 2) 创建
      const res = await createFolderWithId(name, parentIdNum);
      if (res && res.code === 200) {
        const d = res.data;
        if (typeof d === 'number') return d;
        if (typeof d === 'string' && /^\d+$/.test(d)) return parseInt(d);
        if (d && (typeof d.id === 'number' || (typeof d.id === 'string' && /^\d+$/.test(d.id)))) {
          return typeof d.id === 'number' ? d.id : parseInt(d.id);
        }
        // 3) 返回结构不可用，回查列表
        const recheck = await findChildFolderId(parentIdNum, name);
        if (typeof recheck === 'number') return recheck;
      }
      throw new Error(`创建文件夹失败: ${name}`);
    };

    // 准备根目录ID（如果存在根文件夹名）
    let rootFolderId: number | undefined = undefined;
    if (rootFolderName) {
      const cacheKey = `${baseParentId}|${rootFolderName}`;
      if (folderIdCache.has(cacheKey)) {
        rootFolderId = folderIdCache.get(cacheKey);
      } else {
        rootFolderId = await ensureFolderIdByName(baseParentId, rootFolderName);
        folderIdCache.set(cacheKey, rootFolderId!);
      }
    }

    // 先根据所有文件的 relativePath 扫描并在后端批量创建所需层级，给每个文件写入最终 parentId
    const splitPathLocal = (p: string) => p.split(/[\\/]+/).filter(Boolean);
    // 基础父目录
    const baseId = baseParentId as number;
    if (rootFolderName) {
      const cacheKey = `${baseId}|${rootFolderName}`;
      if (!folderIdCache.has(cacheKey)) {
        let exist = await findChildFolderId(baseId, rootFolderName);
        if (!exist) {
          const res = await createFolderWithId(rootFolderName, baseId);
          if (res && res.code === 200 && typeof res.data === 'number') exist = res.data;
          else throw new Error(res?.message || '创建根文件夹失败');
        }
        folderIdCache.set(cacheKey, exist!);
      }
    }
    // 为每个文件确定最终 parentId
    for (const f of preuploadFiles) {
      let parent = rootFolderName ? folderIdCache.get(`${baseId}|${rootFolderName}`)! : baseId;
      const rel = f.relativePath;
      if (rel) {
        const parts = splitPathLocal(rel);
        // 若有统一根名，且相对路径以该根开头，则跳过首段；否则按原样处理
        const startIndex = (rootFolderName && parts[0] === rootFolderName) ? 1 : 0;
        if (parts.length - startIndex > 1) {
          const subDirs = parts.slice(startIndex, parts.length - 1);
          let built = '';
          for (const seg of subDirs) {
            built = built ? `${built}/${seg}` : seg;
            const key = `${parent}|${built}`;
            if (folderIdCache.has(key)) {
              parent = folderIdCache.get(key)!;
            } else {
              const childId = await ensureFolderIdByName(parent, seg);
              parent = childId;
              folderIdCache.set(key, parent);
            }
          }
        }
      }
      // 写入每个文件的最终 parentId，并同步 targetParentId 为该最终目录，确保合并准确
      setUploadFiles(prev => prev.map(x => x.uid === f.uid ? { ...x, parentId: parent, targetParentId: parent } : x));
    }

    for (const uploadFile of preuploadFiles) {
      if (processingUidsRef.current.has(uploadFile.uid)) continue;
      processingUidsRef.current.add(uploadFile.uid);
      // 标记该任务已开始，避免重复启动
      setUploadFiles(prev => prev.map(f => f.uid === uploadFile.uid ? { ...f, __started__: true } : f));
      setTimeout(persistNow, 0);
      try {
        // 检查文件是否已上传（兼容后端重复记录异常）
        let checkResult: any;
        try {
          checkResult = await fileTransferApi.checkFileByMd5(uploadFile.md5);
        } catch (e: any) {
          checkResult = { code: 500, message: e?.message || 'check failed', data: null };
        }
        if (checkResult.code === 200 && checkResult.data?.url) {
          // 文件已存在，秒传成功
          // 先清除持久化，再更新内存，避免节流写入窗口把成功任务写回
          await removeUploadTask(uploadFile.uid);
          await removeUploadTasksByMd5(uploadFile.md5);
          setUploadFiles(prev => prev.map(file => file.uid === uploadFile.uid
            ? { ...file, status: 'success' as const, progress: 100, uploadedSize: uploadFile.size }
            : file
          ));
          setTimeout(persistNow, 0);
          continue;
        } else if (checkResult.code !== 200 && /TooManyResults|found:\s*\d+/i.test(checkResult.message || '')) {
          // 后端因重复记录导致查询异常，视为已存在
          await removeUploadTask(uploadFile.uid);
          await removeUploadTasksByMd5(uploadFile.md5);
          setUploadFiles(prev => prev.map(file => file.uid === uploadFile.uid
            ? { ...file, status: 'success' as const, progress: 100, uploadedSize: uploadFile.size }
            : file
          ));
          setTimeout(persistNow, 0);
          continue;
        }

        // 初始化分片上传（获取本次会话的预签名URL）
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
        let urls = (initResult.data && (initResult.data as any).urls) ? (initResult.data as any).urls : [];
        const uploadId = (initResult.data && (initResult.data as any).uploadId) ? (initResult.data as any).uploadId : undefined;
        // 容错：若返回的URL数量不足，尝试重新初始化一次
        if (urls.length < uploadFile.chunkFileList.length) {
          const retryInit = await fileTransferApi.initMultipartUpload({
            originFileName: uploadFile.name,
            size: uploadFile.size,
            chunkCount: uploadFile.chunkCount,
            chunkSize: CHUNK_SIZE,
            md5: uploadFile.md5,
            contentType: uploadFile.file.type
          });
          if (retryInit.code === 200 && retryInit.data?.urls?.length) {
            urls = retryInit.data.urls;
          }
        }
        if (urls.length < uploadFile.chunkFileList.length) {
          throw new Error('上传地址不足，请重试');
        }
        setUploadFiles(prev => prev.map(file => file.uid === uploadFile.uid ? { ...file, status: 'uploading' as const, urls, uploadId, error: undefined } : file));
        setTimeout(persistNow, 0);

        // 依据后端 check 结果确定“下一个应上传的分片”
        let nextIndex = 0;
        try {
          if (checkResult?.data?.listParts && Array.isArray(checkResult.data.listParts) && checkResult.data.listParts.length > 0) {
            const maxPartNumber = Math.max(...checkResult.data.listParts);
            // 假设后端 partNumber 从1开始，则下一个part是 max+1，对应0基索引是 max
            nextIndex = Math.min(uploadFile.chunkFileList.length, Math.max(0, (maxPartNumber || 0)));
          }
        } catch {}
        // 同步本地进度显示
        if (nextIndex > 0) {
          const safeUploaded = Math.min(nextIndex * CHUNK_SIZE, uploadFile.size);
          setUploadFiles(prev => prev.map(file => file.uid === uploadFile.uid ? { ...file, currentChunkIndex: nextIndex, progress: Math.round((nextIndex / uploadFile.chunkFileList.length) * 100), uploadedSize: safeUploaded } : file));
        }

        // 上传分片（可暂停）
        for (let i = nextIndex; i < uploadFile.chunkFileList.length; i++) {
          // 若已请求暂停，退出循环
          if (pausedUidsRef.current.has(uploadFile.uid)) {
            break;
          }
          // 若被标记为暂停/错误，停止继续
          const current = uploadFilesRef.current.find(f => f.uid === uploadFile.uid);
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
              setTimeout(persistNow, 0);
              break;
            } else {
              // 其他错误才抛出
              throw err;
            }
          } finally {
            uploadControllersRef.current.delete(uploadFile.uid);
          }

        const uploadedCount = i + 1;
        const progress = Math.round((uploadedCount / uploadFile.chunkFileList.length) * 100);
        const safeUploaded = Math.min(uploadedCount * CHUNK_SIZE, uploadFile.size);
        setUploadFiles(prev => prev.map(file => file.uid === uploadFile.uid ? { ...file, progress, uploadedSize: safeUploaded, currentChunkIndex: uploadedCount } : file));
        }
        
        // 合并分片（给后端一点时间完成落盘）
        const wasPaused = pausedUidsRef.current.has(uploadFile.uid);
        await new Promise(r => setTimeout(r, 200));
        // 合并前再次向后端确认：
        // 1) 如已存在（code===200 且有 url），直接标记成功并清理
        const preMergeCheck = await fileTransferApi.checkFileByMd5(uploadFile.md5);
        if (preMergeCheck && preMergeCheck.code === 200 && (preMergeCheck.data as any)?.url) {
          pausedUidsRef.current.delete(uploadFile.uid);
          setUploadFiles(prev => prev.map(file => file.uid === uploadFile.uid ? { ...file, status: 'success' as const, progress: 100, uploadedSize: uploadFile.size, error: undefined } : file));
          try { forgetFile(uploadFile.uid); } catch {}
          Promise.resolve().then(() => removeUploadTask(uploadFile.uid)).catch(() => {});
          Promise.resolve().then(() => removeUploadTasksByMd5(uploadFile.md5)).catch(() => {});
          setTimeout(persistNow, 0);
          continue;
        }
        // 2) 多分片场景校验 parts；单分片直接合并
        const isSinglePart = uploadFile.chunkFileList.length === 1;
        if (!isSinglePart) {
          const parts = (preMergeCheck?.data?.listParts as number[]) || [];
          if (!Array.isArray(parts) || parts.length < uploadFile.chunkFileList.length) {
            // 若用户暂停了，则不要抛错，保持暂停等待下一次恢复
            if (wasPaused) {
              setUploadFiles(prev => prev.map(file => file.uid === uploadFile.uid ? { ...file, status: 'paused' as const } : file));
              setTimeout(persistNow, 0);
              continue;
            }
            throw new Error('合并条件未达成：仍有分片未上传');
          }
        }
        const latestForMerge = uploadFilesRef.current.find(f => f.uid === uploadFile.uid);
        const mergeParentId = latestForMerge && (latestForMerge.parentId ?? latestForMerge.targetParentId) !== undefined
          ? (latestForMerge.parentId ?? latestForMerge.targetParentId)
          : baseId;
        const mergeResult = await fileTransferApi.mergeMultipartUpload(uploadFile.md5, mergeParentId as number);
        // 成功判定更宽松：code===200 或 message/data 包含“成功”或“success”，否则再通过 check 兜底
        const mergeSuccess =
          mergeResult.code === 200 ||
          /success|成功/i.test(mergeResult.message || '') ||
          /success|成功/i.test(String((mergeResult as any)?.data || ''));
        if (mergeSuccess) {
          // 先清除持久化，再更新内存，避免节流写入窗口把成功任务写回
          await removeUploadTask(uploadFile.uid);
          await removeUploadTasksByMd5(uploadFile.md5);
          pausedUidsRef.current.delete(uploadFile.uid);
          setUploadFiles(prev => 
            prev.map(file => 
              file.uid === uploadFile.uid 
                ? { ...file, status: 'success' as const, progress: 100, uploadedSize: uploadFile.size, error: undefined }
                : file
            )
          );
          setTimeout(persistNow, 0);
        } else {
          // 兜底：若 check 已有 url 也视为成功
          const postCheck = await fileTransferApi.checkFileByMd5(uploadFile.md5);
          if (postCheck && postCheck.code === 200 && (postCheck.data as any)?.url) {
            pausedUidsRef.current.delete(uploadFile.uid);
            await removeUploadTask(uploadFile.uid);
            await removeUploadTasksByMd5(uploadFile.md5);
            setUploadFiles(prev => prev.map(file => file.uid === uploadFile.uid ? { ...file, status: 'success' as const, progress: 100, uploadedSize: uploadFile.size, error: undefined } : file));
            setTimeout(persistNow, 0);
          } else {
            throw new Error(mergeResult.message || '合并文件失败');
          }
        }
        // 最终保险：不管上面哪个分支，确认服务端已存在则标记成功
        try {
          const ensure = await fileTransferApi.checkFileByMd5(uploadFile.md5);
          if (ensure && ensure.code === 200 && (ensure.data as any)?.url) {
            pausedUidsRef.current.delete(uploadFile.uid);
            await removeUploadTask(uploadFile.uid);
            await removeUploadTasksByMd5(uploadFile.md5);
            setUploadFiles(prev => prev.map(file => file.uid === uploadFile.uid ? { ...file, status: 'success' as const, progress: 100, uploadedSize: uploadFile.size, error: undefined } : file));
            setTimeout(persistNow, 0);
          }
        } catch {}
        
      } catch (error) {
        console.error('上传失败:', error);
        setUploadFiles(prev => 
          prev.map(file => 
            file.uid === uploadFile.uid 
              ? { ...file, status: 'error' as const, error: error instanceof Error ? error.message : '上传失败' }
              : file
          )
        );
        setTimeout(persistNow, 0);
      } finally {
        processingUidsRef.current.delete(uploadFile.uid);
      }
    }
    } finally {
      isStartingRef.current = false;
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
      setTimeout(persistNow, 0);
    }
  };

  // 恢复上传
  const resumeUploadFile = async (uid: string) => {
    // 首屏恢复未完成则排队
    if (!hydratedRef.current) {
      pendingResumeUidsRef.current.add(uid);
      return;
    }
    const uploadFile = uploadFiles.find(file => file.uid === uid);
    if (!uploadFile) {
      pendingResumeUidsRef.current.add(uid);
      return;
    }
    if (uploadFile) {
      // 若页面刷新后丢了 File，但有 FS 句柄，则静默恢复（Edge 需用户授权）
      // 先尝试内存缓存（不刷新情况下）
      const cached = recallFile(uid);
      if (cached && (!uploadFile.file || uploadFile.file.size === 0)) {
        const chunks = createFileChunks(cached, CHUNK_SIZE);
        setUploadFiles(prev => prev.map(x => x.uid === uid ? { ...x, file: cached, chunkFileList: chunks, chunkCount: chunks.length } : x));
        setTimeout(persistNow, 0);
        // 重新进入恢复流程，避免使用旧的闭包状态导致误判
        setTimeout(() => resumeUploadFile(uid), 0);
        return;
      }
      // 若页面刷新后丢了 File，但有 FS 句柄，则静默恢复（Edge 需用户授权）
      if (((!uploadFile.chunkFileList || uploadFile.chunkFileList.length === 0) || !uploadFile.file || uploadFile.file.size === 0) && uploadFile.fileHandle) {
        try {
          const ok = await verifyPermission(uploadFile.fileHandle, 'read');
          if (ok) {
            const f = await uploadFile.fileHandle.getFile();
            const chunks = createFileChunks(f, CHUNK_SIZE);
            setUploadFiles(prev => prev.map(x => x.uid === uid ? { ...x, file: f, chunkFileList: chunks, chunkCount: chunks.length } : x));
            setTimeout(persistNow, 0);
            try { rememberFile(uid, f); } catch {}
            // 重新进入恢复流程，避免后续错误触发回退选择
            setTimeout(() => resumeUploadFile(uid), 0);
            return;
          }
        } catch {}
      }
      // 若本地没有可用的 File/分片信息，需要用户重新选择同一文件以恢复断点续传
      if (!uploadFile.chunkFileList || uploadFile.chunkFileList.length === 0 || !uploadFile.file || uploadFile.file.size === 0) {
        // 再次用已保存的句柄静默尝试一次（避免偶发权限判定时序问题），否则保持暂停但不提示
        if (uploadFile.fileHandle) {
          try {
            const ok2 = await verifyPermission(uploadFile.fileHandle, 'read');
            if (ok2) {
              const f2 = await uploadFile.fileHandle.getFile();
              const ch2 = createFileChunks(f2, CHUNK_SIZE);
              setUploadFiles(prev => prev.map(x => x.uid === uid ? { ...x, file: f2, chunkFileList: ch2, chunkCount: ch2.length } : x));
              setTimeout(persistNow, 0);
              setTimeout(() => resumeUploadFile(uid), 0);
              return;
            }
          } catch {}
        }
        // 静默失败，维持暂停即可
        setUploadFiles(prev => prev.map(f => f.uid === uid ? { ...f, status: 'paused' as const } : f));
        setTimeout(persistNow, 0);
        return;
      }
      pausedUidsRef.current.delete(uid);
      // 继续后续分片
      setUploadFiles(prev => prev.map(file => file.uid === uid ? { ...file, status: 'uploading' as const, error: undefined } : file));
      setTimeout(persistNow, 0);
      // 根据后端 check 决定从哪个分片续传；若已存在（DB有记录），直接清理并移除
      const check = await fileTransferApi.checkFileByMd5(uploadFile.md5);
      if (check && check.code === 200 && (check.data as any)?.url) {
        // 文件已存在，立即清理并移除
        await removeUploadTask(uploadFile.uid);
        await removeUploadTasksByMd5(uploadFile.md5);
        setUploadFiles(prev => prev.filter(file => file.uid !== uid));
        try { forgetFile(uid); } catch {}
        setTimeout(persistNow, 0);
        return;
      }
      let nextIndex = 0;
      if (check?.data?.listParts && Array.isArray(check.data.listParts) && check.data.listParts.length > 0) {
        const maxPartNumber = Math.max(...check.data.listParts);
        nextIndex = Math.min(uploadFile.chunkFileList.length, Math.max(0, (maxPartNumber || 0)));
      }
      // 如无 URLs 或数量不足，重新 init 以获得预签名URL（仅获取URL，续传起点由 check 决定）
      let urls = uploadFile.urls;
      if (!urls || urls.length < uploadFile.chunkFileList.length) {
        const initResult = await fileTransferApi.initMultipartUpload({
          originFileName: uploadFile.name,
          size: uploadFile.size,
          chunkCount: uploadFile.chunkCount,
          chunkSize: CHUNK_SIZE,
          md5: uploadFile.md5,
          contentType: uploadFile.file.type
        });
        urls = (initResult.data && (initResult.data as any).urls) ? (initResult.data as any).urls : [];
        const uploadId = (initResult.data && (initResult.data as any).uploadId) ? (initResult.data as any).uploadId : undefined;
        setUploadFiles(prev => prev.map(file => file.uid === uid ? { ...file, urls, uploadId } : file));
        setTimeout(persistNow, 0);
      }

      // 同步 UI 到后端已完成的分片
      if (nextIndex > 0) {
        setUploadFiles(prev => prev.map(file => file.uid === uid ? { ...file, currentChunkIndex: nextIndex, progress: Math.round((nextIndex / uploadFile.chunkFileList.length) * 100), uploadedSize: Math.min(nextIndex * CHUNK_SIZE, uploadFile.size) } : file));
      }

      for (let i = nextIndex; i < uploadFile.chunkFileList.length; i++) {
        if (pausedUidsRef.current.has(uid)) break;

        const controller = new AbortController();
        uploadControllersRef.current.set(uid, controller);
        try {
          const ok = await fileTransferApi.uploadChunk(
            uploadFile.chunkFileList[i],
            (urls as string[])[i],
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

      // 分片全部完成：若此时被外部标记为暂停，也尝试“已存在”快速路径；否则正常合并
      if (pausedUidsRef.current.has(uid)) {
        try {
          const ensure = await fileTransferApi.checkFileByMd5(uploadFile.md5);
          if (ensure && ensure.code === 200 && (ensure.data as any)?.url) {
            // 文件已存在，立即清理并移除
            pausedUidsRef.current.delete(uid);
            await removeUploadTask(uploadFile.uid);
            await removeUploadTasksByMd5(uploadFile.md5);
            setUploadFiles(prev => prev.filter(file => file.uid !== uid));
            try { forgetFile(uid); } catch {}
            setTimeout(persistNow, 0);
            return;
          }
        } catch {}
        // 若确实未合并成功，维持暂停，等待用户再次恢复
        setUploadFiles(prev => prev.map(file => file.uid === uid ? { ...file, status: 'paused' as const } : file));
        setTimeout(persistNow, 0);
        return;
      }
      // 未暂停，触发合并
      if (!pausedUidsRef.current.has(uid)) {
        try {
          // 合并前校验：多分片场景需要向后端确认；单分片直接合并
          const latest = uploadFilesRef.current.find(f => f.uid === uid);
          const totalChunks = latest && latest.chunkFileList ? latest.chunkFileList.length : uploadFile.chunkFileList.length;
          if (totalChunks > 1) {
            const recheck = await fileTransferApi.checkFileByMd5(uploadFile.md5);
            const parts = (recheck?.data?.listParts as number[]) || [];
            if (!Array.isArray(parts) || parts.length < totalChunks) {
              throw new Error('合并条件未达成：仍有分片未上传');
            }
          }
          const mergeParentId = latest && (latest.parentId ?? latest.targetParentId) !== undefined
            ? (latest.parentId ?? latest.targetParentId)
            : selectedParentId;
          const mergeResult = await fileTransferApi.mergeMultipartUpload(uploadFile.md5, mergeParentId);
          if (mergeResult.code === 200 || /success|成功/i.test(mergeResult.message || '')) {
            // 合并成功，立即清理并移除
            pausedUidsRef.current.delete(uid);
            await removeUploadTask(uploadFile.uid);
            await removeUploadTasksByMd5(uploadFile.md5);
            setUploadFiles(prev => prev.filter(file => file.uid !== uid));
            try { forgetFile(uid); } catch {}
            setTimeout(persistNow, 0);
          } else {
            throw new Error(mergeResult.message || '合并文件失败');
          }
        } catch (error) {
          setUploadFiles(prev => prev.map(file => file.uid === uid ? { ...file, status: 'error' as const, error: error instanceof Error ? error.message : '合并失败' } : file));
          setTimeout(persistNow, 0);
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
      // 同步删除持久化
      Promise.resolve().then(() => removeUploadTask(uid)).catch(() => {});
    }
  };

  // 清空已完成的上传
  const clearCompletedUploads = () => {
    setUploadFiles(prev => prev.filter(file => file.status !== 'success'));
    // 清理已完成的持久化记录
    Promise.resolve().then(() => clearCompletedUploadTasks()).catch(() => {});
    setTimeout(persistNow, 0);
  };

  // 组件卸载或切路由时，做一次即时持久化
  useEffect(() => {
    return () => {
      try { persistNow(); } catch (_) {}
    };
  }, [persistNow]);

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
              onClick={() => pickDirectoryWithFSAccess()}
              sx={{ borderRadius: 1 }}
            >
              选择文件夹
            </Button>
            <Button
              variant="outlined"
              startIcon={<FileUploadIcon />}
              onClick={() => pickFilesWithFSAccess()}
              sx={{ borderRadius: 1 }}
            >
              选择文件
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
              // 统一在选择文件后弹出父文件夹选择
              setTimeout(() => openFolderDialog(), 0);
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
              // 文件夹上传：将目录中的所有文件加入任务，保留 relativePath
              selectFile(e.target.files);
              // 每次选择文件夹都需要重新选择目标父文件夹
              setTimeout(() => openFolderDialog(), 0);
            }
            e.target.value = '';
          }}
        />
        {/* 断点恢复时重新绑定文件的隐藏 input */}
        <input
          ref={rebindInputRef}
          type="file"
          style={{ display: 'none' }}
          onChange={async e => {
            const uid = pendingRebindUidRef.current;
            const file = e.target.files && e.target.files[0];
            e.target.value = '';
            pendingRebindUidRef.current = null;
            if (!uid || !file) return;
            // 重新切分分片并校验文件一致性（md5 不重算以节约时间，依赖后端 check 校验分片）
            const chunks = createFileChunks(file, CHUNK_SIZE);
            setUploadFiles(prev => prev.map(f => f.uid === uid ? {
              ...f,
              file,
              chunkFileList: chunks,
              chunkCount: chunks.length,
              // 保留 md5、currentChunkIndex、uploadedSize 由 check 决定下一步
            } : f));
            // 绑定完成后，直接调用恢复流程
            setTimeout(() => resumeUploadFile(uid), 0);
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
              {Array.from(new Map(uploadFiles.map(f => [f.uid, f])).values()).map((file, index, arr) => {
                const statusConfig = getStatusConfig(file.status);
                const progress = getFileProgress(file.uid);
                
                return (
                  <React.Fragment key={file.uid}>
                    <ListItem
                      key={file.uid}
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
                    
                    {index < arr.length - 1 && <Divider />}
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
              <Box sx={{ ml: 'auto' }}>
                <Button size="small" variant="outlined" onClick={() => { setCreating(true); setNewFolderName(''); }}>新建文件夹</Button>
              </Box>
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
                {creating && (
                  <ListItem sx={{ mb: 1 }}>
                    <ListItemIcon>
                      <FolderIcon color="primary" />
                    </ListItemIcon>
                    <Box sx={{ flex: 1 }}>
                      <input
                        autoFocus
                        placeholder="新建文件夹"
                        value={newFolderName}
                        onChange={(e) => setNewFolderName((e.target as HTMLInputElement).value)}
                        onKeyDown={async (e) => {
                          if (e.key === 'Enter') {
                            try {
                              const name = newFolderName.trim() || '新建文件夹';
                              const res = await createFolderWithId(name, currentParentId);
                              if (res && res.code === 200) {
                                setCreating(false);
                                setNewFolderName('');
                                fetchFolders(currentParentId);
                              } else {
                                setNotification({ open: true, message: res?.message || '新建文件夹失败', severity: 'error' });
                              }
                            } catch (err: any) {
                              setNotification({ open: true, message: err?.message || '新建文件夹失败', severity: 'error' });
                            }
                          } else if (e.key === 'Escape') {
                            setCreating(false);
                            setNewFolderName('');
                          }
                        }}
                        onBlur={async () => {
                          try {
                            const name = newFolderName.trim() || '新建文件夹';
                            if (!name) { setCreating(false); setNewFolderName(''); return; }
                            const res = await createFolderWithId(name, currentParentId);
                            if (res && res.code === 200) {
                              setCreating(false);
                              setNewFolderName('');
                              fetchFolders(currentParentId);
                            } else {
                              setNotification({ open: true, message: res?.message || '新建文件夹失败', severity: 'error' });
                              setCreating(false);
                              setNewFolderName('');
                            }
                          } catch {
                            setCreating(false);
                            setNewFolderName('');
                          }
                        }}
                        style={{ width: '100%', padding: 6, border: '1px solid #ddd', borderRadius: 4 }}
                      />
                    </Box>
                  </ListItem>
                )}
                {folders.map((folder) => (
                  <ListItem
                    key={folder.id}
                    sx={{
                      '&:hover': { bgcolor: 'grey.50' },
                      borderRadius: 1,
                      mb: 1,
                      cursor: 'pointer'
                    }}
                    onClick={() => enterFolder(folder)}
                  >
                    <ListItemIcon>
                      <FolderIcon color="primary" />
                    </ListItemIcon>
                    <ListItemText primary={folder.name} />
                  </ListItem>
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
          type={notification.open ? notification.severity : undefined}
          message={notification.open ? notification.message : undefined}
          clearError={() => setNotification({ ...notification, open: false, message: '' })}
        />
      </Paper>
    </Box>
  );
};

export default FileTransferPage;
