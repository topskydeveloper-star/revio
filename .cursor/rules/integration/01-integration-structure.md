# 01: Integration Structure for Prismatic Code-Native Integrations

This rule defines the standard directory structure and file organization for Prismatic code-native integrations.

## 1. Standard Directory Structure

A typical code-native integration should follow this structure:

```
my-integration/
├── src/
│   ├── flows/                   # Flow implementations
│   │   ├── sync/               # Data synchronization flows
│   │   ├── admin/              # Administrative flows
│   │   ├── webhooks/           # Webhook-triggered flows
│   │   └── index.ts            # Flow exports
│   ├── configs/                # Configuration definitions
│   │   ├── configPages.ts      # Configuration page definitions
│   │   ├── connections.ts      # Connection definitions (if custom)
│   │   └── variables.ts        # Configuration variables
│   ├── types/                  # TypeScript type definitions
│   │   ├── api.ts              # External API types
│   │   ├── integration.ts      # Integration-specific types
│   │   └── types.ts            # General types
│   ├── shared/                 # Shared utilities
│   │   ├── mappers/            # Data transformation utilities
│   │   ├── validators/         # Validation utilities
│   │   ├── constants.ts        # Constants and enums
│   │   └── utils.ts            # General utilities
│   ├── store/                  # State management (if needed)
│   │   ├── stateManager.ts     # State management utilities
│   │   └── types.ts            # State-related types
│   ├── componentRegistry.ts    # Component manifest registry
│   ├── client.ts               # API client utilities (if needed)
│   └── index.ts                # Main integration definition
├── test/                       # Test files
│   ├── flows/                  # Flow tests
│   ├── configs/                # Configuration tests
│   ├── shared/                 # Utility tests
│   └── fixtures/               # Test data and fixtures
└── [Other project files]
```

**Key Organization Principles:**

- **Flow Organization:** Group flows by purpose (sync, admin, webhooks) for clarity
- **Configuration Separation:** Keep configuration logic separate from business logic
- **Type Safety:** Centralize type definitions for better maintainability
- **Shared Utilities:** Reuse common functionality across flows
- **State Management:** Handle integration state consistently
- **Testing:** Mirror source structure in test organization

## 2. Core Integration Files

### `src/index.ts` (Integration Entry Point)

```typescript
import { integration } from "@prismatic-io/spectral";
import flows from "./flows";
import configPages from "./configs/configPages";
import componentRegistry from "./componentRegistry";

export default integration({
  name: "My Integration Name",
  description:
    "Description of what this integration does and its business purpose.",
  category: "Data Sync", // or "Communication", "Productivity", etc.
  labels: ["system1", "system2", "sync"],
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

### `src/flows/index.ts` (Flow Registry)

```typescript
import syncFlow1 from "./sync/syncFlow1";
import syncFlow2 from "./sync/syncFlow2";
import adminFlow from "./admin/adminFlow";
import webhookFlow from "./webhooks/webhookFlow";

export default {
  syncFlow1,
  syncFlow2,
  adminFlow,
  webhookFlow,
};
```

### `src/componentRegistry.ts` (Component Management)

- **Prerequisite:** Before writing _any_ code for the component registry, **you MUST first read `rules/integration/features/component-registry.md`** to understand component manifest management.
- **Purpose:** Register all component manifests used by the integration.
- **Usage:** Import and configure component manifests for use in flows.

```typescript
import { componentManifests } from "@prismatic-io/spectral";
import system1Component from "@component-manifests/system1";
import system2Component from "@component-manifests/system2";
import managementTriggers from "@component-manifests/management-triggers";

export const componentRegistry = componentManifests({
  system1Component,
  system2Component,
  managementTriggers,
});

export default componentRegistry;
```

### `src/configs/configPages.ts` (Configuration Management)

- **Prerequisite:** Before writing _any_ code for configuration pages, **you MUST first read `rules/integration/features/config-pages.md`** to understand configuration patterns.
- **Purpose:** Define user-facing configuration interfaces.
- **Usage:** Create configuration pages for connections, variables, and user preferences.

## 3. Flow Organization Patterns

### Synchronization Flows (`src/flows/sync/`)

- **Bidirectional Sync:** Separate flows for each direction (e.g., `system1ToSystem2Flow.ts`, `system2ToSystem1Flow.ts`)
- **Unidirectional Sync:** Single flow for one-way data transfer
- **Batch Processing:** Flows that handle bulk data operations

### Administrative Flows (`src/flows/admin/`)

- **Management Triggers:** User deployment and configuration flows
- **Maintenance:** Data cleanup, state management flows
- **Monitoring:** Health checks and status reporting flows

### Webhook Flows (`src/flows/webhooks/`)

- **Event Processing:** Flows triggered by external webhooks
- **Real-time Updates:** Immediate response to system changes

## 4. Configuration Structure

### Config Pages Organization

```typescript
export const configPages = {
  Connections: configPage({
    elements: {
      "System 1 Connection": connectionConfigVar({...}),
      "System 2 Connection": connectionConfigVar({...}),
    },
  }),
  Settings: configPage({
    elements: {
      "Sync Frequency": configVar({...}),
      "Batch Size": configVar({...}),
    },
  }),
  "Data Mapping": configPage({
    elements: {
      "Field Mappings": configVar({...}),
    },
  }),
};
```

## 5. Type Organization

### API Types (`src/types/api.ts`)

```typescript
// External system API response types
export interface System1User {
  id: string;
  name: string;
  email: string;
}

export interface System2Contact {
  contactId: string;
  fullName: string;
  emailAddress: string;
}
```

### Integration Types (`src/types/integration.ts`)

```typescript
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

## 6. Placement Guidance Summary

| Element                     | Location                            |
| --------------------------- | ----------------------------------- |
| Main Integration Definition | `src/index.ts`                      |
| Flow Implementations        | `src/flows/` (organized by purpose) |
| Configuration Pages         | `src/configs/configPages.ts`        |
| Component Registry          | `src/componentRegistry.ts`          |
| Type Definitions            | `src/types/`                        |
| Shared Utilities            | `src/shared/`                       |
| Data Mappers                | `src/shared/mappers/`               |
| State Management            | `src/store/`                        |
| API Clients                 | `src/client.ts` (if needed)         |
| Tests                       | `test/` (mirroring src structure)   |

## 7. Migration from Single Files

When growing from simple to complex integrations:

1. **Start Simple:** Begin with single files (`src/flows.ts`, `src/configs.ts`)
2. **Refactor Gradually:** Move to directory structure as complexity grows
3. **Maintain Exports:** Ensure index files properly export all functionality
4. **Update Imports:** Update all import paths when restructuring

See [Rule 02: Flow Implementation](./02-flow-implementation) for details on implementing flows within this structure.
