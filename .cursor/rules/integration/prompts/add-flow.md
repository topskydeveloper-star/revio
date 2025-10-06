# Add Flow Prompt

You are adding a new flow to an existing Prismatic integration. Follow this systematic approach to ensure proper implementation and integration with existing flows.

## Prerequisites

- [ ] Read `rules/integration/features/flows.md`
- [ ] Review `rules/integration/02-flow-implementation.md`
- [ ] Understand the existing integration structure

## Flow Planning

### 1. Flow Requirements Analysis

**Flow Purpose:**

- [ ] What specific business process does this flow handle?
- [ ] How does it relate to existing flows?
- [ ] What triggers this flow (schedule, webhook, manual, other flows)?
- [ ] What are the expected inputs and outputs?

**Flow Type Classification:**

- [ ] **Synchronization Flow**: Data sync between systems
- [ ] **Administrative Flow**: Integration management (deployment, cleanup)
- [ ] **Webhook Flow**: Processing external events
- [ ] **Orchestration Flow**: Coordinating multiple operations
- [ ] **Utility Flow**: Helper operations for other flows

**Integration Points:**

- [ ] Does this flow need to invoke other flows?
- [ ] Do other flows need to invoke this flow?
- [ ] What state does it need to read/write?
- [ ] What components does it need to access?

### 2. Technical Requirements

**Data Requirements:**

- [ ] What data sources does the flow access?
- [ ] What data transformations are needed?
- [ ] What validation is required?
- [ ] How much data is expected (performance considerations)?

**Error Handling:**

- [ ] What error scenarios need handling?
- [ ] Should errors be retryable or terminal?
- [ ] What recovery mechanisms are needed?
- [ ] How should errors be reported?

**Performance Considerations:**

- [ ] Is this a long-running operation?
- [ ] Does it process large datasets?
- [ ] Are there rate limiting concerns?
- [ ] Does it need batch processing?

## Flow Implementation

### 1. Basic Flow Structure

Choose the appropriate flow template based on flow type:

#### Synchronization Flow Template

```typescript
import { flow } from "@prismatic-io/spectral";

export const [flowName]Flow = flow({
  name: "[Human Readable Flow Name]",
  stableKey: "[kebab-case-flow-key]",
  description: "[Clear description of what this flow does and when it runs]",

  onTrigger: {
    component: "[triggerComponent]",
    key: "[triggerKey]",
    values: {
      // Trigger configuration
      schedule: "[cron-expression]", // For scheduled flows
    },
  },

  onExecution: async (context, params) => {
    const { logger, components, configVars, instanceState } = context;

    try {
      logger.info("Starting [flow name]");

      // Implementation steps:
      // 1. Validate inputs
      // 2. Fetch data from source
      // 3. Transform data
      // 4. Sync to target
      // 5. Update state
      // 6. Return results

      return Promise.resolve({
        data: {
          success: true,
          // Additional response data
        },
      });

    } catch (error) {
      logger.error(`[Flow name] failed: ${error.message}`);

      // Determine if error should be retryable
      if (isRetryableError(error)) {
        throw error; // Let Prismatic retry
      } else {
        return Promise.resolve({
          data: {
            success: false,
            error: error.message,
          },
        });
      }
    }
  },
});

export default [flowName]Flow;
```

#### Administrative Flow Template

```typescript
import { flow } from "@prismatic-io/spectral";

export const [flowName]Flow = flow({
  name: "[Admin Flow Name]",
  stableKey: "[admin-flow-key]",
  description: "[Description of administrative operation]",

  onTrigger: {
    component: "managementTriggers",
    key: "[triggerType]", // userLevelConfigDeploy, etc.
    values: {},
  },

  onExecution: async (context, params) => {
    const { logger, components, configVars, instanceState } = context;

    try {
      logger.info("Starting [admin operation]");

      // Administrative operations:
      // 1. Setup external resources
      // 2. Initialize state
      // 3. Validate configuration
      // 4. Register webhooks/subscriptions

      return Promise.resolve({
        data: {
          success: true,
          message: "[Success message]",
        },
      });

    } catch (error) {
      logger.error(`[Admin operation] failed: ${error.message}`);

      // Admin flows typically shouldn't throw to avoid deployment failures
      return Promise.resolve({
        data: {
          success: false,
          error: error.message,
        },
      });
    }
  },
});

export default [flowName]Flow;
```

#### Webhook Processing Flow Template

