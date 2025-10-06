# Configuration Pages Implementation Guide

## What are Configuration Pages?

Configuration pages define the user interface elements that allow users to configure an integration. They provide a structured way to collect connections, variables, and settings that control integration behavior.

## Configuration Page Types

### 1. Connection Configuration

Collects authentication and connection information for external systems.

### 2. Settings Configuration

Collects behavioral settings like sync frequency, batch sizes, and operational modes.

### 3. Data Mapping Configuration

Allows users to configure field mappings and data transformation rules.

### 4. Advanced Configuration

Provides access to advanced features like webhooks, custom fields, and debugging options.

## Basic Configuration Structure

```typescript
import {
  configPage,
  configVar,
  connectionConfigVar,
} from "@prismatic-io/spectral";

export const configPages = {
  "Page Name": configPage({
    elements: {
      "Element Label": configVar({
        // Configuration element definition
      }),
    },
  }),
};
```

## Configuration Element Types

### Connection Configuration Variable

```typescript
import { connectionConfigVar } from "@prismatic-io/spectral";

"System Connection": connectionConfigVar({
  dataType: "connection",
  stableKey: "system-connection",
  connection: {
    key: "oauth-connection", // Connection type from component
    component: "myComponent", // Component containing the connection
    isPublic: false,
    values: {
      // Pre-filled connection values if needed
    },
  },
  description: "Connect to your System account to enable data synchronization",
  required: true,
})
```

### Standard Configuration Variable

```typescript
import { configVar } from "@prismatic-io/spectral";

"Sync Frequency": configVar({
  dataType: "string",
  stableKey: "sync-frequency",
  defaultValue: "hourly",
  description: "How often to synchronize data between systems",
  pickList: ["hourly", "daily", "weekly"],
  required: true,
})
```

### Boolean Configuration

```typescript
"Enable Debug Logging": configVar({
  dataType: "boolean",
  stableKey: "debug-logging",
  defaultValue: "false",
  description: "Enable detailed logging for troubleshooting",
  required: false,
})
```

### Numeric Configuration

```typescript
"Batch Size": configVar({
  dataType: "string", // Note: Use string for numeric config vars
  stableKey: "batch-size",
  defaultValue: "100",
  description: "Number of records to process in each batch (1-1000)",
  required: true,
})
```

## Complete Configuration Examples

### 1. Data Sync Integration Configuration

```typescript
import {
  configPage,
  configVar,
  connectionConfigVar,
} from "@prismatic-io/spectral";

export const configPages = {
  Connections: configPage({
    elements: {
      "CRM Connection": connectionConfigVar({
        dataType: "connection",
        stableKey: "crm-connection",
        connection: {
          key: "oauth-connection",
          component: "crmConnector",
          isPublic: false,
        },
        description:
          "Connect to your CRM system to access contact and company data",
        required: true,
      }),

      "Email Platform Connection": connectionConfigVar({
        dataType: "connection",
        stableKey: "email-connection",
        connection: {
          key: "api-key-connection",
          component: "emailConnector",
          isPublic: false,
        },
        description: "Connect to your email marketing platform",
        required: true,
      }),
    },
  }),

  "Sync Settings": configPage({
    elements: {
      "Sync Direction": configVar({
        dataType: "string",
        stableKey: "sync-direction",
        defaultValue: "bidirectional",
        description: "Choose the direction for data synchronization",
        pickList: ["crm-to-email", "email-to-crm", "bidirectional"],
        required: true,
      }),

      "Sync Frequency": configVar({
        dataType: "string",
        stableKey: "sync-frequency",
        defaultValue: "hourly",
        description: "How often to check for and sync changes",
        pickList: ["every-15-minutes", "hourly", "every-6-hours", "daily"],
        required: true,
      }),

      "Batch Size": configVar({
        dataType: "string",
        stableKey: "batch-size",
        defaultValue: "100",
        description: "Number of records to process in each sync batch",
        required: true,
      }),

      "Enable Real-time Webhooks": configVar({
        dataType: "boolean",
        stableKey: "enable-webhooks",
        defaultValue: "true",
        description: "Enable real-time sync via webhooks when supported",
        required: false,
      }),
    },
  }),

  "Data Mapping": configPage({
    elements: {
      "Contact Field Mapping": configVar({
        dataType: "string",
        stableKey: "contact-mapping",
        defaultValue: JSON.stringify({
          email: "email_address",
          firstName: "first_name",
          lastName: "last_name",
          company: "company_name",
        }),
        description: "JSON object mapping CRM fields to email platform fields",
        required: false,
      }),

      "Default Tags": configVar({
        dataType: "string",
        stableKey: "default-tags",
        defaultValue: "crm-import,integration",
        description: "Comma-separated list of tags to apply to synced contacts",
        required: false,
      }),

      "Exclude Inactive Records": configVar({
        dataType: "boolean",
        stableKey: "exclude-inactive",
        defaultValue: "true",
        description: "Skip syncing inactive or deleted records",
        required: false,
      }),
    },
  }),

  Advanced: configPage({
    elements: {
      "Webhook Secret": configVar({
        dataType: "string",
        stableKey: "webhook-secret",
        defaultValue: "",
        description:
          "Secret key for webhook signature validation (leave empty to auto-generate)",
        required: false,
      }),

      "Custom API Endpoint": configVar({
        dataType: "string",
        stableKey: "custom-endpoint",
        defaultValue: "",
        description:
          "Override default API endpoint URL if using custom deployment",
        required: false,
      }),

      "Debug Mode": configVar({
        dataType: "boolean",
        stableKey: "debug-mode",
        defaultValue: "false",
        description: "Enable detailed logging and error reporting",
        required: false,
      }),

      "Retry Attempts": configVar({
        dataType: "string",
        stableKey: "retry-attempts",
        defaultValue: "3",
        description: "Number of times to retry failed operations",
        required: false,
      }),
    },
  }),
};

export default configPages;
```

