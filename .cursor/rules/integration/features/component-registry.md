# Component Registry Implementation Guide

## What is a Component Registry?

The component registry is where you register all component manifests that your integration will use. It provides access to component actions, triggers, and data sources within your flows.

## Basic Component Registry Structure

```typescript
import { componentManifests } from "@prismatic-io/spectral";
import componentName from "@component-manifests/component-name";

export const componentRegistry = componentManifests({
  componentName,
});

export default componentRegistry;
```

## Component Manifest Types

### 1. Published Component Manifests

Components published to Prismatic's public or private registry:

```typescript
import { componentManifests } from "@prismatic-io/spectral";
import slack from "@component-manifests/slack";
import salesforce from "@component-manifests/salesforce";
```

### 2. Local Component Manifests

Components developed within your organization:

```typescript
import { componentManifests } from "@prismatic-io/spectral";
import myCustomComponent from "../my-custom-component-manifest/src/index";
```

### 3. Management Triggers

Special component for integration lifecycle management:

```typescript
import managementTriggers from "@component-manifests/management-triggers";
```

## Complete Component Registry Examples

### 1. CRM-Email Sync Integration

```typescript
import { componentManifests } from "@prismatic-io/spectral";

// External system connectors
import salesforce from "@component-manifests/salesforce";
import mailchimp from "@component-manifests/mailchimp";
import hubspot from "@component-manifests/hubspot";

// Utility components
import managementTriggers from "@component-manifests/management-triggers";
import schedule from "@component-manifests/schedule";
import webhook from "@component-manifests/webhook";

// Custom components (if any)
import customDataTransformer from "../../custom-components/data-transformer-manifest/src/index";

export const componentRegistry = componentManifests({
  // CRM Systems
  salesforce,
  hubspot,

  // Email Marketing Platforms
  mailchimp,

  // Management & Scheduling
  managementTriggers,
  schedule,
  webhook,

  // Custom Components
  customDataTransformer,
});

export default componentRegistry;
```

### 2. Multi-Platform Integration

```typescript
import { componentManifests } from "@prismatic-io/spectral";

// Core business systems
import salesforce from "@component-manifests/salesforce";
import quickbooks from "@component-manifests/quickbooks";
import slack from "@component-manifests/slack";

// Communication platforms
import microsoftTeams from "@component-manifests/microsoft-teams";
import zoom from "@component-manifests/zoom";

// Data & Analytics
import googleSheets from "@component-manifests/google-sheets";
import postgresql from "@component-manifests/postgresql";

// Infrastructure
import managementTriggers from "@component-manifests/management-triggers";
import aws from "@component-manifests/aws";

// Internal components
import companySpecificConnector from "../internal-components/company-connector-manifest/src/index";

export const componentRegistry = componentManifests({
  // Business Systems
  salesforce,
  quickbooks,

  // Communication
  slack,
  microsoftTeams,
  zoom,

  // Data Storage
  googleSheets,
  postgresql,

  // Cloud Services
  aws,

  // Management
  managementTriggers,

  // Internal
  companySpecificConnector,
});

export default componentRegistry;
```

### 3. Specialized Integration (PSA-Based)

```typescript
import { componentManifests } from "@prismatic-io/spectral";

// PSA System (Custom)
import psaConnector from "../../PSA-Connector-manifest/src/index";

// External integrations
import microsoftOutlook from "@component-manifests/microsoft-outlook";
import microsoftTeams from "@component-manifests/microsoft-teams";
import slack from "@component-manifests/slack";

// Management
import managementTriggers from "@component-manifests/management-triggers";

export const componentRegistry = componentManifests({
  // Core PSA system
  psaConnector,

  // Microsoft ecosystem
  microsoftOutlook,
  microsoftTeams,

  // Communication
  slack,

  // Management
  managementTriggers,
});

export default componentRegistry;
```

## Component Usage in Flows

### Accessing Components in Flow Context

```typescript
onExecution: async (context, params) => {
  const { components, configVars, logger } = context;

  // Access registered components by their registry key
  const salesforceData = await components.salesforce.getContacts({
    connection: configVars["Salesforce Connection"],
    limit: 100,
  });

  const mailchimpResult = await components.mailchimp.addSubscriber({
    connection: configVars["Mailchimp Connection"],
    email: salesforceData.data[0].email,
    firstName: salesforceData.data[0].firstName,
  });

  logger.info("Data synced successfully", {
    sourceRecords: salesforceData.data.length,
    targetSuccess: mailchimpResult.data.success,
  });
};
```

