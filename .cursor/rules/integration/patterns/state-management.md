# State Management in Prismatic Integrations

## Overview

State management in Prismatic integrations allows you to persist data across flow executions, share information between flows, and maintain integration context over time.

## Types of State

### 1. Instance State

Persistent storage for a specific integration instance. Data persists across all flow executions for that instance.

### 2. Cross-Flow State

Shared state accessible by all flows within an integration instance. Useful for coordination between flows.

### 3. Flow Execution State

Temporary state that exists only during a single flow execution. Automatically cleaned up after execution.

## Instance State Management

### Saving Instance State

```typescript
import { flow } from "@prismatic-io/spectral";

export const syncFlow = flow({
  name: "Data Sync with State Tracking",
  stableKey: "data-sync-with-state",

  onExecution: async (context, params) => {
    const { instanceState, logger } = context;

    try {
      // Get current state
      const currentState = await instanceState.getState();
      const lastSyncTime = currentState.lastSyncTime || "1970-01-01T00:00:00Z";

      logger.info("Starting sync", { lastSyncTime });

      // Perform sync operations
      const syncResult = await performDataSync(context, lastSyncTime);

      // Save updated state
      const newState = {
        lastSyncTime: new Date().toISOString(),
        totalRecordsProcessed:
          (currentState.totalRecordsProcessed || 0) + syncResult.recordCount,
        lastSyncStatus: syncResult.success ? "success" : "error",
        syncHistory: [
          ...(currentState.syncHistory || []).slice(-9), // Keep last 10 entries
          {
            timestamp: new Date().toISOString(),
            status: syncResult.success ? "success" : "error",
            recordCount: syncResult.recordCount,
            duration: syncResult.duration,
          },
        ],
      };

      await instanceState.save(newState);

      logger.info("State updated", newState);

      return Promise.resolve({
        data: {
          success: syncResult.success,
          recordsProcessed: syncResult.recordCount,
          totalRecordsProcessed: newState.totalRecordsProcessed,
        },
      });
    } catch (error) {
      // Save error state
      await instanceState.save({
        ...(await instanceState.getState()),
        lastError: {
          message: error.message,
          timestamp: new Date().toISOString(),
        },
      });

      throw error;
    }
  },
});
```

### Reading Instance State

```typescript
export const statusFlow = flow({
  name: "Get Sync Status",
  stableKey: "get-sync-status",

  onExecution: async (context, params) => {
    const { instanceState } = context;

    // Read current state
    const state = await instanceState.getState();

    return Promise.resolve({
      data: {
        lastSyncTime: state.lastSyncTime,
        totalRecordsProcessed: state.totalRecordsProcessed || 0,
        lastSyncStatus: state.lastSyncStatus || "never-run",
        syncHistory: state.syncHistory || [],
        lastError: state.lastError,
      },
    });
  },
});
```

## Cross-Flow State Management

### Sharing State Between Flows

```typescript
// Flow 1: Producer
export const dataProcessorFlow = flow({
  name: "Data Processor",
  stableKey: "data-processor",

  onExecution: async (context, params) => {
    const { crossFlowState, logger } = context;

    // Process data
    const processedData = await processLargeDataset(context);

    // Share processed data with other flows
    await crossFlowState.save("processed-data", {
      data: processedData,
      timestamp: new Date().toISOString(),
      recordCount: processedData.length,
    });

    // Set processing status
    await crossFlowState.save("processing-status", {
      phase: "completed",
      progress: 100,
      nextStep: "data-distribution",
    });

    logger.info("Data processing completed", {
      recordCount: processedData.length,
    });

    return Promise.resolve({
      data: { success: true, recordCount: processedData.length },
    });
  },
});

// Flow 2: Consumer
export const dataDistributorFlow = flow({
  name: "Data Distributor",
  stableKey: "data-distributor",

  onExecution: async (context, params) => {
    const { crossFlowState, logger } = context;

    // Check if processing is complete
    const status = await crossFlowState.getState("processing-status");

    if (!status || status.phase !== "completed") {
      logger.warn("Data processing not yet complete", { status });
      return Promise.resolve({
        data: { success: false, error: "Waiting for data processing" },
      });
    }

    // Get processed data
    const processedDataState = await crossFlowState.getState("processed-data");

    if (!processedDataState) {
      throw new Error("Processed data not found in cross-flow state");
    }

    const { data: processedData } = processedDataState;

    // Distribute data
    const distributionResult = await distributeData(context, processedData);

    // Update cross-flow status
    await crossFlowState.save("processing-status", {
      phase: "distributed",
      progress: 100,
      completed: true,
    });

    // Clean up shared data (optional)
    await crossFlowState.remove("processed-data");

    return Promise.resolve({
      data: {
        success: true,
        recordsDistributed: distributionResult.count,
      },
    });
  },
});
```