### 2. Multi-System Integration Configuration

```typescript
export const configPages = {
  "System Connections": configPage({
    elements: {
      "Primary System": connectionConfigVar({
        dataType: "connection",
        stableKey: "primary-system",
        connection: {
          key: "oauth-connection",
          component: "primarySystemConnector",
          isPublic: false,
        },
        description: "Primary system that serves as the source of truth",
        required: true,
      }),

      "Secondary System": connectionConfigVar({
        dataType: "connection",
        stableKey: "secondary-system",
        connection: {
          key: "api-key-connection",
          component: "secondarySystemConnector",
          isPublic: false,
        },
        description: "Secondary system to sync data with",
        required: true,
      }),

      "Notification System": connectionConfigVar({
        dataType: "connection",
        stableKey: "notification-system",
        connection: {
          key: "webhook-connection",
          component: "notificationConnector",
          isPublic: false,
        },
        description: "System for sending notifications (optional)",
        required: false,
      }),
    },
  }),

  "Sync Configuration": configPage({
    elements: {
      "Sync Mode": configVar({
        dataType: "string",
        stableKey: "sync-mode",
        defaultValue: "incremental",
        description: "Choose how to sync data between systems",
        pickList: ["full", "incremental", "real-time-only"],
        required: true,
      }),

      "Date Range": configVar({
        dataType: "string",
        stableKey: "date-range",
        defaultValue: "30",
        description:
          "Number of days to look back for changes (incremental mode)",
        required: true,
      }),

      "Conflict Resolution": configVar({
        dataType: "string",
        stableKey: "conflict-resolution",
        defaultValue: "primary-wins",
        description: "How to handle conflicts when both systems have changes",
        pickList: [
          "primary-wins",
          "secondary-wins",
          "most-recent-wins",
          "manual-review",
        ],
        required: true,
      }),
    },
  }),
};
```

## Configuration Best Practices

### 1. Use Meaningful Stable Keys

```typescript
// Good: Descriptive and consistent
stableKey: "crm-connection";
stableKey: "sync-batch-size";
stableKey: "enable-debug-logging";

// Bad: Generic or unclear
stableKey: "connection1";
stableKey: "setting";
stableKey: "flag";
```

### 2. Provide Clear Descriptions

```typescript
description: "Connect to your Salesforce account to access leads, contacts, and opportunities";

// Include value ranges or formats where helpful
description: "Batch size for processing records (recommended: 50-200, max: 1000)";

// Explain the business impact
description: "Enable real-time sync to reduce data latency (may increase API usage)";
```

### 3. Set Appropriate Defaults

```typescript
// Provide sensible defaults that work for most users
defaultValue: "100", // For batch sizes
defaultValue: "hourly", // For frequencies
defaultValue: "true", // For commonly-used features
defaultValue: "false", // For advanced/optional features
```

### 4. Use Pick Lists for Limited Options