```typescript
import { flow } from "@prismatic-io/spectral";

export const [flowName]Flow = flow({
  name: "[Webhook Processing Flow Name]",
  stableKey: "[webhook-flow-key]",
  description: "[Description of webhook event processing]",

  // No onTrigger - invoked by webhook trigger defined in integration

  onExecution: async (context, params) => {
    const { logger, components, configVars, invokeFlow } = context;

    try {
      // Get webhook payload
      const webhookPayload = params.webhookBody;
      const headers = params.headers;

      // Validate webhook
      if (!webhookPayload || !webhookPayload.event_type) {
        logger.warn("Invalid webhook payload", { payload: webhookPayload });
        return Promise.resolve({
          data: { success: false, error: "Invalid payload" },
        });
      }

      logger.info("Processing webhook event", {
        eventType: webhookPayload.event_type,
        objectId: webhookPayload.data?.id,
      });

      // Process based on event type
      switch (webhookPayload.event_type) {
        case "[event-type-1]":
          await processEventType1(context, webhookPayload);
          break;
        case "[event-type-2]":
          await processEventType2(context, webhookPayload);
          break;
        default:
          logger.warn(`Unhandled event type: ${webhookPayload.event_type}`);
      }

      return Promise.resolve({
        data: {
          success: true,
          eventType: webhookPayload.event_type,
          processed: true,
        },
      });

    } catch (error) {
      logger.error(`Webhook processing failed: ${error.message}`);

      return Promise.resolve({
        data: {
          success: false,
          error: error.message,
        },
      });
    }
  },
});

export default [flowName]Flow;
```

### 2. Flow-Specific Implementation

#### If this is a Data Sync Flow:

- [ ] Read `rules/integration/patterns/data-sync.md`
- [ ] Implement appropriate sync pattern (full, incremental, real-time)
- [ ] Add data transformation logic
- [ ] Include batch processing if needed
- [ ] Implement state management for tracking sync progress

#### If this flow handles State Management:

- [ ] Read `rules/integration/patterns/state-management.md`
- [ ] Define state structure clearly
- [ ] Implement state validation and migration
- [ ] Add cleanup mechanisms
- [ ] Consider cross-flow state coordination

#### If this flow has complex Error Handling:

- [ ] Read `rules/integration/patterns/error-handling.md`
- [ ] Implement retry logic with backoff
- [ ] Add circuit breaker if appropriate
- [ ] Create recovery mechanisms
- [ ] Add error monitoring and alerting

### 3. Integration with Existing Flows

#### Update Flow Registry (`src/flows/index.ts`)

```typescript
// Add import for new flow
import [flowName]Flow from "./[category]/[flowName]";

export default {
  // Existing flows
  existingFlow1,
  existingFlow2,

  // Add new flow
  [flowName]: [flowName]Flow,
};
```

#### Update Flow Organization

Place the flow in the appropriate directory:

- **Sync flows**: `src/flows/sync/`
- **Admin flows**: `src/flows/admin/`
- **Webhook flows**: `src/flows/webhooks/`
- **Utility flows**: `src/flows/utils/`

## Configuration Integration

### 1. Required Configuration Variables

If the flow needs new configuration:

```typescript
// In src/configs/configPages.ts
"[Configuration Name]": configVar({
  dataType: "[string|boolean|number]",
  stableKey: "[config-key]",
  defaultValue: "[default-value]",
  description: "[Clear description of what this configures]",
  pickList: ["[option1]", "[option2]"], // If applicable
  required: [true|false],
})
```

### 2. Flow-Specific Settings

Add any flow-specific configuration to the appropriate config page:

```typescript
"[Flow Category] Settings": configPage({
  elements: {
    "[Flow Setting 1]": configVar({
      // Configuration definition
    }),
    "[Flow Setting 2]": configVar({
      // Configuration definition
    }),
  },
})
```

## Component Dependencies

### 1. Component Usage

If the flow uses new component actions:

```typescript
// In flow implementation
const result = await components.[componentName].[actionName]({
  connection: configVars["[Connection Name]"],
  // Action parameters
});
```

### 2. Component Registry Updates

If new components are needed:

```typescript
// In src/componentRegistry.ts
import newComponent from "@component-manifests/[new-component]";

export const componentRegistry = componentManifests({
  // Existing components
  existingComponent1,
  existingComponent2,

  // Add new component
  newComponent,

  // Management
  managementTriggers,
});
```

