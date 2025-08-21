import { FileInfo, FileListResponse } from '../types/file';
import { getApi, postApi, deleteApi, patchApi, apiRequest, ApiResponse } from '../utils/apiClient';

/**
 * 获取文件列表
 */
export const fetchFiles = async (parentId?: number): Promise<FileInfo[]> => {
  const path = parentId !== undefined ? `/files?parentId=${parentId}` : '/files';
  const response = await getApi<FileInfo[]>(path);
  if (response.code !== 200) throw new Error(response.message);
  return response.data || [];
};

/**
 * 分页获取文件列表
 */
export const fetchFilesWithPagination = async (
  parentId?: number,
  pageNo: number = 1,
  pageSize: number = 10
): Promise<FileListResponse> => {
  const params = new URLSearchParams();
  params.append('pageNo', pageNo.toString());
  params.append('pageSize', pageSize.toString());
  if (parentId !== undefined) {
    params.append('parentId', parentId.toString());
  }
  const path = `/files?${params.toString()}`;
  const response = await getApi<FileListResponse>(path);
  if (response.code !== 200) throw new Error(response.message);
  return response.data || { files: [], totalElements: 0, totalPages: 0, currentPage: 1, pageSize };
};

/**
 * 上传文件
 * @param file 要上传的文件
 * @param onProgress 上传进度回调函数
 * @param parentId 可选的父目录ID
 * @returns 上传响应
 */
export const uploadFile = async (
  file: File, 
  onProgress?: (progress: number) => void,
  parentId?: number
): Promise<ApiResponse<any>> => {
  // 使用带进度跟踪的上传方法
  if (onProgress) {
    return uploadFileWithProgress(file, onProgress, parentId);
  }
  
  // 如果不需要进度跟踪，使用原始方式
  const formData = new FormData();
  console.log('上传文件:', file.name, (file as any).webkitRelativePath);
  formData.append('file', file, (file as any).webkitRelativePath || file.name);
  if (parentId !== undefined) {
    formData.append('parentId', parentId.toString());
  }
  
  return apiRequest('/files', {
    method: 'POST',
    body: formData,
    headers: {} // 不设置Content-Type，让浏览器自动设置为multipart/form-data
  });
};

/**
 * 使用新的API上传文件并跟踪进度
 * @param file 要上传的文件
 * @param onProgress 上传进度回调函数
 * @param parentId 可选的父目录ID
 * @returns 上传响应
 */
export const uploadFileWithProgress = async (
  file: File, 
  onProgress: (progress: number) => void,
  parentId?: number
): Promise<ApiResponse<any>> => {
  try {
    const formData = new FormData();
    console.log('上传文件:', file.name, (file as any).webkitRelativePath);
    formData.append('file', file, (file as any).webkitRelativePath || file.name);
    if (parentId !== undefined) {
      formData.append('parentId', parentId.toString());
    }
    
    // 1. 发起上传请求，获取任务ID
    const response = await apiRequest<string>('/files/progress', {
      method: 'POST',
      body: formData,
      headers: {}, // 不设置Content-Type，让浏览器自动设置为multipart/form-data
    });
    
    if (response.code !== 200 || !response.data) {
      throw new Error(response.message || '创建上传任务失败');
    }
    
    const taskId = response.data;
    // 初始进度
    onProgress(0);
    
    // 2. 轮询进度
    return await pollUploadProgress(taskId, onProgress);
  } catch (error: any) {
    console.error('上传文件错误:', error);
    return {
      code: 500,
      message: error.message || '上传文件失败',
      data: null
    };
  }
};

/**
 * 轮询上传进度
 * @param taskId 任务ID
 * @param onProgress 进度回调
 * @returns 上传结果
 */
