# Error Handling in Prismatic Integrations

## Overview

Effective error handling is crucial for reliable integrations. This guide covers strategies for handling different types of errors, implementing retry logic, and ensuring graceful degradation.

## Error Categories

### 1. Transient Errors

Temporary failures that may resolve on retry:

- Network timeouts
- Rate limiting
- Temporary service unavailability
- Database connection issues

### 2. Permanent Errors

Errors that won't resolve on retry:

- Authentication failures
- Invalid configuration
- Malformed data
- Missing required fields

### 3. Business Logic Errors

Application-specific errors:

- Data validation failures
- Business rule violations
- Duplicate records
- Missing dependencies

## Basic Error Handling Patterns

### 1. Try-Catch with Logging

```typescript
import { flow } from "@prismatic-io/spectral";

export const basicErrorHandlingFlow = flow({
  name: "Basic Error Handling",
  stableKey: "basic-error-handling",

  onExecution: async (context, params) => {
    const { logger, components, configVars } = context;

    try {
      const result = await components.externalSystem.getData({
        connection: configVars["External System Connection"],
        query: params.query,
      });

      return Promise.resolve({
        data: {
          success: true,
          records: result.data,
        },
      });
    } catch (error) {
      logger.error("Flow execution failed", {
        error: error.message,
        stack: error.stack,
        query: params.query,
        timestamp: new Date().toISOString(),
      });

      // Determine if error is retryable
      if (isRetryableError(error)) {
        // Let Prismatic handle retries by throwing
        throw error;
      } else {
        // Return error state to stop retries
        return Promise.resolve({
          data: {
            success: false,
            error: error.message,
            retryable: false,
          },
        });
      }
    }
  },
});

function isRetryableError(error) {
  // Network-related errors
  if (error.code === "ENOTFOUND" || error.code === "ECONNRESET") {
    return true;
  }

  // HTTP status codes that are retryable
  if (error.response && error.response.status) {
    const retryableStatuses = [408, 429, 502, 503, 504];
    return retryableStatuses.includes(error.response.status);
  }

  // API-specific retryable errors
  if (
    error.message.includes("rate limit") ||
    error.message.includes("timeout") ||
    error.message.includes("temporarily unavailable")
  ) {
    return true;
  }

  return false;
}
```

### 2. Retry Logic with Backoff

```typescript
export const retryWithBackoffFlow = flow({
  name: "Retry with Backoff",
  stableKey: "retry-with-backoff",

  onExecution: async (context, params) => {
    const { logger } = context;

    const maxRetries = 3;
    const baseDelayMs = 1000;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const result = await performOperation(context, params);

        if (attempt > 1) {
          logger.info(`Operation succeeded on attempt ${attempt}`);
        }

        return Promise.resolve({ data: result });
      } catch (error) {
        logger.warn(`Operation failed on attempt ${attempt}`, {
          error: error.message,
          attempt,
          maxRetries,
        });

        if (attempt === maxRetries) {
          // Final attempt failed
          throw error;
        }

        if (!isRetryableError(error)) {
          // Don't retry non-retryable errors
          throw error;
        }

        // Calculate exponential backoff delay
        const delayMs = baseDelayMs * Math.pow(2, attempt - 1);
        const jitterMs = Math.random() * 1000; // Add jitter
        const totalDelay = delayMs + jitterMs;

        logger.info(`Retrying in ${Math.round(totalDelay)}ms`, {
          attempt,
          delayMs: Math.round(totalDelay),
        });

        await sleep(totalDelay);
      }
    }
  },
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
```

### 3. Circuit Breaker Pattern

