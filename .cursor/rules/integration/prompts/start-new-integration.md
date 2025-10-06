# Start New Integration Prompt

You are creating a new Prismatic code-native integration. Follow this comprehensive checklist to ensure proper project setup and structure.

## Prerequisites

- [ ] Read `rules/integration/00-core-principles.md`
- [ ] Read `rules/integration/01-integration-structure.md`
- [ ] Read `rules/integration/02-flow-implementation.md`

## Project Planning

### 1. Integration Requirements Analysis

**Business Requirements:**

- [ ] What systems need to be integrated?
- [ ] What data needs to be synchronized?
- [ ] What is the sync direction (unidirectional/bidirectional)?
- [ ] What is the expected data volume?
- [ ] What is the required sync frequency?
- [ ] Are there any business rules or data transformations needed?

**Technical Requirements:**

- [ ] What authentication methods are used by each system?
- [ ] What APIs are available (REST, GraphQL, etc.)?
- [ ] Are there rate limits to consider?
- [ ] What data formats are used (JSON, XML, etc.)?
- [ ] Are there webhook capabilities?

**Integration Patterns:**

- [ ] Data synchronization (full, incremental, real-time)
- [ ] Event-driven workflows
- [ ] Scheduled batch processing
- [ ] On-demand operations

### 2. Component Dependencies

**Required Components:**

- [ ] Identify existing components for each system
- [ ] **Read component documentation** at https://prismatic.io/docs/components/ for each 3rd party component
- [ ] Check component versions and compatibility
- [ ] List any custom components needed
- [ ] Verify management triggers component

**Component Manifest Sources:**

- [ ] Public components: `@component-manifests/component-name`
- [ ] Private components: Local or private registry
- [ ] Custom components: Local development

## Project Structure Setup

### 1. Directory Structure

Create the standard integration directory structure:

```
my-integration/
├── src/
│   ├── flows/
│   │   ├── sync/
│   │   ├── admin/
│   │   └── index.ts
│   ├── configs/
│   │   └── configPages.ts
│   ├── types/
│   │   └── types.ts
│   ├── shared/
│   │   ├── mappers/
│   │   └── utils.ts
│   ├── componentRegistry.ts
│   └── index.ts
├── test/
│   ├── flows/
│   └── configs/
├── package.json
├── tsconfig.json
└── README.md
```

### 2. Main Integration File (`src/index.ts`)

```typescript
import { integration } from "@prismatic-io/spectral";
import flows from "./flows";
import configPages from "./configs/configPages";
import componentRegistry from "./componentRegistry";

export default integration({
  name: "[Integration Name]",
  description: "[Clear description of integration purpose and functionality]",
  category: "[Data Sync|Communication|Productivity|etc.]",
  labels: ["[system1]", "[system2]", "[sync]"],
  iconPath: "icon.png",
  version: "1.0.0",
  flows,
  configPages,
  componentRegistry,

  // Optional: Custom triggers if needed
  triggers: [
    {
      name: "webhook",
      label: "Webhook Trigger",
      type: "webhook",
      description: "Trigger integration via webhook",
      config: {
        method: "POST",
        contentType: "application/json",
      },
    },
  ],
});
```

### 3. Component Registry (`src/componentRegistry.ts`)

```typescript
import { componentManifests } from "@prismatic-io/spectral";

// Import required components
import system1Component from "@component-manifests/[system1-component]";
import system2Component from "@component-manifests/[system2-component]";
import managementTriggers from "@component-manifests/management-triggers";

export const componentRegistry = componentManifests({
  // System components
  system1: system1Component,
  system2: system2Component,

  // Management
  managementTriggers,
});

export default componentRegistry;
```

### 4. Configuration Pages (`src/configs/configPages.ts`)

```typescript
import {
  configPage,
  configVar,
  connectionConfigVar,
} from "@prismatic-io/spectral";

export const configPages = {
  Connections: configPage({
    elements: {
      "[System 1] Connection": connectionConfigVar({
        dataType: "connection",
        stableKey: "system1-connection",
        connection: {
          key: "[connection-type]",
          component: "system1",
          isPublic: false,
        },
        description: "Connect to your [System 1] account",
        required: true,
      }),

      "[System 2] Connection": connectionConfigVar({
        dataType: "connection",
        stableKey: "system2-connection",
        connection: {
          key: "[connection-type]",
          component: "system2",
          isPublic: false,
        },
        description: "Connect to your [System 2] account",
        required: true,
      }),
    },
  }),

  Settings: configPage({
    elements: {
      "Sync Frequency": configVar({
        dataType: "string",
        stableKey: "sync-frequency",
        defaultValue: "hourly",
        description: "How often to synchronize data",
        pickList: ["every-15-minutes", "hourly", "every-6-hours", "daily"],
        required: true,
      }),

      "Batch Size": configVar({
        dataType: "string",
        stableKey: "batch-size",
        defaultValue: "100",
        description: "Number of records to process in each batch",
        required: true,
      }),
    },
  }),
};

export default configPages;
```

### 5. Flow Structure (`src/flows/index.ts`)

```typescript
// Import flows based on integration pattern
import syncFlow from "./sync/[syncFlowName]";
import adminFlow from "./admin/[adminFlowName]";

export default {
  [syncFlowName]: syncFlow,
  [adminFlowName]: adminFlow,
};
```

