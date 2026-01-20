/**
 * Session Store for maintaining user session state
 * Stores company selection per session ID
 */

export interface SessionData {
  userId: string;
  companyId?: string;
  createdAt: number;
  lastAccessedAt: number;
}

export class SessionStore {
  private store = new Map<string, SessionData>();
  private cleanupInterval: NodeJS.Timeout | null = null;
  private readonly SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour

  constructor() {
    // Start cleanup interval to remove expired sessions
    this.startCleanup();
  }

  /**
   * Initialize a new session
   */
  initialize(sessionId: string, userId: string): void {
    const now = Date.now();
    this.store.set(sessionId, {
      userId,
      companyId: undefined,
      createdAt: now,
      lastAccessedAt: now
    });
  }

  /**
   * Get session data
   */
  get(sessionId: string): SessionData | undefined {
    const session = this.store.get(sessionId);
    if (!session) {
      return undefined;
    }

    // Check if session has expired
    if (Date.now() - session.lastAccessedAt > this.SESSION_TTL_MS) {
      this.delete(sessionId);
      return undefined;
    }

    // Update last accessed time
    session.lastAccessedAt = Date.now();
    return session;
  }

  /**
   * Update session data
   */
  update(sessionId: string, updates: Partial<Pick<SessionData, 'companyId'>>): boolean {
    const session = this.store.get(sessionId);
    if (!session) {
      return false;
    }

    Object.assign(session, updates);
    session.lastAccessedAt = Date.now();
    return true;
  }

  /**
   * Delete a session
   */
  delete(sessionId: string): boolean {
    return this.store.delete(sessionId);
  }

  /**
   * Check if session exists and is valid
   */
  has(sessionId: string): boolean {
    return this.get(sessionId) !== undefined;
  }

  /**
   * Get the active company ID for a session
   */
  getCompanyId(sessionId: string): string | undefined {
    const session = this.get(sessionId);
    return session?.companyId;
  }

  /**
   * Set the active company for a session
   */
  setCompanyId(sessionId: string, companyId: string): boolean {
    return this.update(sessionId, { companyId });
  }

  /**
   * Clear the active company for a session
   */
  clearCompanyId(sessionId: string): boolean {
    return this.update(sessionId, { companyId: undefined });
  }

  /**
   * Get total number of active sessions
   */
  size(): number {
    return this.store.size;
  }

  /**
   * Clean up expired sessions
   */
  private cleanup(): void {
    const now = Date.now();
    const expiredSessions: string[] = [];

    for (const [sessionId, session] of this.store.entries()) {
      if (now - session.lastAccessedAt > this.SESSION_TTL_MS) {
        expiredSessions.push(sessionId);
      }
    }

    for (const sessionId of expiredSessions) {
      this.store.delete(sessionId);
    }

    if (expiredSessions.length > 0) {
      console.log(`[SESSION-STORE] Cleaned up ${expiredSessions.length} expired sessions`);
    }
  }

  /**
   * Start periodic cleanup of expired sessions
   */
  private startCleanup(): void {
    // Run cleanup every 15 minutes
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, 15 * 60 * 1000);
  }

  /**
   * Stop cleanup interval (for graceful shutdown)
   */
  shutdown(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  /**
   * Get all session IDs (for debugging)
   */
  getAllSessionIds(): string[] {
    return Array.from(this.store.keys());
  }

  /**
   * Get session stats (for monitoring)
   */
  getStats(): {
    totalSessions: number;
    sessionsWithCompany: number;
    oldestSession: number | null;
  } {
    let sessionsWithCompany = 0;
    let oldestTimestamp: number | null = null;

    for (const session of this.store.values()) {
      if (session.companyId) {
        sessionsWithCompany++;
      }
      if (oldestTimestamp === null || session.createdAt < oldestTimestamp) {
        oldestTimestamp = session.createdAt;
      }
    }

    return {
      totalSessions: this.store.size,
      sessionsWithCompany,
      oldestSession: oldestTimestamp
    };
  }
}

// Global session store instance
export const globalSessionStore = new SessionStore();