```typescript
// Simple in-memory circuit breaker (use instance state for persistence)
class CircuitBreaker {
  constructor(failureThreshold = 5, timeoutMs = 60000) {
    this.failureThreshold = failureThreshold;
    this.timeoutMs = timeoutMs;
    this.failureCount = 0;
    this.state = "CLOSED"; // CLOSED, OPEN, HALF_OPEN
    this.nextAttempt = null;
  }

  async execute(operation) {
    if (this.state === "OPEN") {
      if (!this.nextAttempt || Date.now() < this.nextAttempt) {
        throw new Error("Circuit breaker is OPEN");
      }
      this.state = "HALF_OPEN";
    }

    try {
      const result = await operation();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  onSuccess() {
    this.failureCount = 0;
    this.state = "CLOSED";
    this.nextAttempt = null;
  }

  onFailure() {
    this.failureCount++;
    if (this.failureCount >= this.failureThreshold) {
      this.state = "OPEN";
      this.nextAttempt = Date.now() + this.timeoutMs;
    }
  }
}

export const circuitBreakerFlow = flow({
  name: "Circuit Breaker Pattern",
  stableKey: "circuit-breaker",

  onExecution: async (context, params) => {
    const { logger, instanceState } = context;

    // Load circuit breaker state
    const state = await instanceState.getState();
    const circuitBreaker = new CircuitBreaker();

    if (state.circuitBreaker) {
      Object.assign(circuitBreaker, state.circuitBreaker);
    }

    try {
      const result = await circuitBreaker.execute(async () => {
        return await performRiskyOperation(context, params);
      });

      // Save updated circuit breaker state
      await instanceState.save({
        ...state,
        circuitBreaker: {
          failureCount: circuitBreaker.failureCount,
          state: circuitBreaker.state,
          nextAttempt: circuitBreaker.nextAttempt,
        },
      });

      return Promise.resolve({ data: result });
    } catch (error) {
      // Save circuit breaker state even on failure
      await instanceState.save({
        ...state,
        circuitBreaker: {
          failureCount: circuitBreaker.failureCount,
          state: circuitBreaker.state,
          nextAttempt: circuitBreaker.nextAttempt,
        },
      });

      if (error.message === "Circuit breaker is OPEN") {
        logger.warn("Circuit breaker is open, skipping operation");
        return Promise.resolve({
          data: {
            success: false,
            skipped: true,
            reason: "Circuit breaker open",
          },
        });
      }

      throw error;
    }
  },
});
```

## Comprehensive Error Handling Strategy

### 1. Centralized Error Handler

```typescript
export class IntegrationErrorHandler {
  constructor(context) {
    this.context = context;
    this.logger = context.logger;
  }

  async handleError(error, operation, options = {}) {
    const errorInfo = this.analyzeError(error);

    // Log error with context
    this.logger.error(`${operation} failed`, {
      error: error.message,
      errorType: errorInfo.type,
      retryable: errorInfo.retryable,
      statusCode: error.response?.status,
      operation,
      ...options.context,
    });

    // Handle based on error type
    switch (errorInfo.type) {
      case "AUTHENTICATION":
        return await this.handleAuthError(error, operation, options);
      case "RATE_LIMIT":
        return await this.handleRateLimitError(error, operation, options);
      case "VALIDATION":
        return await this.handleValidationError(error, operation, options);
      case "NETWORK":
        return await this.handleNetworkError(error, operation, options);
      default:
        return await this.handleGenericError(error, operation, options);
    }
  }

  analyzeError(error) {
    // Authentication errors
    if (
      error.response?.status === 401 ||
      error.message.includes("unauthorized") ||
      error.message.includes("authentication")
    ) {
      return { type: "AUTHENTICATION", retryable: false };
    }

    // Rate limiting
    if (
      error.response?.status === 429 ||
      error.message.includes("rate limit")
    ) {
      return { type: "RATE_LIMIT", retryable: true };
    }

    // Validation errors
    if (
      error.response?.status === 400 ||
      error.message.includes("validation") ||
      error.message.includes("invalid")
    ) {
      return { type: "VALIDATION", retryable: false };
    }

    // Network errors
    if (
      error.code === "ENOTFOUND" ||
      error.code === "ECONNRESET" ||
      error.response?.status >= 500
    ) {
      return { type: "NETWORK", retryable: true };
    }

    return { type: "GENERIC", retryable: false };
  }

  async handleAuthError(error, operation, options) {
    // Try to refresh token if possible
    if (options.connection && options.refreshToken) {
      try {
        await this.refreshAuthToken(options.connection);
        return { action: "RETRY", message: "Token refreshed" };
      } catch (refreshError) {
        this.logger.error("Token refresh failed", {
          error: refreshError.message,
        });
      }
    }

    return {
      action: "FAIL",
      message: "Authentication failed - check connection credentials",
      userAction: "Please re-authenticate your connection",
    };
  }

  async handleRateLimitError(error, operation, options) {
    // Extract retry-after header if present
    const retryAfter = error.response?.headers["retry-after"];
    const delayMs = retryAfter ? parseInt(retryAfter) * 1000 : 60000;

    return {
      action: "DELAY_AND_RETRY",
      delayMs,
      message: `Rate limited, retry in ${delayMs / 1000}s`,
    };
  }

  async handleValidationError(error, operation, options) {
    // Extract validation details if available
    const validationDetails =
      error.response?.data?.errors ||
      error.response?.data?.message ||
      error.message;

    return {
      action: "FAIL",
      message: "Data validation failed",
      details: validationDetails,
      userAction: "Please check your data and configuration",
    };
  }

  async handleNetworkError(error, operation, options) {
    return {
      action: "RETRY",
      message: "Network error occurred",
      retryable: true,
    };
  }

  async handleGenericError(error, operation, options) {
    return {
      action: "FAIL",
      message: error.message,
      retryable: false,
    };
  }
}
```