```typescript
// Provide clear, user-friendly options
pickList: ["every-15-minutes", "hourly", "every-6-hours", "daily", "weekly"];

// Not technical jargon
pickList: [
  "*/15 * * * *", // Bad - cron syntax
  "3600", // Bad - seconds
];
```

### 5. Group Related Settings

```typescript
// Group by purpose/system
export const configPages = {
  Connections: configPage({
    // All connection configs
  }),
  "Sync Settings": configPage({
    // Sync-related configs
  }),
  "Data Mapping": configPage({
    // Field mapping configs
  }),
  Advanced: configPage({
    // Advanced/optional configs
  }),
};
```

## Accessing Configuration in Flows

```typescript
// In flow execution
onExecution: async (context, params) => {
  const { configVars } = context;

  // Access configuration values
  const crmConnection = configVars["CRM Connection"];
  const batchSize = parseInt(configVars["Batch Size"]) || 100;
  const syncMode = configVars["Sync Mode"] || "incremental";
  const enableDebug = configVars["Debug Mode"] === "true";

  // Validate required configuration
  if (!crmConnection) {
    throw new Error("CRM Connection is required but not configured");
  }

  // Use configuration in business logic
  if (enableDebug) {
    logger.info(
      `Starting sync in ${syncMode} mode with batch size ${batchSize}`,
    );
  }

  // Use connections with components
  const contacts = await components.crm.getContacts({
    connection: crmConnection,
    limit: batchSize,
  });
};
```

## Configuration Validation

### Client-Side Validation (Spectral)

```typescript
// Use required field validation
required: true,

// Use pick lists to limit options
pickList: ["option1", "option2", "option3"],

// Use meaningful defaults
defaultValue: "sensible-default",
```

### Runtime Validation (In Flows)

```typescript
onExecution: async (context, params) => {
  const { configVars, logger } = context;

  // Validate numeric ranges
  const batchSize = parseInt(configVars["Batch Size"]);
  if (batchSize < 1 || batchSize > 1000) {
    throw new Error("Batch Size must be between 1 and 1000");
  }

  // Validate required connections
  if (!configVars["CRM Connection"]) {
    throw new Error("CRM Connection is required");
  }

  // Validate JSON configuration
  try {
    const fieldMapping = JSON.parse(configVars["Field Mapping"] || "{}");
    if (typeof fieldMapping !== "object") {
      throw new Error("Field Mapping must be a valid JSON object");
    }
  } catch (error) {
    throw new Error(`Invalid Field Mapping JSON: ${error.message}`);
  }

  // Validate dependent configurations
  const enableWebhooks = configVars["Enable Webhooks"] === "true";
  const webhookSecret = configVars["Webhook Secret"];

  if (enableWebhooks && !webhookSecret) {
    logger.warn("Webhooks enabled but no secret provided - auto-generating");
    // Could auto-generate or require user input
  }
};
```

## Dynamic Configuration

### Conditional Configuration Display

While Spectral doesn't support conditional display directly, you can structure your configuration pages to group related settings:

```typescript
"Webhook Settings": configPage({
  elements: {
    "Enable Webhooks": configVar({
      dataType: "boolean",
      stableKey: "enable-webhooks",
      defaultValue: "false",
      description: "Enable real-time sync via webhooks",
    }),

    "Webhook Secret": configVar({
      dataType: "string",
      stableKey: "webhook-secret",
      defaultValue: "",
      description: "Secret for webhook validation (required if webhooks enabled)",
      required: false, // Validate in flow logic instead
    }),

    "Webhook Events": configVar({
      dataType: "string",
      stableKey: "webhook-events",
      defaultValue: "create,update,delete",
      description: "Comma-separated list of events to subscribe to",
    }),
  },
}),
```

### Configuration-Driven Flow Behavior

```typescript
onExecution: async (context, params) => {
  const { configVars, logger } = context;

  const syncDirection = configVars["Sync Direction"];
  const enableWebhooks = configVars["Enable Webhooks"] === "true";

  // Configure flow behavior based on settings
  switch (syncDirection) {
    case "crm-to-email":
      await syncFromCrmToEmail(context);
      break;
    case "email-to-crm":
      await syncFromEmailToCrm(context);
      break;
    case "bidirectional":
      await syncFromCrmToEmail(context);
      await syncFromEmailToCrm(context);
      break;
  }

  // Setup webhooks if enabled
  if (enableWebhooks) {
    await setupWebhookSubscriptions(context);
  }
};
```