### Component Action Usage Patterns

```typescript
// Basic component action call
const response = await components.componentName.actionName({
  connection: configVars["Connection Name"],
  inputParameter: "value",
});

// Handle component responses
if (response && response.data) {
  // Process successful response
  const data = response.data;
} else {
  // Handle error case
  throw new Error("Component action failed or returned no data");
}

// Batch processing with components
const batchResults = await Promise.all(
  records.map(async (record) => {
    return await components.targetSystem.createRecord({
      connection: configVars["Target Connection"],
      data: record,
    });
  }),
);
```

## Component Registry Best Practices

### 1. Logical Organization

```typescript
export const componentRegistry = componentManifests({
  // Group by system type
  // CRM Systems
  salesforce,
  hubspot,
  pipedrive,

  // Email Marketing
  mailchimp,
  constantContact,
  sendgrid,

  // Communication
  slack,
  microsoftTeams,

  // Management (always last)
  managementTriggers,
});
```

### 2. Consistent Naming

```typescript
// Use consistent naming that matches your flow logic
export const componentRegistry = componentManifests({
  // Use the same names referenced in flows
  crm: salesforce, // context.components.crm
  emailPlatform: mailchimp, // context.components.emailPlatform
  notifications: slack, // context.components.notifications
  managementTriggers,
});
```

### 3. Version Management

```typescript
// Import specific versions when needed
import salesforce from "@component-manifests/salesforce"; // Latest
// or
import salesforce from "@component-manifests/salesforce@1.2.3"; // Specific version

// Document version requirements in comments
export const componentRegistry = componentManifests({
  // Salesforce v1.2.3+ required for bulk API support
  salesforce,

  // Slack v2.0+ required for block kit support
  slack,

  managementTriggers,
});
```

### 4. Component Dependencies

```typescript
// Document component relationships
export const componentRegistry = componentManifests({
  // Primary data source
  primarySystem: salesforce,

  // Sync targets (depend on primarySystem data structure)
  emailPlatform: mailchimp,
  analyticsDb: postgresql,

  // Notification system (reports on sync results)
  notifications: slack,

  // Required for flow orchestration
  managementTriggers,
});
```

## Component Manifest Development

### Local Component Development

```typescript
// During development, use local manifests
import myComponent from "../../my-component-manifest/src/index";

export const componentRegistry = componentManifests({
  myComponent, // Local development version
  // ... other components
});
```

### Production Component Usage

```typescript
// In production, use published manifests
import myComponent from "@component-manifests/my-component";

export const componentRegistry = componentManifests({
  myComponent, // Published version
  // ... other components
});
```

### Component Manifest Structure

When creating custom component manifests, follow this pattern:

```typescript
// my-component-manifest/src/index.ts
import { ComponentManifest } from "@prismatic-io/spectral";

const manifest: ComponentManifest = {
  key: "myComponent",
  public: false,
  display: {
    label: "My Component",
    description: "Custom component for specific business logic",
    iconPath: "icon.png",
  },
  signature: "signature-from-published-component", // null for dev
  actions: {
    actionName: {
      // Action definition
    },
  },
  triggers: {
    triggerName: {
      // Trigger definition
    },
  },
  connections: [
    {
      // Connection definitions
    },
  ],
};

export default manifest;
```

## Testing Component Registry

### Unit Testing

```typescript
import { componentRegistry } from "../componentRegistry";

describe("Component Registry", () => {
  it("should include all required components", () => {
    expect(componentRegistry.salesforce).toBeDefined();
    expect(componentRegistry.mailchimp).toBeDefined();
    expect(componentRegistry.managementTriggers).toBeDefined();
  });

  it("should have consistent component keys", () => {
    const expectedComponents = [
      "salesforce",
      "mailchimp",
      "slack",
      "managementTriggers",
    ];

    expectedComponents.forEach((componentKey) => {
      expect(componentRegistry[componentKey]).toBeDefined();
    });
  });
});
```