### 2. Error-Resilient Flow Implementation

```typescript
export const resilientDataSyncFlow = flow({
  name: "Resilient Data Sync",
  stableKey: "resilient-data-sync",

  onExecution: async (context, params) => {
    const { logger, components, configVars, instanceState } = context;
    const errorHandler = new IntegrationErrorHandler(context);

    const syncResults = {
      success: 0,
      failed: 0,
      errors: [],
      totalRecords: 0,
    };

    try {
      // Get data with error handling
      let sourceData;
      try {
        sourceData = await components.sourceSystem.getData({
          connection: configVars["Source Connection"],
          limit: 1000,
        });
      } catch (error) {
        const errorResponse = await errorHandler.handleError(
          error,
          "fetch_source_data",
          { connection: configVars["Source Connection"] },
        );

        if (errorResponse.action === "FAIL") {
          throw new Error(`Data fetch failed: ${errorResponse.message}`);
        }

        if (errorResponse.action === "DELAY_AND_RETRY") {
          await sleep(errorResponse.delayMs);
          sourceData = await components.sourceSystem.getData({
            connection: configVars["Source Connection"],
            limit: 1000,
          });
        }
      }

      syncResults.totalRecords = sourceData.data.length;

      // Process records with individual error handling
      for (const record of sourceData.data) {
        try {
          await components.targetSystem.createOrUpdate({
            connection: configVars["Target Connection"],
            data: record,
          });

          syncResults.success++;
        } catch (error) {
          syncResults.failed++;

          const errorResponse = await errorHandler.handleError(
            error,
            "sync_record",
            {
              recordId: record.id,
              connection: configVars["Target Connection"],
            },
          );

          // Store error details
          syncResults.errors.push({
            recordId: record.id,
            error: errorResponse.message,
            retryable: errorResponse.action === "RETRY",
            timestamp: new Date().toISOString(),
          });

          // For individual record failures, continue processing
          logger.warn("Record sync failed", {
            recordId: record.id,
            error: errorResponse.message,
          });
        }
      }

      // Save sync results to state
      const state = await instanceState.getState();
      await instanceState.save({
        ...state,
        lastSync: {
          timestamp: new Date().toISOString(),
          results: syncResults,
        },
      });

      // Determine overall success
      const successRate = syncResults.success / syncResults.totalRecords;
      const overallSuccess = successRate >= 0.9; // 90% success threshold

      if (!overallSuccess) {
        logger.warn("Sync completed with high error rate", {
          successRate: Math.round(successRate * 100),
          results: syncResults,
        });
      }

      return Promise.resolve({
        data: {
          success: overallSuccess,
          results: syncResults,
          successRate: Math.round(successRate * 100),
        },
      });
    } catch (error) {
      // Fatal error that prevents entire operation
      syncResults.errors.push({
        error: error.message,
        fatal: true,
        timestamp: new Date().toISOString(),
      });

      // Save error state
      const state = await instanceState.getState();
      await instanceState.save({
        ...state,
        lastSync: {
          timestamp: new Date().toISOString(),
          results: syncResults,
          fatalError: error.message,
        },
      });

      return Promise.resolve({
        data: {
          success: false,
          results: syncResults,
          fatalError: error.message,
        },
      });
    }
  },
});
```

