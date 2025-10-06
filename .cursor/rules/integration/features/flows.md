# Flow Implementation Guide

## What is a Flow?

A flow is the core business logic unit in a Prismatic code-native integration. Flows define the sequence of operations that execute when triggered by various events (schedules, webhooks, user actions, etc.).

## Flow Types

### 1. Synchronization Flows

Handle data synchronization between systems:

- **Unidirectional:** Data flows in one direction (A → B)
- **Bidirectional:** Data flows in both directions (A ↔ B)
- **Batch Processing:** Handle large datasets efficiently
- **Real-time:** Process individual records as they change

### 2. Administrative Flows

Manage integration lifecycle and configuration:

- **Deployment Flows:** Set up resources when integration is deployed
- **Configuration Flows:** Handle configuration changes
- **Maintenance Flows:** Cleanup, monitoring, and health checks

### 3. Webhook Flows

Process incoming webhook events:

- **Event Processing:** Handle external system notifications
- **Validation:** Verify webhook authenticity and structure
- **Routing:** Direct events to appropriate processing logic

## Flow Structure

### Basic Flow Components

```typescript
import { flow } from "@prismatic-io/spectral";

export const myFlow = flow({
  // Required: Unique identifier and metadata
  name: "Human Readable Flow Name",
  stableKey: "unique-flow-key", // Used for flow identification
  description: "Clear description of what this flow does",

  // Optional: Trigger configuration
  onTrigger: {
    component: "componentName",
    key: "triggerKey",
    values: {
      // Trigger-specific configuration
    },
  },

  // Required: Flow execution logic
  onExecution: async (context, params) => {
    // Implementation here
  },
});
```

### Flow Context

The `context` object provides access to integration resources:

```typescript
onExecution: async (context, params) => {
  const {
    logger, // Structured logging
    configVars, // Configuration variables
    components, // Registered components
    instanceState, // Integration instance state
    crossFlowState, // State shared across flows
    instance, // Instance metadata
    customer, // Customer information
    user, // User information (if applicable)
    integration, // Integration metadata
    executionId, // Current execution ID
    invokeFlow, // Invoke other flows
  } = context;
};
```

## Implementation Patterns

### 1. Data Synchronization Flow

```typescript
import { flow } from "@prismatic-io/spectral";

export const syncContactsFlow = flow({
  name: "Sync Contacts: CRM to Email Platform",
  stableKey: "sync-contacts-crm-to-email",
  description:
    "Synchronizes contact data from CRM system to email marketing platform",

  onTrigger: {
    component: "managementTriggers",
    key: "schedule",
    values: {
      schedule: "0 2 * * *", // Daily at 2 AM
    },
  },

  onExecution: async (context, params) => {
    const { logger, configVars, components } = context;

    try {
      logger.info("Starting contact sync from CRM to Email Platform");

      // 1. Fetch contacts from CRM with pagination
      let allContacts = [];
      let hasMore = true;
      let page = 1;

      while (hasMore) {
        const response = await components.crm.getContacts({
          connection: configVars["CRM Connection"],
          page: page,
          limit: 100,
        });

        if (response.data && response.data.length > 0) {
          allContacts.push(...response.data);
          page++;
          hasMore = response.data.length === 100; // Continue if full page
        } else {
          hasMore = false;
        }
      }

      logger.info(`Fetched ${allContacts.length} contacts from CRM`);

      // 2. Transform contacts for email platform
      const transformedContacts = allContacts.map((contact) => ({
        email: contact.email,
        firstName: contact.first_name,
        lastName: contact.last_name,
        tags: [contact.category, contact.status].filter(Boolean),
        customFields: {
          crmId: contact.id,
          lastModified: contact.updated_at,
        },
      }));

      // 3. Batch sync to email platform
      const batchSize = parseInt(configVars["Sync Batch Size"]) || 50;
      const batches = [];

      for (let i = 0; i < transformedContacts.length; i += batchSize) {
        batches.push(transformedContacts.slice(i, i + batchSize));
      }

      let successCount = 0;
      let errorCount = 0;
      const errors = [];

      for (const batch of batches) {
        try {
          const batchResult = await components.emailPlatform.syncContacts({
            connection: configVars["Email Platform Connection"],
            contacts: batch,
            mergeMode: "update", // Update existing, create new
          });

          successCount += batchResult.data.success_count || 0;
          if (batchResult.data.errors) {
            errors.push(...batchResult.data.errors);
            errorCount += batchResult.data.errors.length;
          }
        } catch (error) {
          logger.error(`Batch sync failed: ${error.message}`, {
            batchSize: batch.length,
          });
          errorCount += batch.length;
          errors.push(`Batch failed: ${error.message}`);
        }
      }

      logger.info("Contact sync completed", {
        totalContacts: allContacts.length,
        successCount,
        errorCount,
        hasErrors: errors.length > 0,
      });

      return Promise.resolve({
        data: {
          success: errorCount === 0,
          summary: {
            totalProcessed: allContacts.length,
            successful: successCount,
            failed: errorCount,
            errors: errors.slice(0, 10), // Limit error details
          },
        },
      });
    } catch (error) {
      logger.error(`Contact sync failed: ${error.message}`, {
        error: error.stack,
      });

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

### 2. Administrative Flow (User Deployment)

```typescript
import { flow } from "@prismatic-io/spectral";