## State Management Integration

### 1. Instance State Usage

If the flow needs to persist data:

```typescript
// Reading state
const state = await instanceState.getState();
const flowSpecificData = state.[flowStateKey] || defaultValue;

// Updating state
await instanceState.save({
  ...state,
  [flowStateKey]: {
    // Flow-specific state data
    lastRun: new Date().toISOString(),
    status: "completed",
    results: flowResults,
  },
});
```

### 2. Cross-Flow State Coordination

If the flow needs to coordinate with other flows:

```typescript
// Set coordination state
await crossFlowState.save("[coordination-key]", {
  flowName: "[current-flow]",
  status: "in-progress",
  data: processedData,
});

// Read coordination state from other flows
const coordinationData = await crossFlowState.getState("[coordination-key]");
```

## Testing Implementation

### 1. Unit Tests

Create comprehensive unit tests:

```typescript
// In test/flows/[flowName].test.ts
import { [flowName]Flow } from "../../src/flows/[category]/[flowName]";

describe("[flowName]Flow", () => {
  it("should process data successfully", async () => {
    const mockContext = {
      logger: {
        info: jest.fn(),
        error: jest.fn(),
      },
      components: {
        [componentName]: {
          [actionName]: jest.fn().mockResolvedValue({
            data: mockData,
          }),
        },
      },
      configVars: {
        "[Connection Name]": "mock-connection",
        "[Setting Name]": "mock-value",
      },
      instanceState: {
        getState: jest.fn().mockResolvedValue({}),
        save: jest.fn().mockResolvedValue({}),
      },
    };

    const result = await [flowName]Flow.onExecution(mockContext, {});

    expect(result.data.success).toBe(true);
    expect(mockContext.components.[componentName].[actionName]).toHaveBeenCalled();
  });

  it("should handle errors gracefully", async () => {
    // Test error scenarios
  });

  it("should validate inputs properly", async () => {
    // Test input validation
  });
});
```

### 2. Integration Tests

Test flow interactions:

```typescript
describe("Flow Integration", () => {
  it("should coordinate with other flows", async () => {
    // Test cross-flow coordination
  });

  it("should handle state management correctly", async () => {
    // Test state persistence and retrieval
  });
});
```

## Documentation Updates

### 1. Code Documentation

Add comprehensive TSDoc comments:

````typescript
/**
 * [Flow Name] Flow
 *
 * [Detailed description of what this flow does, when it runs, and how it fits
 * into the overall integration architecture.]
 *
 * @param context - Flow execution context containing logger, components, etc.
 * @param params - Flow parameters (webhook payload, manual triggers, etc.)
 * @returns Promise resolving to flow execution results
 *
 * @example
 * ```typescript
 * // Flow is triggered by [trigger description]
 * // Processes [data description]
 * // Results in [outcome description]
 * ```
 */
````

### 2. README Updates

Update the project README.md:

```markdown
## Flows

### [Flow Category]

#### [Flow Name]

- **Purpose**: [Brief description]
- **Trigger**: [How/when it runs]
- **Configuration**: [Required settings]
- **Dependencies**: [Required components/other flows]
```

## Quality Checklist

### 1. Implementation Quality

- [ ] Follows established naming conventions
- [ ] Implements proper error handling
- [ ] Includes comprehensive logging
- [ ] Handles edge cases appropriately
- [ ] Optimized for expected data volumes

### 2. Integration Quality

- [ ] Properly integrated with existing flows
- [ ] State management is consistent
- [ ] Configuration is properly organized
- [ ] Component usage follows patterns

### 3. Testing Quality

- [ ] Unit tests cover main scenarios
- [ ] Error cases are tested
- [ ] Integration points are validated
- [ ] Performance is acceptable

### 4. Documentation Quality

- [ ] Code is well-documented
- [ ] README is updated
- [ ] Configuration is documented
- [ ] Examples are provided

## Deployment Considerations

### 1. Flow Dependencies

- [ ] All required components are available
- [ ] Configuration variables are defined
- [ ] State dependencies are documented
- [ ] Integration points are tested

### 2. Performance Impact

- [ ] Flow doesn't negatively impact existing flows
- [ ] Resource usage is reasonable
- [ ] Execution time is acceptable
- [ ] Scalability is considered

### 3. Rollback Plan

- [ ] Flow can be safely disabled
- [ ] State changes are reversible
- [ ] Configuration can be reverted
- [ ] Integration points are protected
