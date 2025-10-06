# Data Synchronization Patterns in Prismatic Integrations

## Overview

This guide covers patterns for efficiently synchronizing data between systems, handling large datasets, implementing pagination, and managing data transformations in Prismatic integrations.

## Data Sync Strategies

### 1. Full Synchronization

Complete data replacement - replaces all target data with source data.

### 2. Incremental Synchronization

Only sync changes since last sync - more efficient for large datasets.

### 3. Real-time Synchronization

Immediate sync of individual changes via webhooks or events.

### 4. Bi-directional Synchronization

Two-way sync with conflict resolution.

## Basic Data Sync Patterns

### 1. Simple Full Sync

```typescript
import { flow } from "@prismatic-io/spectral";

export const fullSyncFlow = flow({
  name: "Full Data Sync",
  stableKey: "full-data-sync",

  onExecution: async (context, params) => {
    const { logger, components, configVars } = context;

    try {
      logger.info("Starting full data sync");

      // 1. Fetch all data from source
      const sourceData = await components.sourceSystem.getAllRecords({
        connection: configVars["Source Connection"],
      });

      logger.info(`Fetched ${sourceData.data.length} records from source`);

      // 2. Transform data for target system
      const transformedData = sourceData.data.map((record) =>
        transformRecord(record),
      );

      // 3. Clear existing data in target (if required)
      await components.targetSystem.clearAllRecords({
        connection: configVars["Target Connection"],
      });

      // 4. Bulk insert into target system
      const syncResult = await components.targetSystem.bulkInsert({
        connection: configVars["Target Connection"],
        records: transformedData,
      });

      logger.info("Full sync completed", {
        sourceRecords: sourceData.data.length,
        targetRecords: syncResult.data.insertedCount,
      });

      return Promise.resolve({
        data: {
          success: true,
          syncType: "full",
          recordsProcessed: sourceData.data.length,
          recordsInserted: syncResult.data.insertedCount,
        },
      });
    } catch (error) {
      logger.error("Full sync failed", { error: error.message });
      throw error;
    }
  },
});

function transformRecord(sourceRecord) {
  return {
    id: sourceRecord.id,
    name: sourceRecord.full_name,
    email: sourceRecord.email_address,
    phone: sourceRecord.phone_number,
    // Add other field mappings
  };
}
```

### 2. Incremental Sync with Timestamps

```typescript
export const incrementalSyncFlow = flow({
  name: "Incremental Data Sync",
  stableKey: "incremental-data-sync",

  onExecution: async (context, params) => {
    const { logger, components, configVars, instanceState } = context;

    try {
      // Get last sync timestamp from state
      const state = await instanceState.getState();
      const lastSyncTime = state.lastSyncTime || "1970-01-01T00:00:00Z";

      logger.info("Starting incremental sync", { lastSyncTime });

      // Fetch only changed records since last sync
      const changedData = await components.sourceSystem.getModifiedRecords({
        connection: configVars["Source Connection"],
        modifiedSince: lastSyncTime,
        limit: 1000,
      });

      if (changedData.data.length === 0) {
        logger.info("No changes detected since last sync");
        return Promise.resolve({
          data: {
            success: true,
            syncType: "incremental",
            recordsProcessed: 0,
            message: "No changes to sync",
          },
        });
      }

      logger.info(`Found ${changedData.data.length} changed records`);

      // Process changes
      const syncResults = {
        created: 0,
        updated: 0,
        deleted: 0,
        errors: 0,
      };

      for (const record of changedData.data) {
        try {
          switch (record.operation) {
            case "CREATE":
            case "UPDATE":
              await components.targetSystem.upsertRecord({
                connection: configVars["Target Connection"],
                record: transformRecord(record),
              });
              syncResults[
                record.operation === "CREATE" ? "created" : "updated"
              ]++;
              break;

            case "DELETE":
              await components.targetSystem.deleteRecord({
                connection: configVars["Target Connection"],
                id: record.id,
              });
              syncResults.deleted++;
              break;
          }
        } catch (error) {
          logger.warn("Failed to sync record", {
            recordId: record.id,
            operation: record.operation,
            error: error.message,
          });
          syncResults.errors++;
        }
      }

      // Update last sync time
      const currentTime = new Date().toISOString();
      await instanceState.save({
        ...state,
        lastSyncTime: currentTime,
        lastSyncResults: syncResults,
      });

      logger.info("Incremental sync completed", syncResults);

      return Promise.resolve({
        data: {
          success: syncResults.errors === 0,
          syncType: "incremental",
          results: syncResults,
          totalProcessed: changedData.data.length,
        },
      });
    } catch (error) {
      logger.error("Incremental sync failed", { error: error.message });
      throw error;
    }
  },
});
```

