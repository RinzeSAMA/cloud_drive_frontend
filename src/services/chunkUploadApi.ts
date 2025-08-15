import { apiRequest, ApiResponse } from '../utils/apiClient';

/**
 * 分片上传相关 API 接口
 * 新增的分片上传功能，不影响原有上传逻辑
 */

/**
 * 上传分片
 * @param file 分片文件
 * @param taskId 任务ID
 * @param chunkIndex 分片索引
 * @param totalChunks 总分片数
 * @param filename 文件名
 * @param parentId 父目录ID
 */
export const uploadChunk = async (
  file: Blob,
  taskId: string,
  chunkIndex: number,
  totalChunks: number,
  filename: string,
  parentId?: number
): Promise<ApiResponse<string>> => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('taskId', taskId);
  formData.append('chunkIndex', chunkIndex.toString());
  formData.append('totalChunks', totalChunks.toString());
  formData.append('filename', filename);
  if (parentId !== undefined) {
    formData.append('parentId', parentId.toString());
  }

  return apiRequest<string>('/files/chunk-upload', {
    method: 'POST',
    body: formData,
    headers: {} // 不设置Content-Type，让浏览器自动设置为multipart/form-data
  });
};

/**
 * 合并分片
 * @param taskId 任务ID
 * @param filename 文件名
 * @param totalChunks 总分片数
 * @param parentId 父目录ID
 */
export const mergeChunks = async (
  taskId: string,
  filename: string,
  totalChunks: number,
  parentId?: number
): Promise<ApiResponse<string>> => {
  return apiRequest<string>('/files/merge-chunks', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      taskId,
      filename,
      totalChunks,
      parentId
    })
  });
};

/**
 * 获取上传状态
 * @param taskId 任务ID
 */
export const getUploadStatus = async (taskId: string): Promise<ApiResponse<any>> => {
  return apiRequest<any>(`/files/upload-status/${taskId}`, {
    method: 'GET'
  });
};

/**
 * 取消上传
 * @param taskId 任务ID
 */
export const cancelUpload = async (taskId: string): Promise<ApiResponse<string>> => {
  return apiRequest<string>(`/files/cancel-upload/${taskId}`, {
    method: 'DELETE'
  });
};

/**
 * 清理过期任务（管理员接口）
 */
export const cleanExpiredTasks = async (): Promise<ApiResponse<string>> => {
  return apiRequest<string>('/files/clean-expired-tasks', {
    method: 'POST'
  });
}; 