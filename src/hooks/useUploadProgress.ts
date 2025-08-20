import { useState, useCallback, useEffect, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { UploadItem } from '../components/UploadProgressList';
import {
	loadTransfersSnapshot,
	saveTransfersSnapshot,
	removeTransfer as removePersisted,
	clearCompletedTransfers,
} from '../utils/transferStore';

/**
 * 自定义Hook，用于管理文件上传进度
 */
export function useUploadProgress() {
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const saveTimerRef = useRef<number | null>(null);

  /**
   * 创建新的上传任务
   * @param file 要上传的文件
   * @returns 上传任务的唯一ID
   */
  const createUpload = useCallback((file: File): string => {
    const id = uuidv4();
    setUploads(prev => [
      ...prev,
      {
        id,
        file,
        progress: 0,
        status: 'uploading'
      }
    ]);
    return id;
  }, []);

  /**
   * 更新上传进度
   * @param id 上传任务ID
   * @param progress 进度百分比
   */
  const updateProgress = useCallback((id: string, progress: number) => {
    setUploads(prev => 
      prev.map(upload => 
        upload.id === id 
          ? { ...upload, progress } 
          : upload
      )
    );
  }, []);

  /**
   * 完成上传任务
   * @param id 上传任务ID
   */
  const completeUpload = useCallback((id: string) => {
    setUploads(prev => 
      prev.map(upload => 
        upload.id === id 
          ? { ...upload, progress: 100, status: 'completed' } 
          : upload
      )
    );

    // 5秒后自动移除已完成的上传
    setTimeout(() => {
      setUploads(prev => prev.filter(upload => 
        !(upload.id === id && upload.status === 'completed')
      ));
    }, 5000);
  }, []);

  /**
   * 标记上传失败
   * @param id 上传任务ID
   * @param error 错误信息
   */
  const failUpload = useCallback((id: string, error: string) => {
    setUploads(prev => 
      prev.map(upload => 
        upload.id === id 
          ? { ...upload, status: 'error', error } 
          : upload
      )
    );
  }, []);

  /**
   * 移除上传任务
   * @param id 上传任务ID
   */
  const removeUpload = useCallback((id: string) => {
    setUploads(prev => prev.filter(upload => upload.id !== id));
    // 异步删除持久化记录（不阻塞 UI）
    Promise.resolve().then(() => removePersisted(id)).catch(() => {});
  }, []);

  /**
   * 清除所有已完成的上传
   */
  const clearCompleted = useCallback(() => {
    setUploads(prev => prev.filter(upload => upload.status !== 'completed'));
    // 异步清理持久化
    Promise.resolve().then(() => clearCompletedTransfers()).catch(() => {});
  }, []);

  // 启动时从 IndexedDB 恢复最近的任务快照（仅轻量字段）
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const snapshot = await loadTransfersSnapshot(500);
        if (!mounted) return;
        if (snapshot && snapshot.length > 0) {
          const restored: UploadItem[] = snapshot.map(s => ({
            id: s.id,
            // 用占位 File 恢复文件名，避免存 Blob
            file: new File([""], s.filename),
            progress: typeof s.progress === 'number' ? s.progress : 0,
            status: s.status,
            error: undefined,
          }));
          setUploads(restored);
        }
      } catch (_) {
        // 忽略恢复失败
      }
    })();
    return () => { mounted = false; };
  }, []);

  // 任务变化时，节流写入 IndexedDB（只写轻量字段）
  useEffect(() => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      const items = uploads.map(u => ({
        id: u.id,
        filename: u.file?.name || 'unknown',
        status: u.status,
        progress: u.progress,
        updatedAt: Date.now(),
      }));
      saveTransfersSnapshot(items, 500).catch(() => {});
    }, 1200);
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [uploads]);

  return {
    uploads,
    createUpload,
    updateProgress,
    completeUpload,
    failUpload,
    removeUpload,
    clearCompleted
  };
}