### 3. Paginated Data Sync

```typescript
export const paginatedSyncFlow = flow({
  name: "Paginated Data Sync",
  stableKey: "paginated-data-sync",

  onExecution: async (context, params) => {
    const { logger, components, configVars } = context;

    const pageSize = parseInt(configVars["Page Size"]) || 100;
    let totalProcessed = 0;
    let currentPage = 1;
    let hasMorePages = true;

    try {
      logger.info("Starting paginated sync", { pageSize });

      while (hasMorePages) {
        logger.info(`Processing page ${currentPage}`);

        // Fetch page of data
        const pageData = await components.sourceSystem.getRecords({
          connection: configVars["Source Connection"],
          page: currentPage,
          limit: pageSize,
        });

        if (!pageData.data || pageData.data.length === 0) {
          hasMorePages = false;
          break;
        }

        // Transform and sync page data
        const transformedRecords = pageData.data.map((record) =>
          transformRecord(record),
        );

        // Process in smaller batches if needed
        const batchSize = 50;
        for (let i = 0; i < transformedRecords.length; i += batchSize) {
          const batch = transformedRecords.slice(i, i + batchSize);

          await components.targetSystem.batchUpsert({
            connection: configVars["Target Connection"],
            records: batch,
          });

          totalProcessed += batch.length;

          // Log progress
          if (totalProcessed % 100 === 0) {
            logger.info(`Processed ${totalProcessed} records`);
          }
        }

        // Check if this was the last page
        hasMorePages = pageData.data.length === pageSize;
        currentPage++;

        // Add small delay to avoid overwhelming APIs
        if (hasMorePages) {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      }

      logger.info("Paginated sync completed", {
        totalPages: currentPage - 1,
        totalRecords: totalProcessed,
      });

      return Promise.resolve({
        data: {
          success: true,
          syncType: "paginated",
          totalPages: currentPage - 1,
          recordsProcessed: totalProcessed,
        },
      });
    } catch (error) {
      logger.error("Paginated sync failed", {
        error: error.message,
        processedSoFar: totalProcessed,
        currentPage,
      });
      throw error;
    }
  },
});
```

## Advanced Sync Patterns

### 1. Bidirectional Sync with Conflict Resolution