### Coordinating Flow Execution

```typescript
export const coordinatorFlow = flow({
  name: "Multi-Step Process Coordinator",
  stableKey: "process-coordinator",

  onExecution: async (context, params) => {
    const { crossFlowState, invokeFlow, logger } = context;

    // Initialize coordination state
    await crossFlowState.save("coordination", {
      step: 1,
      totalSteps: 3,
      status: "running",
      startTime: new Date().toISOString(),
    });

    try {
      // Step 1: Data extraction
      logger.info("Starting step 1: Data extraction");
      await invokeFlow("extract-data", {});

      await crossFlowState.save("coordination", {
        step: 2,
        totalSteps: 3,
        status: "running",
        step1Complete: true,
      });

      // Step 2: Data transformation
      logger.info("Starting step 2: Data transformation");
      await invokeFlow("transform-data", {});

      await crossFlowState.save("coordination", {
        step: 3,
        totalSteps: 3,
        status: "running",
        step2Complete: true,
      });

      // Step 3: Data loading
      logger.info("Starting step 3: Data loading");
      await invokeFlow("load-data", {});

      // Mark as complete
      await crossFlowState.save("coordination", {
        step: 3,
        totalSteps: 3,
        status: "completed",
        endTime: new Date().toISOString(),
        allStepsComplete: true,
      });

      logger.info("Multi-step process completed successfully");

      return Promise.resolve({
        data: { success: true, message: "All steps completed" },
      });
    } catch (error) {
      // Mark as failed
      await crossFlowState.save("coordination", {
        status: "failed",
        error: error.message,
        failedAt: new Date().toISOString(),
      });

      throw error;
    }
  },
});
```

## State Management Best Practices

### 1. State Structure Design

```typescript
// Good: Well-structured state with clear purpose
const wellStructuredState = {
  // Metadata
  version: "1.0",
  lastUpdated: "2023-01-01T00:00:00Z",

  // Core data
  syncData: {
    lastSyncTime: "2023-01-01T00:00:00Z",
    totalRecords: 1000,
    status: "success",
  },

  // Configuration cache
  cachedConfig: {
    batchSize: 100,
    syncFrequency: "hourly",
    lastConfigUpdate: "2023-01-01T00:00:00Z",
  },

  // Error tracking
  errors: {
    lastError: null,
    errorCount: 0,
    errorHistory: [],
  },
};

// Bad: Flat, unclear state structure
const poorState = {
  time: "2023-01-01T00:00:00Z",
  count: 1000,
  status: "ok",
  error: null,
  config: "some config",
  flag: true,
};
```

### 2. State Versioning and Migration