### 3. Error Recovery and Compensation

```typescript
export const compensatingFlow = flow({
  name: "Compensating Transaction Flow",
  stableKey: "compensating-transaction",

  onExecution: async (context, params) => {
    const { logger, components, configVars, instanceState } = context;

    const operations = [];
    let compensation = [];

    try {
      // Step 1: Create record in System A
      const recordA = await components.systemA.createRecord({
        connection: configVars["System A Connection"],
        data: params.recordData,
      });

      operations.push({
        step: 1,
        operation: "create_system_a",
        id: recordA.data.id,
      });
      compensation.unshift(async () => {
        await components.systemA.deleteRecord({
          connection: configVars["System A Connection"],
          id: recordA.data.id,
        });
      });

      // Step 2: Create related record in System B
      const recordB = await components.systemB.createRecord({
        connection: configVars["System B Connection"],
        data: {
          ...params.relatedData,
          systemAId: recordA.data.id,
        },
      });

      operations.push({
        step: 2,
        operation: "create_system_b",
        id: recordB.data.id,
      });
      compensation.unshift(async () => {
        await components.systemB.deleteRecord({
          connection: configVars["System B Connection"],
          id: recordB.data.id,
        });
      });

      // Step 3: Update System A with System B reference
      await components.systemA.updateRecord({
        connection: configVars["System A Connection"],
        id: recordA.data.id,
        data: { linkedRecordId: recordB.data.id },
      });

      operations.push({ step: 3, operation: "link_records" });

      logger.info("All operations completed successfully", { operations });

      return Promise.resolve({
        data: {
          success: true,
          recordAId: recordA.data.id,
          recordBId: recordB.data.id,
          operations,
        },
      });
    } catch (error) {
      logger.error("Operation failed, executing compensation", {
        error: error.message,
        operations,
        compensationSteps: compensation.length,
      });

      // Execute compensation in reverse order
      for (const compensate of compensation) {
        try {
          await compensate();
          logger.info("Compensation step executed");
        } catch (compensationError) {
          logger.error("Compensation step failed", {
            error: compensationError.message,
          });
          // Continue with other compensation steps
        }
      }

      return Promise.resolve({
        data: {
          success: false,
          error: error.message,
          operations,
          compensationExecuted: true,
        },
      });
    }
  },
});
```

## Error Monitoring and Alerting

### 1. Error Tracking Flow