```typescript
export const bidirectionalSyncFlow = flow({
  name: "Bidirectional Sync with Conflict Resolution",
  stableKey: "bidirectional-sync",

  onExecution: async (context, params) => {
    const { logger, components, configVars, instanceState } = context;

    try {
      const state = await instanceState.getState();
      const lastSyncTime = state.lastSyncTime || "1970-01-01T00:00:00Z";

      logger.info("Starting bidirectional sync", { lastSyncTime });

      // Get changes from both systems
      const [systemAChanges, systemBChanges] = await Promise.all([
        components.systemA.getModifiedRecords({
          connection: configVars["System A Connection"],
          modifiedSince: lastSyncTime,
        }),
        components.systemB.getModifiedRecords({
          connection: configVars["System B Connection"],
          modifiedSince: lastSyncTime,
        }),
      ]);

      logger.info("Retrieved changes", {
        systemAChanges: systemAChanges.data.length,
        systemBChanges: systemBChanges.data.length,
      });

      // Create maps for conflict detection
      const systemAMap = new Map();
      const systemBMap = new Map();

      systemAChanges.data.forEach((record) => {
        systemAMap.set(record.id, record);
      });

      systemBChanges.data.forEach((record) => {
        systemBMap.set(record.id, record);
      });

      const conflicts = [];
      const syncResults = {
        systemA: { synced: 0, conflicts: 0 },
        systemB: { synced: 0, conflicts: 0 },
      };

      // Process System A changes
      for (const record of systemAChanges.data) {
        const conflictingRecord = systemBMap.get(record.id);

        if (conflictingRecord) {
          // Conflict detected
          const resolution = await resolveConflict(
            record,
            conflictingRecord,
            configVars,
          );
          conflicts.push({
            recordId: record.id,
            resolution: resolution.action,
            winner: resolution.winner,
          });

          if (resolution.action === "merge") {
            // Apply merged record to both systems
            await Promise.all([
              components.systemA.updateRecord({
                connection: configVars["System A Connection"],
                record: resolution.mergedRecord,
              }),
              components.systemB.updateRecord({
                connection: configVars["System B Connection"],
                record: transformForSystemB(resolution.mergedRecord),
              }),
            ]);
          }

          syncResults.systemA.conflicts++;
        } else {
          // No conflict, sync to System B
          await components.systemB.upsertRecord({
            connection: configVars["System B Connection"],
            record: transformForSystemB(record),
          });
          syncResults.systemA.synced++;
        }
      }

      // Process System B changes (excluding conflicts already handled)
      for (const record of systemBChanges.data) {
        if (!systemAMap.has(record.id)) {
          // No conflict, sync to System A
          await components.systemA.upsertRecord({
            connection: configVars["System A Connection"],
            record: transformForSystemA(record),
          });
          syncResults.systemB.synced++;
        }
      }

      // Update sync timestamp
      await instanceState.save({
        ...state,
        lastSyncTime: new Date().toISOString(),
        lastBidirectionalSync: {
          timestamp: new Date().toISOString(),
          results: syncResults,
          conflicts: conflicts,
        },
      });

      logger.info("Bidirectional sync completed", {
        results: syncResults,
        conflictsResolved: conflicts.length,
      });

      return Promise.resolve({
        data: {
          success: true,
          syncType: "bidirectional",
          results: syncResults,
          conflicts: conflicts,
        },
      });
    } catch (error) {
      logger.error("Bidirectional sync failed", { error: error.message });
      throw error;
    }
  },
});

async function resolveConflict(recordA, recordB, configVars) {
  const conflictResolution =
    configVars["Conflict Resolution"] || "most-recent-wins";

  switch (conflictResolution) {
    case "system-a-wins":
      return { action: "use", winner: "systemA", record: recordA };

    case "system-b-wins":
      return { action: "use", winner: "systemB", record: recordB };

    case "most-recent-wins":
      const aTime = new Date(recordA.modifiedAt);
      const bTime = new Date(recordB.modifiedAt);
      return aTime > bTime
        ? { action: "use", winner: "systemA", record: recordA }
        : { action: "use", winner: "systemB", record: recordB };

    case "merge":
      return {
        action: "merge",
        winner: "merged",
        mergedRecord: mergeRecords(recordA, recordB),
      };

    default:
      // Default to most recent
      const defaultATime = new Date(recordA.modifiedAt);
      const defaultBTime = new Date(recordB.modifiedAt);
      return defaultATime > defaultBTime
        ? { action: "use", winner: "systemA", record: recordA }
        : { action: "use", winner: "systemB", record: recordB };
  }
}

function mergeRecords(recordA, recordB) {
  // Simple merge strategy - use most recent value for each field
  const merged = { ...recordA };

  Object.keys(recordB).forEach((key) => {
    if (
      recordB[key] &&
      (!recordA[key] ||
        new Date(recordB.modifiedAt) > new Date(recordA.modifiedAt))
    ) {
      merged[key] = recordB[key];
    }
  });

  merged.modifiedAt = new Date().toISOString();
  return merged;
}
```

### 2. Delta Sync with Change Tracking

