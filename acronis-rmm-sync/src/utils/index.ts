/**
 * Utility functions for Acronis RMM sync integration
 */

import crypto from 'crypto';
import { createHttpClient as spectralCreateHttpClient, HttpClient } from '@prismatic-io/spectral';

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
}

export interface PerformanceMetrics {
  startTime: Date;
  endTime?: Date;
  duration?: number;
  operationType: string;
  recordCount?: number;
  throughput?: number;
}

export class IntegrationUtils {
  /**
   * Validate webhook signature using HMAC-SHA256
   */
  static validateWebhookSignature(
    payload: string, 
    signature: string, 
    secret: string
  ): boolean {
    try {
      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(payload)
        .digest('hex');
      
      const receivedSignature = signature.replace('sha256=', '');
      return crypto.timingSafeEqual(
        Buffer.from(expectedSignature, 'hex'),
        Buffer.from(receivedSignature, 'hex')
      );
    } catch (error) {
      return false;
    }
  }

  /**
   * Validate sync configuration
   */
  static validateSyncConfiguration(config: any): ValidationResult {
    const errors: string[] = [];

    // Validate Acronis connection
    if (!config.acronisConnection) {
      errors.push('Acronis connection is required');
    } else {
      if (!config.acronisConnection.fields?.baseUrl) {
        errors.push('Acronis base URL is required');
      }
      if (!config.acronisConnection.fields?.clientId) {
        errors.push('Acronis client ID is required');
      }
      if (!config.acronisConnection.fields?.clientSecret) {
        errors.push('Acronis client secret is required');
      }
      if (!config.acronisConnection.fields?.tenantId) {
        errors.push('Acronis tenant ID is required');
      }
    }

    // Validate Rev.io connection
    if (!config.revioConnection) {
      errors.push('Rev.io connection is required');
    } else {
      if (!config.revioConnection.fields?.baseUrl) {
        errors.push('Rev.io base URL is required');
      }
      if (!config.revioConnection.fields?.username) {
        errors.push('Rev.io username is required');
      }
      if (!config.revioConnection.fields?.password) {
        errors.push('Rev.io password is required');
      }
      if (!config.revioConnection.fields?.clientCode) {
        errors.push('Rev.io client code is required');
      }
    }

    // Validate sync settings
    const syncInterval = parseInt(config.customerSyncInterval || '15');
    if (syncInterval < 1) {
      errors.push('Sync interval must be at least 1 minute');
    }
    if (syncInterval > 1440) {
      errors.push('Sync interval cannot exceed 24 hours (1440 minutes)');
    }

    // Validate alert rules
    try {
      const alertRules = config.alertProcessingRules ? JSON.parse(config.alertProcessingRules) : [];
      if (!Array.isArray(alertRules)) {
        errors.push('Alert processing rules must be a valid JSON array');
      }
    } catch (error) {
      errors.push('Alert processing rules contain invalid JSON');
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  /**
   * Create performance metrics tracker
   */
  static createPerformanceTracker(operationType: string): PerformanceMetrics {
    return {
      startTime: new Date(),
      operationType,
    };
  }

  /**
   * Complete performance metrics tracking
   */
  static completePerformanceTracking(
    metrics: PerformanceMetrics, 
    recordCount?: number
  ): PerformanceMetrics {
    metrics.endTime = new Date();
    metrics.duration = metrics.endTime.getTime() - metrics.startTime.getTime();
    
    if (recordCount !== undefined) {
      metrics.recordCount = recordCount;
      metrics.throughput = recordCount / (metrics.duration / 1000); // records per second
    }

    return metrics;
  }

  /**
   * Format error message with context
   */
  static formatError(error: Error, context: Record<string, any>): string {
    const contextStr = Object.entries(context)
      .map(([key, value]) => `${key}=${value}`)
      .join(', ');
    
    return `${error.message} (Context: ${contextStr})`;
  }

  /**
   * Sanitize object for logging (remove sensitive fields)
   */
  static sanitizeForLogging(obj: any): any {
    const sensitiveKeys = ['password', 'secret', 'token', 'key', 'authorization'];
    
    if (typeof obj !== 'object' || obj === null) {
      return obj;
    }

    if (Array.isArray(obj)) {
      return obj.map(item => this.sanitizeForLogging(item));
    }

    const sanitized: any = {};
    for (const [key, value] of Object.entries(obj)) {
      const keyLower = key.toLowerCase();
      if (sensitiveKeys.some(sensitive => keyLower.includes(sensitive))) {
        sanitized[key] = '***REDACTED***';
      } else if (typeof value === 'object') {
        sanitized[key] = this.sanitizeForLogging(value);
      } else {
        sanitized[key] = value;
      }
    }
    
    return sanitized;
  }

  /**
   * Generate correlation ID for request tracking
   */
  static generateCorrelationId(): string {
    return `acronis-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Calculate SLA compliance
   */
  static calculateSLACompliance(
    startTime: Date, 
    endTime: Date, 
    slaMinutes: number
  ): { compliant: boolean; actualMinutes: number; slaMinutes: number } {
    const actualMinutes = (endTime.getTime() - startTime.getTime()) / (1000 * 60);
    
    return {
      compliant: actualMinutes <= slaMinutes,
      actualMinutes,
      slaMinutes,
    };
  }

  /**
   * Batch array into chunks for processing
   */
  static batchArray<T>(array: T[], batchSize: number): T[][] {
    const batches: T[][] = [];
    for (let i = 0; i < array.length; i += batchSize) {
      batches.push(array.slice(i, i + batchSize));
    }
    return batches;
  }

  /**
   * Retry operation with exponential backoff
   */
  static async retryWithBackoff<T>(
    operation: () => Promise<T>,
    maxRetries: number = 3,
    baseDelayMs: number = 1000,
    multiplier: number = 2
  ): Promise<T> {
    let lastError: Error = new Error('Unknown error');
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error as Error;
        
        if (attempt === maxRetries) {
          break;
        }

        const delay = baseDelayMs * Math.pow(multiplier, attempt);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
    
    throw new Error(`Operation failed after ${maxRetries + 1} attempts: ${lastError.message}`);
  }

  /**
   * Deep merge objects
   */
  static deepMerge(target: any, source: any): any {
    if (typeof target !== 'object' || target === null) {
      return source;
    }
    
    if (typeof source !== 'object' || source === null) {
      return target;
    }

    const result = { ...target };
    
    for (const key of Object.keys(source)) {
      if (typeof source[key] === 'object' && source[key] !== null && !Array.isArray(source[key])) {
        result[key] = this.deepMerge(target[key], source[key]);
      } else {
        result[key] = source[key];
      }
    }
    
    return result;
  }

  /**
   * Validate URL format
   */
  static isValidUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Normalize hostname for comparison
   */
  static normalizeHostname(hostname: string): string {
    return hostname.toLowerCase().trim();
  }

  /**
   * Generate webhook URL for customer instance
   */
  static generateWebhookUrl(baseUrl: string, customerId: string): string {
    const cleanBaseUrl = baseUrl.replace(/\/$/, '');
    return `${cleanBaseUrl}/webhooks/acronis/${customerId}`;
  }
}

/**
 * Custom error classes for better error handling
 */
export class AcronisAPIError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly response?: any
  ) {
    super(message);
    this.name = 'AcronisAPIError';
  }
}

export class RevioAPIError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly response?: any
  ) {
    super(message);
    this.name = 'RevioAPIError';
  }
}

export class SyncError extends Error {
  constructor(
    message: string,
    public readonly operation: string,
    public readonly recordId?: string,
    public readonly cause?: Error
  ) {
    super(message);
    this.name = 'SyncError';
  }
}

export class ConfigurationError extends Error {
  constructor(message: string, public readonly field?: string) {
    super(message);
    this.name = 'ConfigurationError';
  }
}

/**
 * Create HTTP client from Prismatic context
 */
export function createHttpClient(context: any): HttpClient {
  return spectralCreateHttpClient(context);
}