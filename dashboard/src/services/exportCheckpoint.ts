/**
 * Export checkpoint management using IndexedDB
 * Tracks export progress and allows resuming from last checkpoint
 */

export interface ExportCheckpoint {
  id: string
  startedAt: number
  lastCheckpointAt: number
  processedCount: number
  totalCount: number
  csvChunks: string[] // Array of CSV row chunks
  status: 'in_progress' | 'completed' | 'failed'
  error?: string
  metadata: {
    includeAuditTrail: boolean
    platform?: string
  }
}

const DB_NAME = 'proxypay_exports'
const DB_VERSION = 1
const STORE_NAME = 'checkpoints'
const CHECKPOINT_TIMEOUT = 1000 * 60 * 60 * 24 // 24 hours

class ExportCheckpointManager {
  private db: IDBDatabase | null = null

  async init(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)

      request.onerror = () => {
        reject(new Error('Failed to open IndexedDB'))
      }

      request.onsuccess = () => {
        this.db = request.result
        resolve()
      }

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' })
        }
      }
    })
  }

  async saveCheckpoint(checkpoint: ExportCheckpoint): Promise<void> {
    if (!this.db) await this.init()

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([STORE_NAME], 'readwrite')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.put(checkpoint)

      request.onerror = () => {
        reject(new Error('Failed to save checkpoint'))
      }

      request.onsuccess = () => {
        resolve()
      }
    })
  }

  async getCheckpoint(id: string): Promise<ExportCheckpoint | null> {
    if (!this.db) await this.init()

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([STORE_NAME], 'readonly')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.get(id)

      request.onerror = () => {
        reject(new Error('Failed to get checkpoint'))
      }

      request.onsuccess = () => {
        const checkpoint = request.result as ExportCheckpoint | undefined
        if (checkpoint) {
          // Check if checkpoint is expired
          const age = Date.now() - checkpoint.lastCheckpointAt
          if (age > CHECKPOINT_TIMEOUT) {
            this.deleteCheckpoint(id).catch(console.error)
            resolve(null)
          } else {
            resolve(checkpoint)
          }
        } else {
          resolve(null)
        }
      }
    })
  }

  async deleteCheckpoint(id: string): Promise<void> {
    if (!this.db) await this.init()

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([STORE_NAME], 'readwrite')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.delete(id)

      request.onerror = () => {
        reject(new Error('Failed to delete checkpoint'))
      }

      request.onsuccess = () => {
        resolve()
      }
    })
  }

  async getAllCheckpoints(): Promise<ExportCheckpoint[]> {
    if (!this.db) await this.init()

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([STORE_NAME], 'readonly')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.getAll()

      request.onerror = () => {
        reject(new Error('Failed to get all checkpoints'))
      }

      request.onsuccess = () => {
        const checkpoints = (request.result || []) as ExportCheckpoint[]
        resolve(checkpoints)
      }
    })
  }

  async clearExpiredCheckpoints(): Promise<void> {
    const checkpoints = await this.getAllCheckpoints()
    const now = Date.now()

    for (const checkpoint of checkpoints) {
      const age = now - checkpoint.lastCheckpointAt
      if (age > CHECKPOINT_TIMEOUT) {
        await this.deleteCheckpoint(checkpoint.id)
      }
    }
  }

  generateCheckpointId(): string {
    return `export_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  }
}

// Export singleton instance
export const checkpointManager = new ExportCheckpointManager()