```typescript
export const deltaSyncFlow = flow({
  name: "Delta Sync with Change Tracking",
  stableKey: "delta-sync",

  onExecution: async (context, params) => {
    const { logger, components, configVars, instanceState } = context;

    try {
      const state = await instanceState.getState();
      const lastSyncTimestamp = state.lastSyncTimestamp || 0;

      logger.info("Starting delta sync", { lastSyncTimestamp });

      // Get delta/changes since last sync
      const deltaResponse = await components.sourceSystem.getDelta({
        connection: configVars["Source Connection"],
        since: lastSyncTimestamp,
        includeDeleted: true,
      });

      const { changes, timestamp: newSyncTimestamp } = deltaResponse.data;

      if (changes.length === 0) {
        logger.info("No changes in delta");
        return Promise.resolve({
          data: {
            success: true,
            syncType: "delta",
            changesProcessed: 0,
            message: "No changes to process",
          },
        });
      }

      logger.info(`Processing ${changes.length} changes`);

      // Group changes by operation type
      const changesByType = {
        created: changes.filter((c) => c.operation === "CREATE"),
        updated: changes.filter((c) => c.operation === "UPDATE"),
        deleted: changes.filter((c) => c.operation === "DELETE"),
      };

      const results = {
        created: 0,
        updated: 0,
        deleted: 0,
        errors: [],
      };

      // Process creates
      if (changesByType.created.length > 0) {
        const createRecords = changesByType.created.map((c) =>
          transformRecord(c.record),
        );

        try {
          const createResult = await components.targetSystem.batchCreate({
            connection: configVars["Target Connection"],
            records: createRecords,
          });
          results.created = createResult.data.successCount || 0;
        } catch (error) {
          results.errors.push(`Batch create failed: ${error.message}`);
        }
      }

      // Process updates
      for (const change of changesByType.updated) {
        try {
          await components.targetSystem.updateRecord({
            connection: configVars["Target Connection"],
            id: change.record.id,
            record: transformRecord(change.record),
          });
          results.updated++;
        } catch (error) {
          results.errors.push(
            `Update failed for ${change.record.id}: ${error.message}`,
          );
        }
      }

      // Process deletes
      if (changesByType.deleted.length > 0) {
        const deleteIds = changesByType.deleted.map((c) => c.record.id);

        try {
          const deleteResult = await components.targetSystem.batchDelete({
            connection: configVars["Target Connection"],
            ids: deleteIds,
          });
          results.deleted = deleteResult.data.deletedCount || 0;
        } catch (error) {
          results.errors.push(`Batch delete failed: ${error.message}`);
        }
      }

      // Update sync state with new timestamp
      await instanceState.save({
        ...state,
        lastSyncTimestamp: newSyncTimestamp,
        lastDeltaSync: {
          timestamp: new Date().toISOString(),
          results: results,
          changesProcessed: changes.length,
        },
      });

      logger.info("Delta sync completed", {
        results,
        newSyncTimestamp,
      });

      return Promise.resolve({
        data: {
          success: results.errors.length === 0,
          syncType: "delta",
          results: results,
          changesProcessed: changes.length,
          newSyncTimestamp,
        },
      });
    } catch (error) {
      logger.error("Delta sync failed", { error: error.message });
      throw error;
    }
  },
});
```

### 3. Chunked Processing for Large Datasets