const pollUploadProgress = async (
  taskId: string,
  onProgress: (progress: number) => void
): Promise<ApiResponse<any>> => {
  return new Promise((resolve) => {
    let lastProgress = 0;
    const checkProgress = async () => {
      try {
        const response = await getApi<any>(`/upload-progress/${taskId}`);
        
        if (response.code === 200 && response.data) {
          const { progress, completed, success, message } = response.data;
          
          // 输出调试信息
          console.log(`Upload progress for ${taskId}: ${progress}%, completed: ${completed}`);
          
          // 只在进度增加时通知
          if (progress > lastProgress) {
            lastProgress = progress;
            onProgress(progress);
          }
          
          if (completed) {
            // 确保最终进度为100%
            onProgress(100);
            
            if (success) {
              resolve({
                code: 200,
                message: '上传成功',
                data: response.data
              });
            } else {
              resolve({
                code: 500,
                message: message || '上传失败',
                data: null
              });
            }
            return;
          }
          
          // 继续轮询
          setTimeout(checkProgress, 1000);
        } else {
          console.warn('Upload progress API returned error:', response);
          // 出错了，继续轮询
          setTimeout(checkProgress, 2000);
        }
      } catch (error) {
        console.error('Error polling upload progress:', error);
        // 出错了，继续轮询
        setTimeout(checkProgress, 2000);
      }
    };
    
    // 开始轮询
    checkProgress();
  });
};

/**
 * 下载文件
 */
export const downloadFile = async (
  fileId: string,
  filename: string,
  token?: string
): Promise<any> => {
  try {
    // 先从后端获取预下载直链
    const preRes = await fetch(`/api/files/preDownload/${fileId}`, {
      method: 'GET',
      headers: { 'Authorization': token || '' }
    });
    if (!preRes.ok) {
      let errorMessage = `获取直链失败(${preRes.status})`;
      try {
        const errJson = await preRes.json();
        errorMessage = errJson.message || errorMessage;
      } catch {}
      return { code: preRes.status, message: errorMessage, data: null };
    }
    const preJson = await preRes.json();
    const url: string = (preJson?.data && (preJson.data.url || preJson.data)) || preJson?.url || preJson;
    if (!url || typeof url !== 'string') {
      return { code: 500, message: '预下载接口未返回有效直链', data: null };
    }

    // 直接打开直链进行下载（由对象存储返回Content-Disposition）
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();

    return {
      code: 200,
      message: '开始下载',
      data: null
    };
  } catch (error) {
    console.error('下载文件时出错:', error);
    return { 
      code: 500, 
      message: error instanceof Error ? error.message : '下载文件时发生未知错误', 
      data: null 
    };
  }
};

/**
 * 下载文件（带进度）并保存到本地
 */
export const downloadFileWithProgress = async (
  fileId: string,
  filename: string,
  onProgress: (progress: number) => void,
  token?: string
): Promise<ApiResponse<null>> => {
  try {
    // 先获取直链
    const preRes = await fetch(`/api/files/preDownload/${fileId}`, {
      method: 'GET',
      headers: { 'Authorization': token || '' }
    });
    if (!preRes.ok) {
      let errorMessage = `获取直链失败(${preRes.status})`;
      try {
        const errJson = await preRes.json();
        errorMessage = errJson.message || errorMessage;
      } catch {}
      return { code: preRes.status, message: errorMessage, data: null };
    }
    const preJson = await preRes.json();
    const presignedUrl: string = (preJson?.data && (preJson.data.url || preJson.data)) || preJson?.url || preJson;
    if (!presignedUrl || typeof presignedUrl !== 'string') {
      return { code: 500, message: '预下载接口未返回有效直链', data: null };
    }

    // 使用 fetch 流式下载直链
    const response = await fetch(presignedUrl, { method: 'GET' });
    if (!response.ok) {
      let errorMessage = `下载失败(${response.status})`;
      return { code: response.status, message: errorMessage, data: null };
    }
    if (!response.body) {
      // 无法流式读取（可能跨域限制），降级直接跳转下载
      const a = document.createElement('a');
      a.href = presignedUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      onProgress(100);
      return { code: 200, message: '开始下载', data: null };
    }

    const total = Number(response.headers.get('Content-Length') || 0);
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;

    onProgress(0);
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.length;
        if (total > 0) {
          const percent = Math.max(1, Math.min(99, Math.round((received / total) * 100)));
          onProgress(percent);
        }
      }
    }

    const blob = new Blob(chunks);
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
    onProgress(100);
    return { code: 200, message: '文件下载成功', data: null };
  } catch (error: any) {
    return { code: 500, message: error?.message || '下载失败', data: null };
  }
};

/**
 * 删除单个文件（移到回收站）
 */
export const deleteFile = async (fileId: number): Promise<any> => {
  return postApi('/files/delFile', [fileId]); // 注意传数组
};

/**
 * 重命名文件
 */
