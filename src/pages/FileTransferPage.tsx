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
import { createFolderWithId } from '../services/fileApi';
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
  // 本地相对路径（用于文件夹上传时保留层级）
  relativePath?: string;
  status: 'preparation' | 'preupload' | 'uploading' | 'success' | 'error' | 'paused';
  error?: string;
  // 防止重复启动
  __started__?: boolean;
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
  const isStartingRef = useRef<boolean>(false);
  const uploadFilesRef = useRef<UploadFileInfo[]>([]);
  const processingUidsRef = useRef<Set<string>>(new Set());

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

  // 选择文件夹
  const selectFolder = (folderId: number) => {
    setSelectedParentId(folderId);
    setShowFolderDialog(false);
    if (shouldStartAfterSelectRef.current) {
      shouldStartAfterSelectRef.current = false;
      // 仅在从“开始上传”进入选择时，自动开始
      setTimeout(() => startUploadFiles(folderId), 0);
    }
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
  const selectFile = async (files: FileList) => {
    const fileArray = Array.from(files);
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
        relativePath: (file as any).webkitRelativePath || undefined,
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
        } : f));
      } catch (error) {
        console.error('处理文件失败:', error);
        setUploadFiles(prev => prev.map(f => f.uid === uploadFile.uid ? {
          ...f,
          status: 'error',
          error: '文件处理失败',
        } : f));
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

    // 解析本地根目录名（例如 webkitRelativePath 的第一个段）
    const anyRel = preuploadFiles.find(f => f.relativePath)?.relativePath;
    const splitPath = (p: string) => p.split(/[\\/]+/).filter(Boolean);
    const rootFolderName = anyRel ? (splitPath(anyRel).length > 1 ? splitPath(anyRel)[0] : undefined) : undefined;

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

    // 准备根目录ID（如果存在根文件夹名）
    let rootFolderId: number | undefined = undefined;
    if (rootFolderName) {
      const cacheKey = `${baseParentId}|${rootFolderName}`;
      // 先查缓存
      if (folderIdCache.has(cacheKey)) {
        rootFolderId = folderIdCache.get(cacheKey);
      } else {
        // 查服务端是否已存在
        rootFolderId = await findChildFolderId(baseParentId, rootFolderName);
        if (!rootFolderId) {
          // 不存在则创建一次
          const res = await createFolderWithId(rootFolderName, baseParentId);
          if (res && res.code === 200 && typeof res.data === 'number') {
            rootFolderId = res.data;
          } else {
            setNotification({ open: true, message: res?.message || '创建根文件夹失败', severity: 'error' });
            return;
          }
        }
        folderIdCache.set(cacheKey, rootFolderId!);
      }
    }

    for (const uploadFile of preuploadFiles) {
      if (processingUidsRef.current.has(uploadFile.uid)) continue;
      processingUidsRef.current.add(uploadFile.uid);
      // 标记该任务已开始，避免重复启动
      setUploadFiles(prev => prev.map(f => f.uid === uploadFile.uid ? { ...f, __started__: true } : f));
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
          setUploadFiles(prev => prev.map(file => file.uid === uploadFile.uid
            ? { ...file, status: 'success' as const, progress: 100, uploadedSize: uploadFile.size }
            : file
          ));
          continue;
        } else if (checkResult.code !== 200 && /TooManyResults|found:\s*\d+/i.test(checkResult.message || '')) {
          // 后端因重复记录导致查询异常，视为已存在
          setUploadFiles(prev => prev.map(file => file.uid === uploadFile.uid
            ? { ...file, status: 'success' as const, progress: 100, uploadedSize: uploadFile.size }
            : file
          ));
          continue;
        }

        // 计算该文件应上传的目标 parentId（保留相对路径层级）
        let targetParentId = baseParentId as number;
        const relPath = uploadFile.relativePath;
        if (rootFolderId) {
          // 有根文件夹名时，根级文件直接进根文件夹
          targetParentId = rootFolderId;
        }
        if (relPath) {
          const parts = splitPath(relPath);
          if (parts.length > 1) {
            // 去掉文件名与根目录名，剩余为子目录链
            const subDirs = parts.slice(1, parts.length - 1);
            let currentParent = rootFolderId ?? baseParentId;
            let builtPath = '';
            for (const seg of subDirs) {
              builtPath = builtPath ? `${builtPath}/${seg}` : seg;
              const cacheKey = `${currentParent}|${builtPath}`;
              if (folderIdCache.has(cacheKey)) {
                currentParent = folderIdCache.get(cacheKey)!;
              } else {
                // 优先查询是否已存在
                let childId = await findChildFolderId(currentParent as number, seg);
                if (!childId) {
                  const res = await createFolderWithId(seg, currentParent as number);
                  if (res && res.code === 200 && typeof res.data === 'number') {
                    childId = res.data;
                  } else {
                    throw new Error(res?.message || `创建子文件夹失败: ${seg}`);
                  }
                }
                currentParent = childId as number;
                folderIdCache.set(cacheKey, currentParent);
              }
            }
            targetParentId = currentParent as number;
          }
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
        let urls = (initResult.data && initResult.data.urls) ? initResult.data.urls : [];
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
        if (pausedUidsRef.current.has(uploadFile.uid)) {
          // 暂停状态下不触发合并
          continue;
        }
        await new Promise(r => setTimeout(r, 200));
        const mergeResult = await fileTransferApi.mergeMultipartUpload(uploadFile.md5, targetParentId as number);
        // 若后端返回 success 但 code 非 200 的兼容处理（某些实现会 code=0）
        // 这里保持按 code===200 判定，但可以在 message 包含 success 时兜底
        
        if (mergeResult.code === 200 || /success/i.test(mergeResult.message || '')) {
          setUploadFiles(prev => 
            prev.map(file => 
              file.uid === uploadFile.uid 
                ? { ...file, status: 'success' as const, progress: 100, uploadedSize: uploadFile.size }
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
              onClick={() => folderInputRef.current?.click()}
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
              onClick={() => startUploadFiles()}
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
              // 文件夹上传：将目录中的所有文件加入任务，保留 relativePath
              selectFile(e.target.files);
              // 选完本地文件夹后，弹出“确认上传到哪个文件夹”的对话框
              // 仅用于确认目的，不自动开始上传
              // 如果用户是从“开始上传”触发会话，依旧会在 selectFolder 内通过标记自动继续
              openFolderDialog();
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
          type={notification.open ? notification.severity : undefined}
          message={notification.open ? notification.message : undefined}
          clearError={() => setNotification({ ...notification, open: false, message: '' })}
        />
      </Paper>
    </Box>
  );
};

export default FileTransferPage;
