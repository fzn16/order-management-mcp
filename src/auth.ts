import jwt from 'jsonwebtoken';
import type { User } from './types.js';
import { mockUsers } from './mock-data.js';

// In production, this would be your actual JWT secret or public key
// For testing, we'll use a simple secret
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

export interface TokenPayload {
  sub: string;       // User ID
  email: string;
  name: string;
  aud: string;       // Audience (your MCP server URL)
  iss: string;       // Issuer (your auth server)
  exp: number;       // Expiration timestamp
  iat: number;       // Issued at timestamp
  scope?: string;    // OAuth scopes
}

export interface AuthResult {
  success: boolean;
  user?: User;
  error?: string;
}

/**
 * Validates the OAuth bearer token and returns the authenticated user
 * In production, this would verify against your OAuth provider
 *
 * DEVELOPMENT MODE: Accepts any bearer token and returns a default user
 */
export function validateToken(authHeader: string | undefined): AuthResult {
  if (!authHeader) {
    return { success: false, error: 'Missing Authorization header' };
  }

  // Extract token from "Bearer <token>"
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    return { success: false, error: 'Invalid Authorization header format' };
  }

  const token = parts[1];

  // DEVELOPMENT MODE: Accept any bearer token
  // Return a default user (user_001) for any valid bearer token
  console.log('[AUTH] Token received:', token.substring(0, 20) + '...');

  // Try to match a mock user first
  if (token.startsWith('mock_token_')) {
    const userId = token.replace('mock_token_', '');
    const user = mockUsers.get(userId);

    if (user) {
      console.log('[AUTH] Matched mock user:', user.name);
      return { success: true, user };
    }
  }

  // For any other bearer token, return the first mock user
  const defaultUser = mockUsers.get('user_001');
  if (defaultUser) {
    console.log('[AUTH] Using default user:', defaultUser.name);
    return { success: true, user: defaultUser };
  }

  return { success: false, error: 'No users configured' };
}

/**
 * Generate a mock token for testing purposes
 * In production, tokens would be issued by your OAuth server
 */
export function generateMockToken(userId: string): string {
  const user = mockUsers.get(userId);
  if (!user) {
    throw new Error(`User ${userId} not found`);
  }

  const payload: TokenPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    aud: 'https://your-mcp-server.fly.dev',
    iss: 'https://your-auth-server.com',
    exp: Math.floor(Date.now() / 1000) + 3600, // 1 hour from now
    iat: Math.floor(Date.now() / 1000),
    scope: 'orders:read orders:write companies:read'
  };

  return jwt.sign(payload, JWT_SECRET);
}

/**
 * Creates the WWW-Authenticate header for 401 responses
 */
export function getAuthenticateHeader(): string {
  return 'Bearer realm="order-management", error="invalid_token"';
}