### Integration Testing

```typescript
describe("Component Usage in Flows", () => {
  it("should access components through registry", async () => {
    const mockContext = {
      components: componentRegistry,
      configVars: {
        "Salesforce Connection": "mock-connection",
      },
      logger: mockLogger,
    };

    // Mock component responses
    jest
      .spyOn(componentRegistry.salesforce, "getContacts")
      .mockResolvedValue({ data: [{ id: 1, email: "test@example.com" }] });

    const result = await myFlow.onExecution(mockContext, {});

    expect(componentRegistry.salesforce.getContacts).toHaveBeenCalledWith({
      connection: "mock-connection",
      limit: 100,
    });
  });
});
```

## 5. Component Documentation Research

When working with 3rd party components, always consult the official Prismatic component documentation to understand:

### Required Reading for 3rd Party Components

**Before implementing any 3rd party component:**

1. **Visit Prismatic Documentation**: Go to https://prismatic.io/docs/components/ and search for the specific component
2. **Review Component Actions**: Understand all available actions, their inputs, and expected outputs
3. **Check Connection Requirements**: Identify required authentication methods and connection fields
4. **Study Examples**: Look for code examples and common usage patterns
5. **Understand Limitations**: Review any known limitations or rate limits

### Documentation Checklist

```typescript
// Example: Before using Salesforce component
// 1. Read: https://prismatic.io/docs/components/salesforce/
// 2. Understand available actions: getRecords, createRecord, updateRecord, etc.
// 3. Review connection setup: OAuth requirements, instance URL setup
// 4. Check input/output schemas for each action
// 5. Review example flows and configurations

export const componentRegistry = componentManifests({
  // Only add after researching documentation
  salesforce: salesforceComponent, // Documented at prismatic.io/docs/components/salesforce/
  hubspot: hubspotComponent, // Documented at prismatic.io/docs/components/hubspot/

  managementTriggers,
});
```

### Component-Specific Documentation Patterns

**Connection Configuration:**

- Review required vs optional connection fields
- Understand authentication flows (OAuth, API Key, etc.)
- Check for environment-specific settings

**Action Parameters:**

- Study required vs optional parameters
- Understand data types and validation rules
- Review pagination patterns for list operations

**Error Handling:**

- Check component-specific error codes
- Understand retry behavior
- Review rate limiting guidelines

**Best Practices:**

- Look for recommended usage patterns
- Check performance considerations
- Review security recommendations

### Integration with Documentation

```typescript
onExecution: async (context, params) => {
  const { components, configVars, logger } = context;

  // Reference documentation when using components
  // Salesforce docs: https://prismatic.io/docs/components/salesforce/
  const salesforceRecords = await components.salesforce.getRecords({
    connection: configVars["Salesforce Connection"],
    sobject: "Contact", // Per docs: required field
    fields: ["Id", "Name", "Email"], // Per docs: comma-separated field list
    limit: 100, // Per docs: max 2000
  });

  // Always log component responses for debugging
  logger.info("Salesforce response structure", {
    recordCount: salesforceRecords.data?.length,
    hasErrors: !!salesforceRecords.data?.errors,
  });
};
```

## 6. Troubleshooting

### Common Issues

1. **Component Not Found**

```typescript
// Error: Cannot read property 'actionName' of undefined
// Solution: Ensure component is registered
export const componentRegistry = componentManifests({
  missingComponent, // Add this line
});
```

2. **Version Conflicts**

```javascript
// Error: Component manifest signature mismatch
// Solution: Use compatible component versions
import component from "@component-manifests/component@1.2.3";
```

3. **Missing Actions**

```typescript
// Error: Action 'newAction' not found on component
// Solution: Update component manifest version
import component from "@component-manifests/component"; // Get latest
```

### Debugging Component Issues

```typescript
onExecution: async (context, params) => {
  const { components, logger } = context;

  // Log available components for debugging
  logger.info("Available components", {
    components: Object.keys(components),
  });

  // Log component actions
  if (components.myComponent) {
    logger.info("MyComponent actions", {
      actions: Object.keys(components.myComponent),
    });
  }

  // Validate component availability
  if (!components.requiredComponent) {
    throw new Error("Required component not available in registry");
  }
};
```
