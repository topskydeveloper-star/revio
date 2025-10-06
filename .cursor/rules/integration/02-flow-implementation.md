# 02: Flow Implementation for Prismatic Integrations

This rule guides the implementation of flows using the Prismatic Spectral SDK for code-native integrations. It builds upon the structure defined in [Rule 01: Integration Structure](./01-integration-structure) and follows the principles in [Rule 00: Core Principles](./00-core-principles).

## 1. General Flow Implementation Guidelines

- **Use SDK Functions:** Utilize the `flow` function from `@prismatic-io/spectral` for all flow definitions.
- **TSDoc:** Add TSDoc comments to explain business purpose, data flow, and integration points.
- **Reference Existing Flows:** Review similar flows within the project for consistency in patterns and error handling.
- **Single Responsibility:** Each flow should handle one specific business process or sync direction.

## 2. Flow Types and Implementation Process

### 2.1 Synchronization Flow Implementation

- **Prerequisite 1 (Core Flow):** Before writing _any_ code for a new sync flow, **you MUST first read `rules/integration/features/flows.md`** to understand the required patterns and examples.
- Use the `flow` function from `@prismatic-io/spectral`.
- **Prerequisite 2 (Conditional Patterns):** _During_ implementation, assess if the flow involves the following. If so, **you MUST read the specified pattern file _before_ implementing that aspect**:
  - Managing state across multiple executions? -> **Read `rules/integration/patterns/state-management.md`**.
  - Handling API errors and retries? -> **Read `rules/integration/patterns/error-handling.md`**.
  - Processing large datasets or implementing pagination? -> **Read `rules/integration/patterns/data-sync.md`**.
  - Transforming data between systems? -> **Read `rules/integration/patterns/data-mapping.md`**.
- Adhere strictly to patterns found in the prerequisite documents.

### 2.2 Administrative Flow Implementation

- **Prerequisite 1 (Core Admin Flow):** Before writing _any_ code for an administrative flow, **you MUST first read `rules/integration/features/admin-flows.md`**.
- Use management triggers from `@component-manifests/management-triggers` for user deployment flows.
- **Prerequisite 2 (Conditional Patterns):** _During_ implementation, assess if the flow involves the following:
  - Creating or managing external resources (webhooks, subscriptions)? -> **Read `rules/integration/patterns/resource-management.md`**.
  - Handling user configuration changes? -> **Read `rules/integration/patterns/configuration-management.md`**.

### 2.3 Webhook Flow Implementation

- **Prerequisite 1 (Core Webhook Flow):** Before writing _any_ code for a webhook flow, **you MUST first read `rules/integration/features/webhook-flows.md`**.
- Use webhook triggers defined in the integration's trigger configuration.
- **Prerequisite 2 (Conditional Patterns):** _During_ implementation, assess if the flow involves the following:
  - Processing webhook payloads with validation? -> **Read `rules/integration/patterns/webhook-processing.md`**.
  - Triggering other flows based on webhook data? -> **Read `rules/integration/patterns/flow-orchestration.md`**.

## 3. Flow Structure Standards

### Basic Flow Template

```typescript
import { flow } from "@prismatic-io/spectral";

/**
 * Description of what this flow does and its business purpose
 * @param context - Flow execution context
 * @param params - Flow parameters (if any)
 * @returns Flow execution result
 */
export const myFlow = flow({
  name: "Descriptive Flow Name",
  stableKey: "descriptive-flow-key",
  description: "Clear description of the business process this flow handles",

  // Trigger configuration (if applicable)
  onTrigger: {
    component: "componentName",
    key: "triggerKey",
    values: {
      // Trigger configuration
    },
  },

  onExecution: async (context, params) => {
    const { logger, configVars, components } = context;

    try {
      // Flow implementation
      logger.info("Starting flow execution");

      // Business logic here

      return Promise.resolve({
        data: "success",
        // Additional return data
      });
    } catch (error) {
      logger.error(`Flow execution failed: ${error.message}`);
      throw error;
    }
  },
});

export default myFlow;
```

### Synchronization Flow Template

