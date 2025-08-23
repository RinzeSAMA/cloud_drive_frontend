import { useState, useEffect, useCallback } from 'react';
import { loadUploadTasks, saveUploadTasks, removeUploadTask } from '../utils/transferUploadStore';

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

// 全局传输状态管理
class GlobalTransferState {
  private listeners: Set<() => void> = new Set();
  private uploadFiles: UploadFileInfo[] = [];
  private hydratedRef = { current: false };

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getUploadFiles() {
    return this.uploadFiles;
  }

  setUploadFiles(files: UploadFileInfo[]) {
    this.uploadFiles = files;
    this.notifyListeners();
    this.persistNow();
  }

  updateUploadFile(uid: string, updates: Partial<UploadFileInfo>) {
    this.uploadFiles = this.uploadFiles.map(f => 
      f.uid === uid ? { ...f, ...updates } : f
    );
    this.notifyListeners();
    this.persistNow();
  }

  addUploadFile(file: UploadFileInfo) {
    this.uploadFiles = [...this.uploadFiles, file];
    this.notifyListeners();
    this.persistNow();
  }

  removeUploadFile(uid: string) {
    this.uploadFiles = this.uploadFiles.filter(f => f.uid !== uid);
    this.notifyListeners();
    this.persistNow();
    // 异步删除 IndexedDB 记录
    removeUploadTask(uid).catch(() => {});
  }

  private notifyListeners() {
    this.listeners.forEach(listener => listener());
  }

  private persistNow() {
    if (!this.hydratedRef.current) return;
    
    const toPersist = this.uploadFiles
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
        fileHandle: undefined,
      }));
    
    saveUploadTasks(toPersist).catch(() => {});
  }

  async loadFromIndexedDB() {
    try {
      const persisted = await loadUploadTasks(1000);
      if (persisted.length > 0) {
        const restored: UploadFileInfo[] = persisted.map((p) => ({
          uid: p.uid,
          name: p.name,
          size: p.size,
          unitSize: p.unitSize,
          md5: p.md5,
          md5Progress: 100,
          progress: p.progress,
          file: new File([""], p.name),
          chunkCount: p.chunkCount,
          chunkFileList: [],
          urls: [],
          uploadId: (p as any).uploadId,
          currentChunkIndex: p.currentChunkIndex,
          uploadedSize: p.uploadedSize,
          targetParentId: p.targetParentId,
          parentId: p.parentId,
          relativePath: p.relativePath,
          status: p.status === 'uploading' ? 'paused' : p.status,
          error: p.error,
          fileHandle: (p as any).fileHandle,
        }));
        this.uploadFiles = restored;
        this.hydratedRef.current = true;
        this.notifyListeners();
      } else {
        this.hydratedRef.current = true;
      }
    } catch (error) {
      console.error('Failed to load upload tasks from IndexedDB:', error);
      this.hydratedRef.current = true;
    }
  }

  isHydrated() {
    return this.hydratedRef.current;
  }
}

// 全局单例
const globalTransferState = new GlobalTransferState();

// Hook for accessing global transfer state
export const useGlobalTransferState = () => {
  const [, forceUpdate] = useState({});
  
  useEffect(() => {
    const unsubscribe = globalTransferState.subscribe(() => {
      forceUpdate({});
    });
    return () => {
      unsubscribe();
    };
  }, []);

  // 初始化时加载 IndexedDB 数据
  useEffect(() => {
    if (!globalTransferState.isHydrated()) {
      globalTransferState.loadFromIndexedDB();
    }
  }, []);

  const uploadFiles = globalTransferState.getUploadFiles();

  const setUploadFiles = useCallback((files: UploadFileInfo[] | ((prev: UploadFileInfo[]) => UploadFileInfo[])) => {
    if (typeof files === 'function') {
      const newFiles = files(globalTransferState.getUploadFiles());
      globalTransferState.setUploadFiles(newFiles);
    } else {
      globalTransferState.setUploadFiles(files);
    }
  }, []);

  const updateUploadFile = useCallback((uid: string, updates: Partial<UploadFileInfo>) => {
    globalTransferState.updateUploadFile(uid, updates);
  }, []);

  const addUploadFile = useCallback((file: UploadFileInfo) => {
    globalTransferState.addUploadFile(file);
  }, []);

  const removeUploadFile = useCallback((uid: string) => {
    globalTransferState.removeUploadFile(uid);
  }, []);

  return {
    uploadFiles,
    setUploadFiles,
    updateUploadFile,
    addUploadFile,
    removeUploadFile,
    isHydrated: globalTransferState.isHydrated(),
  };
};