export const onUserDeployFlow = flow({
  name: "On User Deploy: Setup Webhooks",
  stableKey: "on-user-deploy-setup",
  description:
    "Sets up webhooks and initializes user-specific resources when integration is deployed",

  onTrigger: {
    component: "managementTriggers",
    key: "userLevelConfigDeploy",
    values: {},
  },

  onExecution: async (context, params) => {
    const { logger, configVars, components, instanceState } = context;

    try {
      logger.info("Setting up user deployment resources");

      // 1. Create webhook subscription
      const webhookUrl = `${context.webhookUrls.webhook}/user-events`;

      const webhookResponse = await components.sourceSystem.createWebhook({
        connection: configVars["Source System Connection"],
        url: webhookUrl,
        events: ["contact.created", "contact.updated", "contact.deleted"],
        description: `Prismatic Integration - ${context.instance.name}`,
      });

      if (!webhookResponse.data.id) {
        throw new Error("Failed to create webhook subscription");
      }

      // 2. Store webhook ID in instance state
      await instanceState.save({
        webhookId: webhookResponse.data.id,
        setupTimestamp: new Date().toISOString(),
        version: "1.0",
      });

      logger.info("User deployment setup completed", {
        webhookId: webhookResponse.data.id,
        webhookUrl,
      });

      return Promise.resolve({
        data: {
          success: true,
          webhookId: webhookResponse.data.id,
          message: "User deployment resources created successfully",
        },
      });
    } catch (error) {
      logger.error(`User deployment setup failed: ${error.message}`, {
        error: error.stack,
      });

      // Don't throw - return error state instead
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

### 3. Webhook Processing Flow

```typescript
import { flow } from "@prismatic-io/spectral";

export const processWebhookFlow = flow({
  name: "Process Source System Webhook",
  stableKey: "process-source-webhook",
  description:
    "Processes incoming webhooks from source system and triggers appropriate sync actions",

  // No onTrigger - this flow is invoked by webhook trigger defined in integration

  onExecution: async (context, params) => {
    const { logger, configVars, components, invokeFlow } = context;

    try {
      // Get webhook payload from trigger
      const webhookPayload = params.webhookBody;

      if (!webhookPayload || !webhookPayload.event_type) {
        logger.warn("Invalid webhook payload received", {
          payload: webhookPayload,
        });
        return Promise.resolve({
          data: { success: false, error: "Invalid payload" },
        });
      }

      logger.info("Processing webhook event", {
        eventType: webhookPayload.event_type,
        objectId: webhookPayload.data?.id,
      });

      // Validate webhook signature (if required)
      const expectedSignature = params.headers["x-webhook-signature"];
      if (expectedSignature) {
        const isValid = await validateWebhookSignature(
          webhookPayload,
          expectedSignature,
          configVars["Webhook Secret"],
        );

        if (!isValid) {
          logger.error("Webhook signature validation failed");
          return Promise.resolve({
            data: { success: false, error: "Invalid signature" },
          });
        }
      }

      // Route based on event type
      switch (webhookPayload.event_type) {
        case "contact.created":
        case "contact.updated":
          // Trigger contact sync flow
          await invokeFlow("sync-contact-to-target", {
            contactId: webhookPayload.data.id,
            eventType: webhookPayload.event_type,
          });
          break;

        case "contact.deleted":
          // Handle deletion
          await components.targetSystem.deleteContact({
            connection: configVars["Target System Connection"],
            externalId: webhookPayload.data.id,
          });
          break;

        default:
          logger.warn(
            `Unhandled webhook event type: ${webhookPayload.event_type}`,
          );
          return Promise.resolve({
            data: { success: true, message: "Event type not processed" },
          });
      }

      logger.info("Webhook processing completed", {
        eventType: webhookPayload.event_type,
        objectId: webhookPayload.data?.id,
      });

      return Promise.resolve({
        data: {
          success: true,
          eventType: webhookPayload.event_type,
          processed: true,
        },
      });
    } catch (error) {
      logger.error(`Webhook processing failed: ${error.message}`, {
        error: error.stack,
        payload: params.webhookBody,
      });

      return Promise.resolve({
        data: {
          success: false,
          error: error.message,
        },
      });
    }
  },
});

// Helper function for webhook signature validation
async function validateWebhookSignature(payload, signature, secret) {
  // Implementation depends on webhook provider's signature method
  // This is a placeholder
  return true;
}
```

## Flow Best Practices

### 1. Error Handling Strategy

```typescript
try {
  // Main flow logic
} catch (error) {
  logger.error(`Flow failed: ${error.message}`, {
    error: error.stack,
    context: "additional context data",
  });

  // Decide whether to throw (retry) or return error state (stop)
  if (error.retryable) {
    throw error; // Let Prismatic handle retries
  } else {
    return Promise.resolve({
      data: { success: false, error: error.message },
    });
  }
}
```

### 2. State Management

```typescript
// Read from instance state
const state = await instanceState.getState();
const lastSyncTime = state.lastSyncTime;

// Update instance state
await instanceState.save({
  lastSyncTime: new Date().toISOString(),
  recordsProcessed: totalRecords,
});

// Cross-flow state (shared between flows)
await crossFlowState.save("sync-progress", {
  phase: "data-transformation",
  progress: "50%",
});
```

### 3. Logging Standards

```typescript
// Structured logging with context
logger.info("Starting data sync", {
  source: "SystemA",
  target: "SystemB",
  recordCount: records.length,
  syncMode: "incremental",
});

// Error logging with full context
logger.error("API call failed", {
  endpoint: "/api/contacts",
  method: "POST",
  statusCode: response.status,
  responseBody: response.data,
  error: error.message,
});

// Progress tracking
logger.info(`Sync progress: ${processed}/${total} records`, {
  percentage: Math.round((processed / total) * 100),
  successful: successCount,
  failed: errorCount,
});
```

### 4. Configuration Usage

```typescript
// Access configuration with defaults
const batchSize = parseInt(configVars["Batch Size"]) || 100;
const syncMode = configVars["Sync Mode"] || "incremental";
const connection = configVars["System Connection"];

// Validate required configuration
if (!connection) {
  throw new Error("System Connection is required but not configured");
}

// Use configuration in business logic
if (syncMode === "full") {
  // Full sync logic
} else {
  // Incremental sync logic
}
```

### 5. Component Interaction

```typescript
// Use components with proper error handling
const response = await components.myComponent.actionName({
  connection: configVars["Connection"],
  inputField: value,
});

// Validate component responses
if (!response || !response.data) {
  throw new Error("Invalid response from component action");
}

// Handle component errors
if (response.error) {
  throw new Error(`Component error: ${response.error}`);
}
```

## Flow Testing

### Unit Testing

```typescript
import { myFlow } from "../flows/myFlow";

describe("myFlow", () => {
  it("should process data successfully", async () => {
    const mockContext = {
      logger: {
        info: jest.fn(),
        error: jest.fn(),
      },
      configVars: {
        "System Connection": "mock-connection",
        "Batch Size": "50",
      },
      components: {
        sourceSystem: {
          getData: jest.fn().mockResolvedValue({
            data: [{ id: 1, name: "Test" }],
          }),
        },
        targetSystem: {
          syncData: jest.fn().mockResolvedValue({
            data: { success: true },
          }),
        },
      },
    };

    const result = await myFlow.onExecution(mockContext, {});

    expect(result.data.success).toBe(true);
    expect(mockContext.components.sourceSystem.getData).toHaveBeenCalled();
    expect(mockContext.components.targetSystem.syncData).toHaveBeenCalled();
  });
});
```