```typescript
export const versionedStateFlow = flow({
  name: "Versioned State Management",
  stableKey: "versioned-state",

  onExecution: async (context, params) => {
    const { instanceState } = context;

    let state = await instanceState.getState();

    // Handle state migration
    state = await migrateStateIfNeeded(state);

    // Use current state
    await processWithCurrentState(state);

    // Save updated state with version
    await instanceState.save({
      ...state,
      version: "1.2",
      lastUpdated: new Date().toISOString(),
    });
  },
});

async function migrateStateIfNeeded(state) {
  const currentVersion = "1.2";
  const stateVersion = state.version || "1.0";

  if (stateVersion === currentVersion) {
    return state; // No migration needed
  }

  // Migrate from 1.0 to 1.1
  if (stateVersion === "1.0") {
    state = {
      ...state,
      version: "1.1",
      // Add new fields or restructure
      syncHistory: state.history || [],
      settings: {
        batchSize: state.batchSize || 100,
      },
    };
    delete state.history;
    delete state.batchSize;
  }

  // Migrate from 1.1 to 1.2
  if (state.version === "1.1") {
    state = {
      ...state,
      version: "1.2",
      // Further migrations
      errorTracking: {
        enabled: true,
        maxErrors: 10,
        errors: [],
      },
    };
  }

  return state;
}
```

### 3. State Cleanup and Maintenance

```typescript
export const maintenanceFlow = flow({
  name: "State Maintenance",
  stableKey: "state-maintenance",

  onExecution: async (context, params) => {
    const { instanceState, crossFlowState, logger } = context;

    // Clean up old instance state
    const state = await instanceState.getState();

    // Remove old history entries (keep last 50)
    if (state.syncHistory && state.syncHistory.length > 50) {
      state.syncHistory = state.syncHistory.slice(-50);
      logger.info("Cleaned up sync history", {
        kept: state.syncHistory.length,
      });
    }

    // Remove expired temporary data
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 7); // 7 days ago

    if (state.temporaryData) {
      state.temporaryData = state.temporaryData.filter(
        (item) => new Date(item.timestamp) > cutoffDate,
      );
    }

    await instanceState.save(state);

    // Clean up cross-flow state
    const crossFlowKeys = await crossFlowState.getKeys();

    for (const key of crossFlowKeys) {
      if (key.startsWith("temp-")) {
        const data = await crossFlowState.getState(key);
        if (data && data.expiresAt && new Date(data.expiresAt) < new Date()) {
          await crossFlowState.remove(key);
          logger.info("Removed expired cross-flow state", { key });
        }
      }
    }

    return Promise.resolve({
      data: { success: true, cleanupComplete: true },
    });
  },
});
```

### 4. Error Recovery with State

```typescript
export const resilientFlow = flow({
  name: "Resilient Flow with State Recovery",
  stableKey: "resilient-flow",

  onExecution: async (context, params) => {
    const { instanceState, logger } = context;

    let state = await instanceState.getState();

    // Check if we're recovering from a failure
    if (state.lastOperation && state.lastOperation.status === "in-progress") {
      logger.info("Detected incomplete operation, attempting recovery", {
        operation: state.lastOperation,
      });

      // Attempt to resume from where we left off
      switch (state.lastOperation.step) {
        case "data-fetch":
          // Skip data fetch, use cached data
          break;
        case "data-transform":
          // Resume from transformation
          return await resumeTransformation(context, state);
        case "data-save":
          // Resume from save operation
          return await resumeSave(context, state);
      }
    }

    try {
      // Mark operation as starting
      await instanceState.save({
        ...state,
        lastOperation: {
          id: generateOperationId(),
          status: "in-progress",
          step: "data-fetch",
          startTime: new Date().toISOString(),
        },
      });

      // Step 1: Fetch data
      const data = await fetchData(context);

      await instanceState.save({
        ...state,
        lastOperation: {
          ...state.lastOperation,
          step: "data-transform",
          cachedData: data, // Cache for recovery
        },
      });

      // Step 2: Transform data
      const transformedData = await transformData(data);

      await instanceState.save({
        ...state,
        lastOperation: {
          ...state.lastOperation,
          step: "data-save",
          transformedData: transformedData,
        },
      });

      // Step 3: Save data
      const result = await saveData(transformedData);

      // Mark operation as complete
      await instanceState.save({
        ...state,
        lastOperation: {
          ...state.lastOperation,
          status: "completed",
          endTime: new Date().toISOString(),
          result: result,
        },
        // Clear cached data
        cachedData: null,
        transformedData: null,
      });

      return Promise.resolve({ data: result });
    } catch (error) {
      // Mark operation as failed
      await instanceState.save({
        ...state,
        lastOperation: {
          ...state.lastOperation,
          status: "failed",
          error: error.message,
          failedAt: new Date().toISOString(),
        },
      });

      throw error;
    }
  },
});
```

