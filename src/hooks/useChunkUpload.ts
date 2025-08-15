import { useState, useCallback, useRef } from 'react';

export interface ChunkInfo {
  chunkIndex: number;
  start: number;
  end: number;
  size: number;
  file: Blob;
  uploaded: boolean;
  progress: number;
}

export interface UploadTask {
  taskId: string;
  filename: string;
  totalSize: number;
  chunks: ChunkInfo[];
  uploadedChunks: Set<number>;
  totalProgress: number;
  status: 'pending' | 'uploading' | 'paused' | 'completed' | 'error';
  error?: string;
  parentId?: number;
}

export interface ChunkUploadOptions {
  chunkSize?: number; // 分片大小，默认 5MB
  concurrent?: number; // 并发数，默认 3
  retryTimes?: number; // 重试次数，默认 3
  onProgress?: (taskId: string, progress: number) => void;
  onComplete?: (taskId: string, result: any) => void;
  onError?: (taskId: string, error: string) => void;
}

const DEFAULT_CHUNK_SIZE = 5 * 1024 * 1024; // 5MB
const DEFAULT_CONCURRENT = 3;
const DEFAULT_RETRY_TIMES = 3;

export function useChunkUpload(options: ChunkUploadOptions = {}) {
  const {
    chunkSize = DEFAULT_CHUNK_SIZE,
    concurrent = DEFAULT_CONCURRENT,
    retryTimes = DEFAULT_RETRY_TIMES,
    onProgress,
    onComplete,
    onError
  } = options;

  const [tasks, setTasks] = useState<Map<string, UploadTask>>(new Map());
  const [uploadingTasks, setUploadingTasks] = useState<Set<string>>(new Set());
  const abortControllers = useRef<Map<string, AbortController>>(new Map());

  // 创建分片信息
  const createChunks = useCallback((file: File): ChunkInfo[] => {
    const chunks: ChunkInfo[] = [];
    let start = 0;
    let chunkIndex = 0;

    while (start < file.size) {
      const end = Math.min(start + chunkSize, file.size);
      const chunk = file.slice(start, end);
      
      chunks.push({
        chunkIndex,
        start,
        end,
        size: chunk.size,
        file: chunk,
        uploaded: false,
        progress: 0
      });

      start = end;
      chunkIndex++;
    }

    console.log(`文件 ${file.name} 分片完成: ${chunks.length} 个分片`);
    return chunks;
  }, [chunkSize]);

  // 生成任务ID
  const generateTaskId = useCallback((file: File): string => {
    return `${file.name}_${file.size}_${file.lastModified}_${Date.now()}`;
  }, []);

  // 创建上传任务
  const createUploadTask = useCallback((file: File, parentId?: number): UploadTask => {
    const taskId = generateTaskId(file);
    const chunks = createChunks(file);
    
    const task: UploadTask = {
      taskId,
      filename: file.name,
      totalSize: file.size,
      chunks,
      uploadedChunks: new Set(),
      totalProgress: 0,
      status: 'pending',
      parentId
    };

    console.log(`创建上传任务: ${taskId}`, task);
    return task;
  }, [createChunks, generateTaskId]);

  // 更新任务进度
  const updateTaskProgress = useCallback((taskId: string, chunkIndex: number, progress: number) => {
    setTasks(prev => {
      const newTasks = new Map(prev);
      const task = newTasks.get(taskId);
      if (task) {
        // 更新分片进度
        task.chunks[chunkIndex].progress = progress;
        
        // 计算总进度
        const totalProgress = task.chunks.reduce((sum, chunk) => sum + chunk.progress, 0);
        task.totalProgress = Math.round(totalProgress / task.chunks.length);
        
        console.log(`任务 ${taskId} 进度更新: 分片${chunkIndex} -> ${progress}%, 总进度 -> ${task.totalProgress}%`);
      }
      return newTasks;
    });
  }, []);

  // 标记分片上传完成
  const markChunkUploaded = useCallback((taskId: string, chunkIndex: number) => {
    setTasks(prev => {
      const newTasks = new Map(prev);
      const task = newTasks.get(taskId);
      if (task) {
        task.uploadedChunks.add(chunkIndex);
        task.chunks[chunkIndex].uploaded = true;
        task.chunks[chunkIndex].progress = 100;
        
        // 计算总进度
        const uploadedSize = task.chunks
          .filter(c => c.uploaded)
          .reduce((sum, c) => sum + c.size, 0);
        task.totalProgress = Math.round((uploadedSize / task.totalSize) * 100);
        
        console.log(`分片 ${chunkIndex} 上传完成: 任务 ${taskId}, 总进度 ${task.totalProgress}%`);
      }
      return newTasks;
    });
  }, []);

  // 上传单个分片
  const uploadChunk = useCallback(async (
    task: UploadTask,
    chunk: ChunkInfo,
    retryCount = 0
  ): Promise<boolean> => {
    const taskId = task.taskId;

    const controller = new AbortController();
    abortControllers.current.set(`${taskId}_${chunk.chunkIndex}`, controller);

    try {
      console.log(`开始上传分片: ${taskId}_${chunk.chunkIndex}, 大小: ${chunk.size} bytes`);

      const formData = new FormData();
      formData.append('file', chunk.file);
      formData.append('taskId', taskId);
      formData.append('chunkIndex', chunk.chunkIndex.toString());
      formData.append('totalChunks', task.chunks.length.toString());
      formData.append('filename', task.filename);
      if (task.parentId !== undefined) {
        formData.append('parentId', task.parentId.toString());
      }

      // 模拟上传进度
      const progressInterval = setInterval(() => {
        const currentProgress = task.chunks[chunk.chunkIndex].progress;
        if (currentProgress < 90) {
          updateTaskProgress(taskId, chunk.chunkIndex, currentProgress + 10);
        }
      }, 100);

      const response = await fetch('/api/files/chunk-upload', {
        method: 'POST',
        body: formData,
        signal: controller.signal
      });

      clearInterval(progressInterval);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const result = await response.json();
      console.log(`分片上传响应: ${taskId}_${chunk.chunkIndex}`, result);
      
      if (result.code === 200) {
        // 标记分片上传完成
        markChunkUploaded(taskId, chunk.chunkIndex);
        onProgress?.(taskId, task.totalProgress);
        return true;
      } else {
        throw new Error(result.message || '上传失败');
      }
    } catch (error: any) {
      console.error(`分片上传失败: ${taskId}_${chunk.chunkIndex}`, error);
      
      if (error.name === 'AbortError') {
        console.log(`分片上传被取消: ${taskId}_${chunk.chunkIndex}`);
        return false; // 被取消
      }

      if (retryCount < retryTimes) {
        console.warn(`分片 ${chunk.chunkIndex} 上传失败，重试 ${retryCount + 1}/${retryTimes}`);
        await new Promise(resolve => setTimeout(resolve, 1000 * (retryCount + 1))); // 延迟重试
        return uploadChunk(task, chunk, retryCount + 1);
      } else {
        throw error;
      }
    } finally {
      abortControllers.current.delete(`${taskId}_${chunk.chunkIndex}`);
    }
  }, [retryTimes, onProgress, updateTaskProgress, markChunkUploaded]);

  // 合并分片
  const mergeChunks = useCallback(async (task: UploadTask): Promise<void> => {
    const taskId = task.taskId;

    console.log(`开始合并分片: ${taskId}, 文件名: ${task.filename}`);

    try {
      const response = await fetch('/api/files/merge-chunks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          taskId,
          filename: task.filename,
          totalChunks: task.chunks.length,
          parentId: task.parentId
        })
      });

      if (!response.ok) {
        throw new Error(`合并请求失败: HTTP ${response.status}`);
      }

      const result = await response.json();
      console.log(`合并分片响应: ${taskId}`, result);
      
      if (result.code !== 200) {
        throw new Error(result.message || '合并分片失败');
      }

      console.log(`分片合并成功: ${taskId}`);
    } catch (error) {
      console.error(`分片合并失败: ${taskId}`, error);
      throw error;
    }
  }, []);

  // 检查断点续传
  const checkResumeUpload = useCallback(async (taskId: string): Promise<void> => {
    try {
      console.log(`检查断点续传: ${taskId}`);
      
      const response = await fetch(`/api/files/upload-status/${taskId}`);
      if (response.ok) {
        const result = await response.json();
        console.log(`断点续传检查结果: ${taskId}`, result);
        
        if (result.code === 200 && result.data) {
          const { uploadedChunks, progress, status } = result.data;
          
          setTasks(prev => {
            const newTasks = new Map(prev);
            const task = newTasks.get(taskId);
            if (task && uploadedChunks) {
              task.uploadedChunks = new Set(uploadedChunks);
              task.chunks.forEach(chunk => {
                if (uploadedChunks.includes(chunk.chunkIndex)) {
                  chunk.uploaded = true;
                  chunk.progress = 100;
                }
              });
              
              // 使用服务器返回的进度
              task.totalProgress = progress || 0;
              task.status = status || 'pending';
              
              console.log(`断点续传恢复: ${taskId}, 已上传分片: ${uploadedChunks.length}, 进度: ${task.totalProgress}%`);
            }
            return newTasks;
          });
        }
      }
    } catch (error) {
      console.warn('检查断点续传失败:', error);
    }
  }, []);

  // 开始上传
  const startUpload = useCallback(async (file: File, parentId?: number): Promise<string> => {
    console.log(`开始上传文件: ${file.name}, 大小: ${file.size} bytes`);
    
    const task = createUploadTask(file, parentId);
    
    // 先添加到本地状态
    setTasks(prev => new Map(prev).set(task.taskId, task));
    
    // 检查是否有断点续传信息
    await checkResumeUpload(task.taskId);
    
    // 直接使用当前任务开始上传，不依赖状态
    await uploadTaskDirect(task);
    
    return task.taskId;
  }, [createUploadTask, checkResumeUpload]);

  // 直接上传任务，不依赖状态
  const uploadTaskDirect = useCallback(async (task: UploadTask): Promise<void> => {
    console.log(`开始上传任务: ${task.taskId}, 文件名: ${task.filename}`);

    setTasks(prev => {
      const newTasks = new Map(prev);
      const currentTask = newTasks.get(task.taskId);
      if (currentTask) {
        currentTask.status = 'uploading';
      }
      return newTasks;
    });

    setUploadingTasks(prev => new Set(prev).add(task.taskId));

    try {
      // 获取未上传的分片
      const pendingChunks = task.chunks.filter(chunk => !chunk.uploaded);
      console.log(`待上传分片数量: ${pendingChunks.length}`);
      
      if (pendingChunks.length === 0) {
        console.log(`所有分片已上传完成，开始合并: ${task.taskId}`);
        await mergeChunks(task);
        return;
      }
      
      // 并发上传分片
      for (let i = 0; i < pendingChunks.length; i += concurrent) {
        const batch = pendingChunks.slice(i, i + concurrent);
        console.log(`上传批次 ${Math.floor(i / concurrent) + 1}: ${batch.length} 个分片`);
        
        await Promise.all(
          batch.map(chunk => uploadChunk(task, chunk))
        );

        // 检查是否被暂停
        const currentTask = tasks.get(task.taskId);
        if (currentTask?.status === 'paused') {
          console.log(`任务被暂停: ${task.taskId}`);
          return;
        }
      }

      // 所有分片上传完成，请求合并
      console.log(`所有分片上传完成，开始合并: ${task.taskId}`);
      await mergeChunks(task);

      setTasks(prev => {
        const newTasks = new Map(prev);
        const currentTask = newTasks.get(task.taskId);
        if (currentTask) {
          currentTask.status = 'completed';
        }
        return newTasks;
      });

      console.log(`任务完成: ${task.taskId}`);
      onComplete?.(task.taskId, { success: true });
    } catch (error: any) {
      console.error(`任务上传失败: ${task.taskId}`, error);
      
      setTasks(prev => {
        const newTasks = new Map(prev);
        const currentTask = newTasks.get(task.taskId);
        if (currentTask) {
          currentTask.status = 'error';
          currentTask.error = error.message;
        }
        return newTasks;
      });

      onError?.(task.taskId, error.message);
    } finally {
      setUploadingTasks(prev => {
        const newSet = new Set(prev);
        newSet.delete(task.taskId);
        return newSet;
      });
    }
  }, [tasks, concurrent, uploadChunk, mergeChunks, onComplete, onError]);

  // 暂停上传
  const pauseUpload = useCallback((taskId: string): void => {
    console.log(`暂停上传: ${taskId}`);
    
    setTasks(prev => {
      const newTasks = new Map(prev);
      const task = newTasks.get(taskId);
      if (task && task.status === 'uploading') {
        task.status = 'paused';
      }
      return newTasks;
    });

    // 取消正在上传的分片
    const task = tasks.get(taskId);
    if (task) {
      task.chunks.forEach(chunk => {
        const controller = abortControllers.current.get(`${taskId}_${chunk.chunkIndex}`);
        if (controller) {
          controller.abort();
        }
      });
    }
  }, [tasks]);

  // 恢复上传
  const resumeUpload = useCallback((taskId: string): void => {
    console.log(`恢复上传: ${taskId}`);
    
    const task = tasks.get(taskId);
    if (task && task.status === 'paused') {
      uploadTaskDirect(task);
    }
  }, [tasks, uploadTaskDirect]);

  // 取消上传
  const cancelUpload = useCallback((taskId: string): void => {
    console.log(`取消上传: ${taskId}`);
    
    setTasks(prev => {
      const newTasks = new Map(prev);
      newTasks.delete(taskId);
      return newTasks;
    });

    // 取消所有分片上传
    const task = tasks.get(taskId);
    if (task) {
      task.chunks.forEach(chunk => {
        const controller = abortControllers.current.get(`${taskId}_${chunk.chunkIndex}`);
        if (controller) {
          controller.abort();
        }
      });
    }

    // 清理服务器端临时文件
    fetch(`/api/files/cancel-upload/${taskId}`, { method: 'DELETE' })
      .then(() => console.log(`服务器端清理完成: ${taskId}`))
      .catch(error => console.error(`服务器端清理失败: ${taskId}`, error));
  }, [tasks]);

  // 获取任务状态
  const getTask = useCallback((taskId: string): UploadTask | undefined => {
    return tasks.get(taskId);
  }, [tasks]);

  // 获取所有任务
  const getAllTasks = useCallback((): UploadTask[] => {
    return Array.from(tasks.values());
  }, [tasks]);

  return {
    tasks: getAllTasks(),
    uploadingTasks: Array.from(uploadingTasks),
    startUpload,
    pauseUpload,
    resumeUpload,
    cancelUpload,
    getTask,
    getAllTasks
  };
} 