export const renameFile = async (fileId: number, newFilename: string): Promise<any> => {
  return patchApi<any>(`/files/${fileId}/name`, { newFilename });
};

/**
 * 搜索文件
 */
export const searchFiles = async (keyword: string): Promise<FileInfo[]> => {
  const response = await getApi<FileInfo[]>(`/files/search?keyword=${encodeURIComponent(keyword)}`);
  if (response.code !== 200) throw new Error(response.message);
  return response.data || [];
};

/**
 * 分享文件
 */
export const shareFile = async (
  fileId: number,
  expireTime: string,
  password?: string
): Promise<any> => {
  return postApi<any>('/shares', { fileId, expireTime, password });
};

/**
 * 获取当前用户的分享列表
 */
export const getSharedFiles = async (): Promise<any> => {
  return getApi<any>('/shares');
};

/**
 * 获取分享文件详情
 */
export const getShareInfo = async (shareCode: string, password?: string): Promise<any> => {
  let path = `/shares/${shareCode}`;
  if (password) path += `?password=${encodeURIComponent(password)}`;
  return getApi<any>(path);
};

/**
 * 取消分享
 */
export const cancelShare = async (shareCode: string): Promise<any> => {
  return deleteApi<any>(`/shares/${shareCode}`);
};

export interface ShareAccessResponse {
  shareCode: string;
  expireTime: string;
  hasPassword: boolean;
  fileId: number;
  filename: string;
  fileSize: number;
  createTime: string;
  visitCount: number;
  isExpired: boolean;
  token?: string;
}

/**
 * 使用 Token 访问分享文件
 * @returns ApiResponse 包含 code, message, data (ShareAccessResponse)
 */