```typescript
export const errorTrackingFlow = flow({
  name: "Error Tracking and Alerting",
  stableKey: "error-tracking",

  onExecution: async (context, params) => {
    const { logger, instanceState, components, configVars } = context;

    const state = await instanceState.getState();
    const errorStats = state.errorStats || {
      totalErrors: 0,
      recentErrors: [],
      errorsByType: {},
      lastAlertSent: null,
    };

    // Analyze recent errors
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    // Clean up old errors (keep last 24 hours)
    errorStats.recentErrors = errorStats.recentErrors.filter(
      (error) => new Date(error.timestamp) > oneHourAgo,
    );

    // Check error rate
    const recentErrorCount = errorStats.recentErrors.length;
    const errorRate = recentErrorCount; // errors per hour

    // Alert thresholds
    const shouldAlert =
      errorRate > 10 || // More than 10 errors per hour
      (errorStats.lastAlertSent &&
        now.getTime() - new Date(errorStats.lastAlertSent).getTime() >
          4 * 60 * 60 * 1000); // No alert in 4 hours

    if (shouldAlert) {
      // Group errors by type for better reporting
      const errorGroups = {};
      errorStats.recentErrors.forEach((error) => {
        const key = error.type || "unknown";
        errorGroups[key] = (errorGroups[key] || 0) + 1;
      });

      // Send alert
      await components.notifications.sendAlert({
        connection: configVars["Notification Connection"],
        alert: {
          type: "integration_errors",
          severity: errorRate > 20 ? "critical" : "warning",
          summary: `${recentErrorCount} errors in the last hour`,
          details: {
            errorRate,
            errorGroups,
            integrationName: context.integration.name,
            instanceId: context.instance.id,
          },
        },
      });

      errorStats.lastAlertSent = now.toISOString();
      logger.info("Error alert sent", { errorRate, errorGroups });
    }

    // Save updated error stats
    await instanceState.save({
      ...state,
      errorStats,
    });

    return Promise.resolve({
      data: {
        success: true,
        errorRate,
        alertSent: shouldAlert,
      },
    });
  },
});
```

### 2. Error Recovery Flow

```typescript
export const errorRecoveryFlow = flow({
  name: "Automatic Error Recovery",
  stableKey: "error-recovery",

  onExecution: async (context, params) => {
    const { logger, instanceState, invokeFlow } = context;

    const state = await instanceState.getState();
    const failedOperations = state.failedOperations || [];

    if (failedOperations.length === 0) {
      return Promise.resolve({
        data: { success: true, message: "No failed operations to recover" },
      });
    }

    const recoveryResults = [];

    for (const operation of failedOperations) {
      // Check if operation is eligible for recovery
      const timeSinceFailure =
        Date.now() - new Date(operation.failedAt).getTime();
      const minRecoveryDelay = 30 * 60 * 1000; // 30 minutes

      if (timeSinceFailure < minRecoveryDelay) {
        continue; // Too soon to retry
      }

      if (operation.retryCount >= 3) {
        continue; // Too many retries
      }

      try {
        logger.info("Attempting error recovery", {
          operationId: operation.id,
          type: operation.type,
          retryCount: operation.retryCount,
        });

        // Retry the operation
        const result = await invokeFlow(operation.flowName, operation.params);

        if (result.data.success) {
          recoveryResults.push({
            operationId: operation.id,
            status: "recovered",
            recoveredAt: new Date().toISOString(),
          });

          // Remove from failed operations
          const index = failedOperations.findIndex(
            (op) => op.id === operation.id,
          );
          if (index > -1) {
            failedOperations.splice(index, 1);
          }

          logger.info("Operation recovered successfully", {
            operationId: operation.id,
          });
        }
      } catch (error) {
        // Update retry count
        operation.retryCount = (operation.retryCount || 0) + 1;
        operation.lastRetryAt = new Date().toISOString();
        operation.lastError = error.message;

        recoveryResults.push({
          operationId: operation.id,
          status: "retry_failed",
          error: error.message,
          retryCount: operation.retryCount,
        });

        logger.warn("Operation recovery failed", {
          operationId: operation.id,
          retryCount: operation.retryCount,
          error: error.message,
        });
      }
    }

    // Save updated state
    await instanceState.save({
      ...state,
      failedOperations,
    });

    return Promise.resolve({
      data: {
        success: true,
        recoveryResults,
        remainingFailedOperations: failedOperations.length,
      },
    });
  },
});
```