```typescript
import { flow } from "@prismatic-io/spectral";

export const syncSystemAToSystemBFlow = flow({
  name: "Sync System A to System B",
  stableKey: "sync-system-a-to-system-b",
  description:
    "Synchronizes data from System A to System B with conflict resolution",

  onTrigger: {
    component: "managementTriggers",
    key: "schedule",
    values: {
      schedule: "0 */6 * * *", // Every 6 hours
    },
  },

  onExecution: async (context, params) => {
    const { logger, configVars, components } = context;

    try {
      logger.info("Starting System A to System B sync");

      // 1. Fetch data from System A
      const sourceData = await components.systemA.getData({
        connection: configVars["System A Connection"],
        // Additional parameters
      });

      // 2. Transform data for System B
      const transformedData = sourceData.map((item) => ({
        // Data transformation logic
      }));

      // 3. Sync to System B
      const syncResults = await Promise.all(
        transformedData.map(async (item) => {
          return await components.systemB.createOrUpdate({
            connection: configVars["System B Connection"],
            data: item,
          });
        }),
      );

      logger.info(`Sync completed: ${syncResults.length} records processed`);

      return Promise.resolve({
        data: {
          success: true,
          recordsProcessed: syncResults.length,
          errors: syncResults.filter((r) => !r.success),
        },
      });
    } catch (error) {
      logger.error(`Sync failed: ${error.message}`);
      return Promise.resolve({
        data: {
          success: false,
          error: error.message,
        },
      });
    }
  },
});
```

## 4. Flow Best Practices

### Error Handling

```typescript
try {
  // Flow logic
} catch (error) {
  logger.error(`Operation failed: ${error.message}`, {
    error: error.stack,
    context: "additional context",
  });

  // Decide whether to throw or return error state
  if (error.retryable) {
    throw error; // Let Prismatic retry
  } else {
    return Promise.resolve({ data: { success: false, error: error.message } });
  }
}
```

### Logging Standards

```typescript
// Use structured logging
logger.info("Starting data sync", {
  source: "SystemA",
  target: "SystemB",
  recordCount: records.length,
});

// Log errors with context
logger.error("API call failed", {
  endpoint: "/api/users",
  statusCode: response.status,
  error: error.message,
});
```

### Configuration Access

```typescript
// Access configuration variables
const apiKey = configVars["API Key"];
const batchSize = parseInt(configVars["Batch Size"]) || 100;
const connection = configVars["System Connection"];

// Validate required configuration
if (!connection) {
  throw new Error("System Connection is required");
}
```

### Component Usage

```typescript
// Use components from registry
const response = await components.myComponent.actionName({
  connection: configVars["Connection"],
  inputField: "value",
});

// Handle component responses
if (!response || !response.data) {
  throw new Error("Invalid response from component");
}
```

## 5. Flow Testing Patterns

```typescript
// In test files
describe("syncSystemAToSystemBFlow", () => {
  it("should sync data successfully", async () => {
    const mockContext = {
      logger: mockLogger,
      configVars: {
        "System A Connection": mockConnection,
        "System B Connection": mockConnection,
      },
      components: {
        systemA: { getData: jest.fn().mockResolvedValue(mockData) },
        systemB: {
          createOrUpdate: jest.fn().mockResolvedValue({ success: true }),
        },
      },
    };

    const result = await syncSystemAToSystemBFlow.onExecution(mockContext, {});

    expect(result.data.success).toBe(true);
    expect(result.data.recordsProcessed).toBe(mockData.length);
  });
});
```

## 6. Common Flow Implementation Patterns (Reference Documents)

_The documents below contain guidance for common flow implementation needs. They are referenced as prerequisites in Section 2 when applicable._

- **General Flow Patterns:** `rules/integration/features/flows.md`
- **State Management:** `rules/integration/patterns/state-management.md`
- **Error Handling:** `rules/integration/patterns/error-handling.md`
- **Data Synchronization:** `rules/integration/patterns/data-sync.md`
- **Data Mapping:** `rules/integration/patterns/data-mapping.md`
- **Webhook Processing:** `rules/integration/patterns/webhook-processing.md`
- **Resource Management:** `rules/integration/patterns/resource-management.md`