export const accessShareWithToken = async (
  shareCode: string,
  token: string
): Promise<ApiResponse<ShareAccessResponse>> => {
  return apiRequest<ShareAccessResponse>(
    `/shares/${shareCode}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': token ? `${shareCode}:${token}` : ''
      },
      credentials: 'include'
    }
  );
};

/**
 * 使用密码访问分享文件
 * @returns ApiResponse 包含 code, message, data (ShareAccessResponse)
 */
export const accessShareWithPassword = async (
  shareCode: string,
  password: string
): Promise<ApiResponse<ShareAccessResponse>> => {
  return apiRequest<ShareAccessResponse>(
    `/shares/${shareCode}/verification`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
      credentials: 'include'
    }
  );
};

export const downloadSharedFile = async (
  shareCode: string,
  token: string,
  originalFilename: string
): Promise<ApiResponse<null>> => {
  try {
    if (!token) {
      return { code: 401, message: '未授权，请携带有效的访问令牌', data: null };
    }
    // 调用后端直链预下载接口（后端已改为返回直链URL）
    const preRes = await fetch(`/api/shares/${shareCode}/preDownload`, {
      method: 'GET',
      headers: { 'Authorization': token }
    });
    if (!preRes.ok) {
      let errorMessage = `获取直链失败(${preRes.status})`;
      try {
        const ct = preRes.headers.get('Content-Type') || '';
        if (ct.includes('application/json')) {
          const errJson = await preRes.json();
          errorMessage = errJson.message || errorMessage;
        } else {
          const text = await preRes.text();
          if (text) errorMessage = text;
        }
      } catch {}
      return { code: preRes.status, message: errorMessage, data: null };
    }
    // 兼容 JSON 或 纯文本直链
    const ct = preRes.headers.get('Content-Type') || '';
    let url: string | null = null;
    if (ct.includes('application/json')) {
      const preJson = await preRes.json();
      url = (preJson?.data && (preJson.data.url || preJson.data)) || preJson?.url || null;
    } else {
      const text = await preRes.text();
      url = (text || '').trim().replace(/^"|"$/g, '');
    }
    if (!url || typeof url !== 'string') {
      return { code: 500, message: '预下载接口未返回有效直链', data: null };
    }

    // 同源相对路径优先用 Blob 下载，避免被前端路由接管
    const isRelative = typeof url === 'string' && /^\//.test(url);
    if (isRelative) {
      try {
        const resp = await fetch(url, { method: 'GET' });
        if (!resp.ok) {
          return { code: resp.status, message: `下载失败(${resp.status})`, data: null };
        }
        const blob = await resp.blob();
        const objectUrl = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objectUrl;
        a.download = originalFilename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(objectUrl);
        return { code: 200, message: '开始下载', data: null };
      } catch (e: any) {
        return { code: 500, message: e?.message || '下载失败', data: null };
      }
    }

    // 跨域直链：新标签打开，浏览器下载管理器接手（需要服务端 Content-Disposition: attachment）
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.download = originalFilename; // 尽力提示文件名，跨域可能被忽略
    document.body.appendChild(a);
    a.click();
    a.remove();
    return { code: 200, message: '开始下载', data: null };
  } catch (error: any) {
    console.error('downloadSharedFile网络错误:', error);
    return { code: 500, message: error.message || '下载失败，网络连接错误', data: null };
  }
};

/**
 * 新建文件夹
 * @param folderName 文件夹名称
 * @param parentId 可选的父目录ID
 */
export const createFolder = async (folderName: string, parentId?: number): Promise<ApiResponse<any>> => {
  const formData = new FormData();
  formData.append('folderName', folderName);
  if (parentId !== undefined) {
    formData.append('parentId', parentId.toString());
  }
  return apiRequest('/files/folder', {
    method: 'POST',
    body: formData,
    headers: {} // 让浏览器自动设置Content-Type
  });
};

export const createFolderWithId = async (folderName: string, parentId?: number) => {
  const formData = new FormData();
  formData.append('folderName', folderName);
  if (parentId !== undefined) {
    formData.append('parentId', parentId.toString());
  }
  return await fetch('/api/files/folder', {
    method: 'POST',
    body: formData,
    headers: {
      'Authorization': localStorage.getItem('token') || ''
    }
  }).then(res => res.json());
};

export interface FolderTree {
  name: string;
  files: File[];
  folders: FolderTree[];
}

export function buildFolderTree(files: FileList): FolderTree {
  const root: FolderTree = { name: '', files: [], folders: [] };
  const folderMap: Record<string, FolderTree> = { '': root };

  Array.from(files).forEach(file => {
    const relPath = (file as any).webkitRelativePath || file.name;
    const parts = relPath.split('/');
    let curPath = '';
    let parent = root;

    for (let i = 0; i < parts.length - 1; i++) {
      curPath += (curPath ? '/' : '') + parts[i];
      if (!folderMap[curPath]) {
        const folder: FolderTree = { name: parts[i], files: [], folders: [] };
        folderMap[curPath] = folder;
        parent.folders.push(folder);
      }
      parent = folderMap[curPath];
    }
    parent.files.push(file);
  });

  return root;
}

export async function uploadFolderTree(
  folderTree: FolderTree,
  parentId: number | undefined,
  handleUploadWrapper: (file: File, parentId?: number) => Promise<any>
) {
  let currentFolderId = parentId;

  if (folderTree.name) {
    const res = await createFolderWithId(folderTree.name, parentId);
    if (res.code !== 200) throw new Error(res.message || '新建文件夹失败');
    currentFolderId = res.data;
  }

  for (const subFolder of folderTree.folders) {
    await uploadFolderTree(subFolder, currentFolderId, handleUploadWrapper);
  }

  for (const file of folderTree.files) {
    await handleUploadWrapper(file, currentFolderId);
  }
}

/**
 * 获取回收站文件列表
 */
export const getRecycleBinFiles = async (): Promise<ApiResponse<any>> => {
  return getApi<any>('/recycle-bin');
};

/**
 * 还原回收站文件
 * @param fileIds 要还原的文件ID数组
 */
export const restoreRecycleBinFiles = async (fileIds: number[]): Promise<ApiResponse<any>> => {
  return postApi('/recycle-bin/restore', { fileIds });
};

/**
 * 彻底删除回收站文件
 * @param fileIds 要删除的文件ID数组
 */
export const deleteRecycleBinFiles = async (fileIds: number[]): Promise<ApiResponse<any>> => {
  return postApi('/recycle-bin/delFile', fileIds); // 注意直接传数组
};

/**
 * 清空回收站
 */
export const clearRecycleBin = async (): Promise<ApiResponse<any>> => {
  return postApi('/recycle-bin/clear', {});
};

/**
 * 批量删除文件/文件夹（移到回收站）
 * @param fileIds 要删除的文件/文件夹ID数组
 */
export const deleteFiles = async (fileIds: number[]): Promise<any> => {
  return postApi('/files/delFile', fileIds); // 注意直接传数组
};