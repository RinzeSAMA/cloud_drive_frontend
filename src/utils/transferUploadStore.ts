// IndexedDB 存储：文件传输页的“上传任务”快照（可恢复 UI，但浏览器刷新后无法自动拿到原始 File 对象续传）

export interface PersistedUploadTask {
	uploadId?: string;
	uid: string;
	name: string;
	size: number;
	unitSize: string;
	md5: string;
	progress: number;
	chunkCount: number;
	currentChunkIndex: number;
	uploadedSize: number;
	// 目标父目录（用于合并时传 parentId）
	targetParentId?: number;
	// 每个文件独立的最终 parentId（层级预创建后赋值）
	parentId?: number;
	relativePath?: string;
	// File System Access API 句柄（结构化可克隆）
	fileHandle?: any;
	status: 'preparation' | 'preupload' | 'uploading' | 'success' | 'error' | 'paused';
	error?: string;
	updatedAt: number;
}

export interface PersistedUploadSnapshot {
	uploads: PersistedUploadTask[];
	selectedParentId?: number;
	updatedAt: number;
}

const DB_NAME = 'cloud_drive_transfer_db';
const DB_VERSION = 2;
const STORE_NAME = 'transfer_upload_tasks';

function openDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, DB_VERSION);
		req.onupgradeneeded = () => {
			const db = req.result;
			// transfer_upload_tasks 表
			if (!db.objectStoreNames.contains(STORE_NAME)) {
				db.createObjectStore(STORE_NAME, { keyPath: 'uid' });
			}
			// 兼容：确保另一张 transfer_tasks 表也存在
			const TASK_STORE = 'transfer_tasks';
			if (!db.objectStoreNames.contains(TASK_STORE)) {
				const store = db.createObjectStore(TASK_STORE, { keyPath: 'id' });
				store.createIndex('updatedAt', 'updatedAt');
			}
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

export async function saveUploadTasks(tasks: PersistedUploadTask[]): Promise<void> {
	const db = await openDb();
	await new Promise<void>((resolve, reject) => {
		const tx = db.transaction(STORE_NAME, 'readwrite');
		const store = tx.objectStore(STORE_NAME);
		for (const t of tasks) {
			store.put({ ...t, updatedAt: Date.now() });
		}
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
}

export async function loadUploadTasks(limit: number = 1000): Promise<PersistedUploadTask[]> {
	const db = await openDb();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_NAME, 'readonly');
		const store = tx.objectStore(STORE_NAME);
		const req = store.getAll();
		req.onsuccess = () => {
			const list = (req.result as PersistedUploadTask[]) || [];
			// 简单按 updatedAt 倒序并截断
			list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
			resolve(list.slice(0, limit));
		};
		req.onerror = () => reject(req.error);
	});
}

export async function removeUploadTask(uid: string): Promise<void> {
	const db = await openDb();
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_NAME, 'readwrite');
		const store = tx.objectStore(STORE_NAME);
		store.delete(uid);
		tx.oncomplete = () => resolve(undefined);
		tx.onerror = () => reject(tx.error);
	});
}

export async function clearCompletedUploadTasks(): Promise<void> {
	const db = await openDb();
	await new Promise<void>((resolve, reject) => {
		const tx = db.transaction(STORE_NAME, 'readwrite');
		const store = tx.objectStore(STORE_NAME);
		const req = store.openCursor();
		req.onsuccess = () => {
			const cursor = req.result as IDBCursorWithValue | null;
			if (cursor) {
				const value = cursor.value as PersistedUploadTask;
				// 防御：只要任务不存在或显式为 success 都清理
				if (!value || value.status === 'success') {
					store.delete(value?.uid);
				}
				cursor.continue();
			} else {
				resolve();
			}
		};
		req.onerror = () => reject(req.error);
	});
}

export async function removeUploadTasksByMd5(md5: string): Promise<void> {
	const db = await openDb();
	await new Promise<void>((resolve, reject) => {
		const tx = db.transaction(STORE_NAME, 'readwrite');
		const store = tx.objectStore(STORE_NAME);
		const req = store.openCursor();
		req.onsuccess = () => {
			const cursor = req.result as IDBCursorWithValue | null;
			if (cursor) {
				const value = cursor.value as PersistedUploadTask;
				if (value && value.md5 === md5) {
					store.delete(value.uid);
				}
				cursor.continue();
			} else {
				resolve();
			}
		};
		req.onerror = () => reject(req.error);
	});
}


