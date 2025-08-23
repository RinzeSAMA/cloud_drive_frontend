import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { loadUploadTasks, saveUploadTasks, removeUploadTask, PersistedUploadTask } from '../utils/transferUploadStore';
import * as fileTransferApi from '../services/fileTransferApi';
import { recallFile } from '../utils/uploadMemory';

// 从 FileTransferPage 复制的接口定义
export interface UploadFileInfo {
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
  uploadId?: string;
  currentChunkIndex: number;
  uploadedSize: number;
  relativePath?: string;
  targetParentId?: number;
  parentId?: number;
  fileHandle?: any;
  status: 'preparation' | 'preupload' | 'uploading' | 'success' | 'error' | 'paused';
  error?: string;
  __started__?: boolean;
}

interface TransferContextType {
  uploadFiles: UploadFileInfo[];
  setUploadFiles: (files: UploadFileInfo[] | ((prev: UploadFileInfo[]) => UploadFileInfo[])) => void;
  updateUploadFile: (uid: string, updates: Partial<UploadFileInfo>) => void;
  addUploadFile: (file: UploadFileInfo) => void;
  removeUploadFile: (uid: string) => void;
  pauseUpload: (uid: string) => void;
  resumeUpload: (uid: string) => void;
  isHydrated: boolean;
}

const TransferContext = createContext<TransferContextType | undefined>(undefined);

export const useTransferContext = () => {
  const context = useContext(TransferContext);
  if (!context) {
    throw new Error('useTransferContext must be used within a TransferProvider');
  }
  return context;
};

interface TransferProviderProps {
  children: React.ReactNode;
}

export const TransferProvider: React.FC<TransferProviderProps> = ({ children }) => {
  const [uploadFiles, setUploadFiles] = useState<UploadFileInfo[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  
  // 即时持久化：关键状态变化后立刻落盘
  const persistNow = useCallback(() => {
    if (!isHydrated) return;
    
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
        targetParentId: f.targetParentId,
        parentId: (f as any).parentId,
        relativePath: f.relativePath,
        status: f.status,
        error: f.error,
        updatedAt: Date.now(),
        fileHandle: (f as any).fileHandle,
      }));
    
    saveUploadTasks(toPersist).catch(() => {});
  }, [uploadFiles, isHydrated]);

  // 启动时：从 IndexedDB 恢复任务快照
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
            file: recallFile(p.uid) || new File([""], p.name),
            chunkCount: p.chunkCount,
            chunkFileList: [],
            urls: [],
            currentChunkIndex: p.currentChunkIndex,
            uploadedSize: p.uploadedSize,
            targetParentId: p.targetParentId,
            parentId: p.parentId,
            relativePath: p.relativePath,
            status: p.status === 'uploading' ? 'paused' : p.status,
            error: p.error,
            fileHandle: (p as any).fileHandle,
          }));
          setUploadFiles(restored);
        }
        setIsHydrated(true);
      } catch (error) {
        console.error('Failed to load upload tasks from IndexedDB:', error);
        setIsHydrated(true);
      }
    })();
    
    return () => {
      mounted = false;
    };
  }, []);

  // 状态变化时持久化
  useEffect(() => {
    persistNow();
  }, [persistNow]);

  const updateUploadFile = useCallback((uid: string, updates: Partial<UploadFileInfo>) => {
    setUploadFiles(prev => prev.map(f => 
      f.uid === uid ? { ...f, ...updates } : f
    ));
  }, []);

  const addUploadFile = useCallback((file: UploadFileInfo) => {
    setUploadFiles(prev => [...prev, file]);
  }, []);

  const removeUploadFile = useCallback((uid: string) => {
    setUploadFiles(prev => prev.filter(f => f.uid !== uid));
    // 异步删除 IndexedDB 记录
    removeUploadTask(uid).catch(() => {});
  }, []);

  const pauseUpload = useCallback((uid: string) => {
    updateUploadFile(uid, { status: 'paused' });
  }, [updateUploadFile]);

  const resumeUpload = useCallback(async (uid: string) => {
    const uploadFile = uploadFiles.find(f => f.uid === uid);
    if (!uploadFile || uploadFile.status !== 'paused') return;
    
    // 检查文件是否已存在（秒传）
    try {
      const check = await fileTransferApi.checkFileByMd5(uploadFile.md5);
      if (check.code === 200 && check.data?.url) {
        // 文件已存在，标记为成功
        updateUploadFile(uid, { 
          status: 'success', 
          progress: 100,
          error: undefined 
        });
        return;
      }
      
      // 标记为上传中，让文件传输页面处理具体的恢复逻辑
      updateUploadFile(uid, { 
        status: 'uploading',
        error: undefined 
      });
    } catch (error) {
      console.error('恢复上传失败:', error);
      updateUploadFile(uid, { 
        status: 'error',
        error: '恢复上传失败' 
      });
    }
  }, [uploadFiles, updateUploadFile]);

  const value: TransferContextType = {
    uploadFiles,
    setUploadFiles,
    updateUploadFile,
    addUploadFile,
    removeUploadFile,
    pauseUpload,
    resumeUpload,
    isHydrated,
  };

  return (
    <TransferContext.Provider value={value}>
      {children}
    </TransferContext.Provider>
  );
};