```typescript
export const chunkedSyncFlow = flow({
  name: "Chunked Data Processing",
  stableKey: "chunked-sync",

  onExecution: async (context, params) => {
    const { logger, components, configVars, instanceState } = context;

    const chunkSize = parseInt(configVars["Chunk Size"]) || 1000;
    const processingDelay = parseInt(configVars["Processing Delay MS"]) || 100;

    try {
      logger.info("Starting chunked sync", { chunkSize, processingDelay });

      // Get total count first to track progress
      const countResponse = await components.sourceSystem.getRecordCount({
        connection: configVars["Source Connection"],
      });

      const totalRecords = countResponse.data.count;
      let processedRecords = 0;
      let offset = 0;

      logger.info(`Total records to process: ${totalRecords}`);

      const state = await instanceState.getState();
      const chunkResults = [];

      while (processedRecords < totalRecords) {
        const remainingRecords = totalRecords - processedRecords;
        const currentChunkSize = Math.min(chunkSize, remainingRecords);

        logger.info(
          `Processing chunk: ${offset + 1} - ${offset + currentChunkSize}`,
        );

        try {
          // Fetch chunk
          const chunkData = await components.sourceSystem.getRecords({
            connection: configVars["Source Connection"],
            limit: currentChunkSize,
            offset: offset,
          });

          if (!chunkData.data || chunkData.data.length === 0) {
            logger.warn("Received empty chunk, ending processing");
            break;
          }

          // Transform chunk data
          const transformedChunk = chunkData.data.map((record) =>
            transformRecord(record),
          );

          // Process chunk
          const chunkResult = await components.targetSystem.batchUpsert({
            connection: configVars["Target Connection"],
            records: transformedChunk,
          });

          const chunkSummary = {
            chunkNumber: Math.floor(offset / chunkSize) + 1,
            recordsInChunk: chunkData.data.length,
            recordsProcessed:
              chunkResult.data.processedCount || chunkData.data.length,
            errors: chunkResult.data.errors || [],
          };

          chunkResults.push(chunkSummary);
          processedRecords += chunkData.data.length;
          offset += chunkSize;

          // Update progress in state
          await instanceState.save({
            ...state,
            chunkProgress: {
              totalRecords,
              processedRecords,
              currentChunk: chunkSummary.chunkNumber,
              lastUpdated: new Date().toISOString(),
            },
          });

          // Log progress
          const progressPercent = Math.round(
            (processedRecords / totalRecords) * 100,
          );
          logger.info(
            `Chunk processed: ${processedRecords}/${totalRecords} (${progressPercent}%)`,
          );

          // Delay between chunks to avoid overwhelming target system
          if (processedRecords < totalRecords && processingDelay > 0) {
            await new Promise((resolve) =>
              setTimeout(resolve, processingDelay),
            );
          }
        } catch (chunkError) {
          logger.error(`Chunk processing failed`, {
            chunkNumber: Math.floor(offset / chunkSize) + 1,
            offset,
            error: chunkError.message,
          });

          chunkResults.push({
            chunkNumber: Math.floor(offset / chunkSize) + 1,
            recordsInChunk: 0,
            recordsProcessed: 0,
            errors: [chunkError.message],
            failed: true,
          });

          // Continue with next chunk
          offset += chunkSize;
        }
      }

      // Calculate final results
      const totalErrors = chunkResults.reduce(
        (sum, chunk) => sum + (chunk.errors?.length || 0),
        0,
      );
      const successfulChunks = chunkResults.filter(
        (chunk) => !chunk.failed,
      ).length;

      // Clear progress from state and save final results
      await instanceState.save({
        ...state,
        chunkProgress: null,
        lastChunkedSync: {
          timestamp: new Date().toISOString(),
          totalRecords,
          processedRecords,
          totalChunks: chunkResults.length,
          successfulChunks,
          totalErrors,
          chunkResults: chunkResults.slice(-10), // Keep last 10 chunk results
        },
      });

      logger.info("Chunked sync completed", {
        totalRecords,
        processedRecords,
        successfulChunks,
        totalErrors,
      });

      return Promise.resolve({
        data: {
          success: totalErrors === 0,
          syncType: "chunked",
          totalRecords,
          processedRecords,
          totalChunks: chunkResults.length,
          successfulChunks,
          totalErrors,
          summary: chunkResults,
        },
      });
    } catch (error) {
      logger.error("Chunked sync failed", { error: error.message });

      // Clear progress state on failure
      const state = await instanceState.getState();
      await instanceState.save({
        ...state,
        chunkProgress: null,
      });

      throw error;
    }
  },
});
```

## Data Transformation Patterns

### 1. Field Mapping and Transformation

```typescript
class DataTransformer {
  constructor(fieldMappings, transformations = {}) {
    this.fieldMappings = fieldMappings;
    this.transformations = transformations;
  }

  transform(sourceRecord) {
    const transformed = {};

    // Apply field mappings
    Object.entries(this.fieldMappings).forEach(([sourceField, targetField]) => {
      if (sourceRecord[sourceField] !== undefined) {
        transformed[targetField] = sourceRecord[sourceField];
      }
    });

    // Apply custom transformations
    Object.entries(this.transformations).forEach(([field, transformFn]) => {
      if (transformed[field] !== undefined) {
        transformed[field] = transformFn(transformed[field], sourceRecord);
      }
    });

    return transformed;
  }

  batchTransform(records) {
    return records.map((record) => this.transform(record));
  }
}

// Usage in flow
export const transformedSyncFlow = flow({
  name: "Data Sync with Transformation",
  stableKey: "transformed-sync",

  onExecution: async (context, params) => {
    const { logger, components, configVars } = context;

    // Define field mappings
    const fieldMappings = {
      first_name: "firstName",
      last_name: "lastName",
      email_address: "email",
      phone_number: "phone",
      created_date: "createdAt",
    };

    // Define custom transformations
    const transformations = {
      email: (email) => email.toLowerCase().trim(),
      phone: (phone) => phone.replace(/\D/g, ""), // Remove non-digits
      createdAt: (dateString) => new Date(dateString).toISOString(),
      fullName: (value, sourceRecord) =>
        `${sourceRecord.first_name} ${sourceRecord.last_name}`,
    };

    const transformer = new DataTransformer(fieldMappings, transformations);

    try {
      const sourceData = await components.sourceSystem.getRecords({
        connection: configVars["Source Connection"],
        limit: 1000,
      });

      // Transform all records
      const transformedRecords = transformer.batchTransform(sourceData.data);

      // Sync to target
      const syncResult = await components.targetSystem.batchUpsert({
        connection: configVars["Target Connection"],
        records: transformedRecords,
      });

      return Promise.resolve({
        data: {
          success: true,
          recordsTransformed: transformedRecords.length,
          recordsSynced: syncResult.data.processedCount,
        },
      });
    } catch (error) {
      logger.error("Transformed sync failed", { error: error.message });
      throw error;
    }
  },
});
```