### 5. State Monitoring and Alerting

```typescript
export const monitoringFlow = flow({
  name: "State Monitoring",
  stableKey: "state-monitoring",

  onExecution: async (context, params) => {
    const { instanceState, components, configVars, logger } = context;

    const state = await instanceState.getState();
    const alerts = [];

    // Check for stale data
    if (state.lastSyncTime) {
      const hoursSinceSync =
        (Date.now() - new Date(state.lastSyncTime).getTime()) /
        (1000 * 60 * 60);

      if (hoursSinceSync > 24) {
        alerts.push({
          type: "stale_data",
          message: `No sync in ${Math.round(hoursSinceSync)} hours`,
          severity: hoursSinceSync > 48 ? "critical" : "warning",
        });
      }
    }

    // Check error rate
    if (state.syncHistory) {
      const recentSyncs = state.syncHistory.slice(-10);
      const errorRate =
        recentSyncs.filter((s) => s.status === "error").length /
        recentSyncs.length;

      if (errorRate > 0.5) {
        alerts.push({
          type: "high_error_rate",
          message: `Error rate: ${Math.round(
            errorRate * 100,
          )}% over last 10 syncs`,
          severity: "critical",
        });
      }
    }

    // Check state size
    const stateSize = JSON.stringify(state).length;
    if (stateSize > 1000000) {
      // 1MB
      alerts.push({
        type: "large_state",
        message: `State size: ${Math.round(stateSize / 1024)}KB`,
        severity: "warning",
      });
    }

    // Send alerts if any
    if (alerts.length > 0) {
      await components.notifications.sendAlert({
        connection: configVars["Notification Connection"],
        alerts: alerts,
        instanceId: context.instance.id,
      });

      logger.warn("State monitoring alerts triggered", { alerts });
    }

    return Promise.resolve({
      data: {
        success: true,
        alertsTriggered: alerts.length,
        alerts: alerts,
      },
    });
  },
});
```

## State Performance Considerations

### 1. Optimize State Size

```typescript
// Good: Minimal, focused state
const optimizedState = {
  lastSyncTime: "2023-01-01T00:00:00Z",
  totalRecords: 1000,
  recentErrors: [], // Only keep recent errors
};

// Bad: Storing large amounts of data
const inefficientState = {
  lastSyncTime: "2023-01-01T00:00:00Z",
  allSyncHistory: [], // Thousands of entries
  rawApiResponses: [], // Large response objects
  debugData: {}, // Detailed debug information
};
```

### 2. Use Efficient State Updates

```typescript
// Good: Targeted updates
await instanceState.save({
  ...existingState,
  lastSyncTime: new Date().toISOString(),
  recordCount: existingState.recordCount + newRecords,
});

// Bad: Frequent full state replacement
await instanceState.save(entireStateObject);
```

### 3. Implement State Caching

```typescript
let stateCache = null;
let cacheExpiry = null;

async function getCachedState(instanceState) {
  const now = Date.now();

  if (stateCache && cacheExpiry && now < cacheExpiry) {
    return stateCache; // Return cached state
  }

  // Fetch fresh state
  stateCache = await instanceState.getState();
  cacheExpiry = now + 5 * 60 * 1000; // Cache for 5 minutes

  return stateCache;
}
```