### 6. Type Definitions (`src/types/types.ts`)

```typescript
// External system types
export interface System1Record {
  id: string;
  // Add system-specific fields
}

export interface System2Record {
  id: string;
  // Add system-specific fields
}

// Integration-specific types
export interface SyncResult {
  success: boolean;
  recordsProcessed: number;
  errors: string[];
}

export interface MappingConfig {
  sourceField: string;
  targetField: string;
  transformation?: string;
}
```

## Flow Implementation

### 1. Primary Sync Flow

**For Data Synchronization Integration:**

- [ ] Choose sync pattern: full, incremental, or real-time
- [ ] Implement data transformation logic
- [ ] Add error handling and retry logic
- [ ] Include progress tracking and logging

**For Event-Driven Integration:**

- [ ] Set up webhook processing
- [ ] Implement event routing logic
- [ ] Add webhook validation
- [ ] Handle different event types

### 2. Administrative Flows

**User Deployment Flow:**

- [ ] Set up external resources (webhooks, subscriptions)
- [ ] Initialize instance state
- [ ] Validate configuration
- [ ] Store setup information

**Maintenance Flows:**

- [ ] State cleanup and management
- [ ] Health checks and monitoring
- [ ] Error recovery procedures

## Configuration Strategy

### 1. Connection Management

**Authentication Methods:**

- [ ] OAuth 2.0 flows
- [ ] API key authentication
- [ ] Basic authentication
- [ ] Custom authentication

**Connection Configuration:**

- [ ] Required connection fields
- [ ] Optional configuration parameters
- [ ] Connection validation logic
- [ ] Error messaging for failed connections

### 2. User Settings

**Sync Configuration:**

- [ ] Frequency and timing settings
- [ ] Batch size and performance tuning
- [ ] Data filtering options
- [ ] Conflict resolution strategies

**Data Mapping:**

- [ ] Field mapping configuration
- [ ] Data transformation rules
- [ ] Default values and fallbacks
- [ ] Validation rules

## Testing Strategy

### 1. Unit Testing

**Flow Testing:**

- [ ] Mock component responses
- [ ] Test error scenarios
- [ ] Validate data transformations
- [ ] Check state management

**Configuration Testing:**

- [ ] Test all configuration scenarios
- [ ] Validate required field enforcement
- [ ] Test default value handling

### 2. Integration Testing

**End-to-End Testing:**

- [ ] Test complete sync processes
- [ ] Validate error recovery
- [ ] Test webhook processing
- [ ] Check state persistence

**Performance Testing:**

- [ ] Test with large datasets
- [ ] Validate batch processing
- [ ] Check memory usage
- [ ] Test rate limiting

## Documentation

### 1. README.md

Include the following sections:

- [ ] Integration overview and purpose
- [ ] Prerequisites and setup instructions
- [ ] Configuration guide
- [ ] Troubleshooting section
- [ ] Flow descriptions
- [ ] Data mapping documentation

### 2. Code Documentation

- [ ] TSDoc comments for all flows
- [ ] Inline comments for complex logic
- [ ] Configuration field descriptions
- [ ] Error message documentation

## Deployment Preparation

### 1. Component Dependencies

**Component Publishing:**

- [ ] Publish any custom components first
- [ ] Generate production component manifests
- [ ] Update component registry with published versions
- [ ] Verify component signatures

### 2. Integration Packaging

**Build Process:**

- [ ] Configure build pipeline
- [ ] Generate production artifacts
- [ ] Validate integration structure
- [ ] Test import process

### 3. Environment Configuration

**Production Settings:**

- [ ] Configure production API endpoints
- [ ] Set up monitoring and alerting
- [ ] Configure backup and recovery
- [ ] Document deployment procedures

## Quality Checklist

### 1. Code Quality

- [ ] Follow TypeScript best practices
- [ ] Implement comprehensive error handling
- [ ] Add proper logging throughout
- [ ] Optimize for performance
- [ ] Follow security best practices

### 2. User Experience

- [ ] Clear configuration instructions
- [ ] Helpful error messages
- [ ] Progress indicators for long operations
- [ ] Comprehensive documentation

### 3. Maintainability

- [ ] Modular code structure
- [ ] Comprehensive test coverage
- [ ] Clear variable and function names
- [ ] Proper state management
- [ ] Version control best practices

## Common Patterns by Integration Type

### Data Synchronization Integration

**Key Components:**

- Scheduled sync flows
- State management for incremental sync
- Data transformation logic
- Conflict resolution (if bidirectional)
- Batch processing for large datasets

**Configuration Needs:**

- Connection management
- Sync frequency settings
- Field mapping configuration
- Error handling preferences

### Event-Driven Integration

**Key Components:**

- Webhook processing flows
- Event routing logic
- Real-time processing
- Queue management
- Event validation

**Configuration Needs:**

- Webhook endpoints
- Event filtering
- Processing preferences
- Notification settings

### Workflow Automation Integration

**Key Components:**

- Trigger flows for different events
- Multi-step workflow processing
- Conditional logic flows
- Status tracking
- User notification flows

**Configuration Needs:**

- Workflow definitions
- Condition configurations
- User preferences
- Notification settings