## Performance Optimization

### 1. Batch Processing Best Practices

```typescript
export const optimizedBatchSyncFlow = flow({
  name: "Optimized Batch Sync",
  stableKey: "optimized-batch-sync",

  onExecution: async (context, params) => {
    const { logger, components, configVars } = context;

    const optimalBatchSize = await determineBatchSize(context);
    const maxConcurrentBatches = 3;

    try {
      const sourceData = await components.sourceSystem.getRecords({
        connection: configVars["Source Connection"],
      });

      // Split into batches
      const batches = [];
      for (let i = 0; i < sourceData.data.length; i += optimalBatchSize) {
        batches.push(sourceData.data.slice(i, i + optimalBatchSize));
      }

      logger.info(
        `Processing ${batches.length} batches with size ${optimalBatchSize}`,
      );

      // Process batches with controlled concurrency
      const results = [];
      for (let i = 0; i < batches.length; i += maxConcurrentBatches) {
        const batchGroup = batches.slice(i, i + maxConcurrentBatches);

        const groupResults = await Promise.allSettled(
          batchGroup.map(async (batch, index) => {
            const transformedBatch = batch.map((record) =>
              transformRecord(record),
            );

            return await components.targetSystem.batchUpsert({
              connection: configVars["Target Connection"],
              records: transformedBatch,
            });
          }),
        );

        results.push(...groupResults);
      }

      // Analyze results
      const successful = results.filter((r) => r.status === "fulfilled").length;
      const failed = results.filter((r) => r.status === "rejected").length;

      logger.info("Optimized batch sync completed", {
        totalBatches: batches.length,
        successful,
        failed,
        optimalBatchSize,
      });

      return Promise.resolve({
        data: {
          success: failed === 0,
          totalBatches: batches.length,
          successful,
          failed,
          optimalBatchSize,
        },
      });
    } catch (error) {
      logger.error("Optimized batch sync failed", { error: error.message });
      throw error;
    }
  },
});

async function determineBatchSize(context) {
  // This could be dynamic based on API limits, historical performance, etc.
  const { configVars } = context;

  const configuredSize = parseInt(configVars["Batch Size"]);
  if (configuredSize && configuredSize > 0) {
    return Math.min(configuredSize, 500); // Cap at 500
  }

  // Default optimization based on system
  return 100;
}
```

### 2. Memory-Efficient Streaming

```typescript
export const streamingSyncFlow = flow({
  name: "Memory-Efficient Streaming Sync",
  stableKey: "streaming-sync",

  onExecution: async (context, params) => {
    const { logger, components, configVars } = context;

    let totalProcessed = 0;
    let hasMore = true;
    let cursor = null;

    try {
      logger.info("Starting streaming sync");

      while (hasMore) {
        // Fetch next batch using cursor
        const batchResponse = await components.sourceSystem.getRecordsBatch({
          connection: configVars["Source Connection"],
          cursor: cursor,
          batchSize: 100,
        });

        const { records, nextCursor, hasMoreRecords } = batchResponse.data;

        if (records.length === 0) {
          break;
        }

        // Process batch immediately (don't accumulate in memory)
        const transformedRecords = records.map((record) =>
          transformRecord(record),
        );

        await components.targetSystem.batchUpsert({
          connection: configVars["Target Connection"],
          records: transformedRecords,
        });

        totalProcessed += records.length;
        cursor = nextCursor;
        hasMore = hasMoreRecords;

        // Log progress without storing large amounts of data
        if (totalProcessed % 1000 === 0) {
          logger.info(
            `Streaming progress: ${totalProcessed} records processed`,
          );
        }

        // Small delay to prevent overwhelming target system
        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      logger.info("Streaming sync completed", { totalProcessed });

      return Promise.resolve({
        data: {
          success: true,
          syncType: "streaming",
          totalProcessed,
        },
      });
    } catch (error) {
      logger.error("Streaming sync failed", {
        error: error.message,
        processedSoFar: totalProcessed,
      });
      throw error;
    }
  },
});
```
