# PSA Service Architecture Pattern

## Overview

This document outlines the established service architecture pattern used across Rev.io integrations, specifically focusing on how to integrate the PSA-Connector component with the existing SyncService and client patterns.

## Table of Contents

- [PSA Service Architecture Pattern](#psa-service-architecture-pattern)
  - [Overview](#overview)
  - [Table of Contents](#table-of-contents)
  - [Architecture Components](#architecture-components)
    - [1. PSA-Connector Component](#1-psa-connector-component)
    - [2. SyncService Layer](#2-syncservice-layer)
    - [3. Client Layer](#3-client-layer)
    - [4. Flow Integration](#4-flow-integration)
  - [Implementation Pattern](#implementation-pattern)
    - [Component Registry Setup](#component-registry-setup)
    - [Service Initialization](#service-initialization)
    - [Dual API Approach](#dual-api-approach)
  - [Authentication Architecture](#authentication-architecture)
    - [Modern OAuth2 (PSA-Connector)](#modern-oauth2-psa-connector)
    - [Legacy REST API (SyncService)](#legacy-rest-api-syncservice)
    - [JWT Token Management](#jwt-token-management)
  - [Data Flow Patterns](#data-flow-patterns)
    - [Entity Synchronization Flow](#entity-synchronization-flow)
    - [Error Handling Flow](#error-handling-flow)
    - [Instance Management Flow](#instance-management-flow)
  - [Configuration Patterns](#configuration-patterns)
    - [Connection Configuration](#connection-configuration)
    - [Environment Management](#environment-management)
    - [Config Variables](#config-variables)
  - [Service Layer Integration](#service-layer-integration)
    - [SyncService Methods](#syncservice-methods)
    - [PSA-Connector Integration Points](#psa-connector-integration-points)
    - [Combined Usage Examples](#combined-usage-examples)
  - [Best Practices](#best-practices)
    - [Service Initialization](#service-initialization-1)
    - [Error Handling](#error-handling)
    - [Resource Management](#resource-management)
    - [Logging and Monitoring](#logging-and-monitoring)
  - [Migration Strategy](#migration-strategy)
    - [From Legacy to Modern API](#from-legacy-to-modern-api)
    - [Gradual Adoption](#gradual-adoption)
    - [Testing Strategy](#testing-strategy)
  - [Examples](#examples)
    - [Complete Integration Flow](#complete-integration-flow)
    - [Customer Synchronization](#customer-synchronization)
    - [Error Recovery](#error-recovery)

## Architecture Components

### 1. PSA-Connector Component

The PSA-Connector provides modern OAuth2-based access to Rev.io's PSA API:

- **Component Key**: `psaConnector`
- **Authentication**: OAuth2 with JWT tokens
- **API Coverage**: CRUD operations for customers, products, calendar items, integration management
- **Usage**: Direct API access through Prismatic component actions

### 2. SyncService Layer

The SyncService provides synchronization orchestration and metadata management using the modern marketplace API:

- **Purpose**: Manages data synchronization between external systems and Rev.io
- **Capabilities**: Link management, sync event tracking, conflict resolution  
- **API**: Modern integration-marketplace-api endpoints (integrated-instances, integrated-links, etc.)
- **Authentication**: JWT token-based authentication
- **Usage**: Business logic layer for complex synchronization scenarios

### 3. Client Layer

JWT-authenticated HTTP clients for Rev.io API access:

- **createSyncApiClient**: For modern marketplace/sync API operations
- **createJWTToken**: Token generation and management
- **Environment Support**: Development and production endpoints

### 4. Flow Integration

Prismatic flows that orchestrate the integration:

- **Component Access**: `context.components.psaConnector.*`
- **Service Usage**: Direct instantiation of SyncService
- **Configuration**: Through Prismatic config variables and connections

## Implementation Pattern

### Component Registry Setup

```typescript
// componentRegistry.ts
import { componentManifests } from "@prismatic-io/spectral";
import PSA from "../../PSA-Connector-manifest/src/index";
import quickbooks from "@component-manifests/quickbooks";
import http from "@component-manifests/http";
import managementTriggers from "@component-manifests/management-triggers";

export const componentRegistry = componentManifests({
  quickbooks,
  managementTriggers,
  http,
  PSA, // PSA-Connector component
});
```

### Service Initialization

```typescript
// In a flow
export const syncFlow = flow({
  name: "Comprehensive Sync Flow",
  onExecution: async (context) => {
    const { configVars, logger } = context;
    
    // Initialize SyncService for synchronization operations
    const syncService = new SyncService(configVars["Rev.io PSA"]);
    await syncService.init(context);
    
    // PSA-Connector is available through context.components
    // No separate initialization required
    
    // Use both services as needed
  }
});
```

### Service-Encapsulated Architecture

The architecture encapsulates PSA-Connector calls within service classes for better abstraction and reusability:

```typescript
// Service encapsulates PSA-Connector calls
class CustomerService {
  constructor(
    private context: ActionContext,
    private syncService: SyncService
  ) {}

  async createCustomer(customerData: CustomerInput): Promise<Customer> {
    // PSA-Connector call encapsulated in service
    return await this.context.components.psaConnector.createCustomer({
      connectionInput: this.context.configVars["Rev.io PSA"],
      ...customerData
    });
  }

  async syncCustomer(qboCustomer: QBOCustomer): Promise<void> {
    const customer = await this.createCustomer({
      firstName: qboCustomer.GivenName,
      lastName: qboCustomer.FamilyName,
      // ... map other fields
    });

    // SyncService handles marketplace API operations
    await this.syncService.recordCustomerLink(
      qboCustomer, 
      customer.id, 
      MappingState.ACCEPTED, 
      MappingType.AUTO
    );
  }
}

// In flows - use services, not direct component calls
const customerService = new CustomerService(context, syncService);
await customerService.syncCustomer(qboCustomer);
```

## Authentication Architecture

### Modern OAuth2 (PSA-Connector)

```typescript
// Configured in PSA Web Connection
interface PsaWebConnectionValues {
  tokenUrl: "https://prismatic-auth.dev.psarev.io/api/v1/authn-service/token/login/oauth",
  clientId: "oauth-client-id",
  clientSecret: "oauth-client-secret",
  baseUrl: "https://api.dev.psarev.io/api/v1",
  marketPlaceBaseUrl: "https://prismatic-marketplace.dev.psarev.io/api/v1"
}
```

### Modern Marketplace API (SyncService)

```typescript
// JWT token-based authentication for marketplace API
const token = await createJWTToken(
  connection,
  configVars["Production Mode"] as boolean
);

const client = await createSyncApiClient(
  token,
  configVars["Production Mode"] as boolean
);
// Uses modern endpoints: /integrated-instances, /integrated-links, etc.
```

### JWT Token Management

```typescript
// client.ts
export const createJWTToken = async (
  connection: Connection,
  isProduction: boolean = false
): Promise<string> => {
  // Token generation logic
  // Handles dev/prod environment switching
  // Returns JWT for API authentication
};
```

## Data Flow Patterns

### Entity Synchronization Flow

```mermaid
graph TD
    A[External System] --> B[Integration Flow]
    B --> C{Entity Exists?}
    C -->|No| D[Create via PSA-Connector]
    C -->|Yes| E[Update via PSA-Connector]
    D --> F[Record Link via SyncService]
    E --> G[Update Link via SyncService]
    F --> H[Log Sync Event]
    G --> H[Log Sync Event]
    H --> I[Complete]
```

### Error Handling Flow

```mermaid
graph TD
    A[API Operation] --> B{Success?}
    B -->|Yes| C[Record Success]
    B -->|No| D{Error Type}
    D -->|400 Validation| E[Log & Skip]
    D -->|500 Duplicate| F[Check if Duplicate]
    D -->|Other| G[Retry Logic]
    F -->|Is Duplicate| E
    F -->|Not Duplicate| G
    G --> H{Max Retries?}
    H -->|No| A
    H -->|Yes| I[Fail & Log]
```

### Instance Management Flow

```mermaid
graph TD
    A[Instance Deploy] --> B[Create PSA Instance]
    B --> C[Setup Integration Flows]
    C --> D[Configure Webhooks]
    D --> E[Initialize SyncService]
    E --> F[Create Metadata]
    F --> G[Ready for Sync]
```

## Configuration Patterns

### Connection Configuration

```typescript
// configPages.ts
export const psaConnectionPage = configPage({
  name: "Rev.io PSA Configuration",
  elements: [
    {
      type: "configVar",
      stableKey: "revio-psa-connection",
      displayName: "Rev.io PSA Connection",
      dataType: "connection",
      connection: {
        component: "psaConnector",
        key: "psa-web-connection"
      },
      required: true
    },
    {
      type: "configVar",
      stableKey: "production-mode",
      displayName: "Production Mode",
      dataType: "boolean",
      defaultValue: false,
      description: "Enable production API endpoints"
    }
  ]
});
```

### Environment Management

```typescript
// Environment-aware configuration
const getBaseUrl = (isProduction: boolean) => {
  return isProduction 
    ? "https://api.psarev.io/api/v1"
    : "https://api.dev.psarev.io/api/v1";
};

const getAuthUrl = (isProduction: boolean) => {
  return isProduction
    ? "https://prismatic-auth.psarev.io/api/v1/authn-service/token/login/oauth"
    : "https://prismatic-auth.dev.psarev.io/api/v1/authn-service/token/login/oauth";
};
```

### Config Variables

Standard configuration variables across integrations:

```typescript
interface StandardConfigVars {
  "Rev.io PSA": Connection;           // PSA-Connector OAuth2 connection
  "Rev.io REST API": Connection;      // Legacy REST API connection
  "QuickBooks Online": Connection;    // External system connection
  "Production Mode": boolean;         // Environment selector
  "Sync Direction": string;          // Bidirectional, QBO->PSA, PSA->QBO
}
```

## Service Layer Integration

### SyncService Methods

Key methods for integration with PSA-Connector:

```typescript
class SyncService {
  // Instance management
  async getInstanceByExternalId(id: string): Promise<IntegratedInstance | null>;
  async createInstance(instance: IntegratedInstance): Promise<IntegratedInstance>;
  async updateInstance(instance: IntegratedInstance): Promise<IntegratedInstance>;
  
  // Link management
  async recordCustomerLink(customer: QBOCustomer, psaId: number, state: MappingState, type: MappingType): Promise<void>;
  async recordItemLink(item: QBOItem, psaId: number, state: MappingState, type: MappingType): Promise<void>;
  async findAllExistingMatches(entityType: EntityType): Promise<ExistingMatch[]>;
  
  // Flow management
  async createFlows(context: ActionContext, instance: IntegratedInstance): Promise<IntegratedFlow[]>;
  async createFlowEvent(action: SyncFlowEventAction, executionId: string, flowId: number): Promise<number>;
}
```

### Service Layer Encapsulation

PSA-Connector should be encapsulated within service classes, not called directly from flows:

```typescript
// RECOMMENDED: Service-based approach
class RevioCustomerService {
  constructor(
    private context: ActionContext,
    private syncService: SyncService
  ) {}

  async createCustomer(customerData: CustomerInput): Promise<Customer> {
    // PSA-Connector encapsulated in service method
    return await this.context.components.psaConnector.createCustomer({
      connectionInput: this.context.configVars["Rev.io PSA"],
      ...customerData
    });
  }

  async updateCustomer(id: number, customerData: CustomerInput): Promise<Customer> {
    return await this.context.components.psaConnector.updateCustomer({
      connectionInput: this.context.configVars["Rev.io PSA"],
      id,
      ...customerData
    });
  }

  async syncWithQBO(qboCustomer: QBOCustomer): Promise<void> {
    // Service orchestrates both PSA operations and sync tracking
    const customer = await this.createCustomer(mapQBOToRevio(qboCustomer));
    
    // SyncService tracks the link using marketplace API
    await this.syncService.recordCustomerLink(
      qboCustomer, 
      customer.id, 
      MappingState.ACCEPTED, 
      MappingType.AUTO
    );
  }
}

// In flows - use the service
const customerService = new RevioCustomerService(context, syncService);
await customerService.syncWithQBO(qboCustomer);
```

### Combined Usage Examples

```typescript
export const comprehensiveCustomerSync = async (
  qboCustomer: QBOCustomer,
  context: ActionContext,
  syncService: SyncService
) => {
  try {
    // 1. Check for existing matches
    const existingMatches = await syncService.findAllExistingMatches(EntityType.CUSTOMER);
    const existingMatch = existingMatches.find(m => m.qboId === qboCustomer.Id);
    
    if (existingMatch) {
      // Update existing customer via PSA-Connector
      const updatedCustomer = await context.components.psaConnector.updateCustomer({
        connectionInput: context.configVars["Rev.io PSA"],
        id: existingMatch.psaId,
        firstName: qboCustomer.GivenName,
        lastName: qboCustomer.FamilyName,
        // ... other fields
      });
    } else {
      // Create new customer via PSA-Connector
      const newCustomer = await context.components.psaConnector.createCustomer({
        connectionInput: context.configVars["Rev.io PSA"],
        firstName: qboCustomer.GivenName,
        lastName: qboCustomer.FamilyName,
        companyName: qboCustomer.CompanyName,
        // ... other fields
      });
      
      // Create link via SyncService
      await syncService.recordCustomerLink(
        qboCustomer, 
        newCustomer.id, 
        MappingState.ACCEPTED, 
        MappingType.AUTO
      );
    }
  } catch (error) {
    context.logger.error("Customer sync failed", { qboCustomer, error });
    throw error;
  }
};
```

## Best Practices

### Service Initialization

```typescript
// Always initialize SyncService at the start of flows
const syncService = new SyncService(configVars["Rev.io PSA"]);
await syncService.init(context);

// PSA-Connector is automatically available - no init needed
// Use context.components.psaConnector directly
```

### Error Handling

```typescript
const safeApiCall = async <T>(
  operation: () => Promise<T>,
  fallback: () => T,
  logger: Logger
): Promise<T> => {
  try {
    return await operation();
  } catch (error) {
    if (error.response?.status === 400) {
      logger.warn("Validation error, using fallback", error.response.data);
      return fallback();
    }
    if (error.response?.status === 500 && 
        error.response.data?.toLowerCase().includes('duplicate')) {
      logger.warn("Duplicate record, using fallback", error.response.data);
      return fallback();
    }
    throw error;
  }
};
```

### Resource Management

```typescript
// Efficient service usage pattern
export const efficientSyncFlow = flow({
  name: "Efficient Sync",
  onExecution: async (context) => {
    // Initialize once per flow
    const syncService = new SyncService(configVars["Rev.io PSA"]);
    await syncService.init(context);
    
    // Batch operations when possible
    const customers = await context.components.quickbooks.queryCustomers({
      // query parameters
    });
    
    // Process in chunks to manage memory
    const chunkSize = 50;
    for (let i = 0; i < customers.length; i += chunkSize) {
      const chunk = customers.slice(i, i + chunkSize);
      await Promise.allSettled(
        chunk.map(customer => 
          comprehensiveCustomerSync(customer, context, syncService)
        )
      );
    }
  }
});
```

### Logging and Monitoring

```typescript
// Structured logging with context
const logWithContext = (logger: Logger, level: string, message: string, context: Record<string, any>) => {
  logger[level](message, {
    timestamp: new Date().toISOString(),
    flowId: context.flow?.id,
    instanceId: context.instance?.id,
    customerId: context.customer?.id,
    ...context
  });
};

// Usage
logWithContext(logger, 'info', 'Customer sync started', {
  qboCustomerId: qboCustomer.Id,
  customerName: qboCustomer.DisplayName
});
```

## Migration Strategy

### From Legacy to Modern API

1. **Phase 1**: Add PSA-Connector to existing integrations
2. **Phase 2**: Replace direct API calls with PSA-Connector actions
3. **Phase 3**: Maintain SyncService for business logic
4. **Phase 4**: Optimize based on performance metrics

### Gradual Adoption

```typescript
// Support both patterns during migration
const createCustomerWithFallback = async (customerData: any, context: ActionContext) => {
  try {
    // Try modern API first
    return await context.components.psaConnector.createCustomer({
      connectionInput: context.configVars["Rev.io PSA"],
      ...customerData
    });
  } catch (error) {
    context.logger.warn("PSA-Connector failed, falling back to legacy API", error);
    
    // Fallback to legacy approach
    const token = await createJWTToken(context.configVars["Rev.io PSA"], false);
    const client = await createSyncApiClient(token, false);
    return await client.post("/customers", customerData);
  }
};
```

### Testing Strategy

```typescript
// Test both service layers
describe("PSA Service Architecture", () => {
  it("should sync customer using both PSA-Connector and SyncService", async () => {
    const mockContext = createMockContext();
    const syncService = new SyncService(mockConnection);
    await syncService.init(mockContext);
    
    // Test PSA-Connector
    const customer = await mockContext.components.psaConnector.createCustomer(customerData);
    expect(customer.id).toBeDefined();
    
    // Test SyncService integration
    await syncService.recordCustomerLink(qboCustomer, customer.id, MappingState.ACCEPTED, MappingType.AUTO);
    
    const matches = await syncService.findAllExistingMatches(EntityType.CUSTOMER);
    expect(matches).toContainEqual({
      qboId: qboCustomer.Id,
      psaId: customer.id,
      modifiedDate: expect.any(String)
    });
  });
});
```

## Examples

### Complete Integration Flow

```typescript
export const completeIntegrationFlow = flow({
  name: "Complete QBO to PSA Sync",
  description: "Full synchronization with error handling and monitoring",
  onExecution: async (context) => {
    const { configVars, logger, instance, customer } = context;
    let syncService: SyncService;
    
    try {
      // Initialize services
      syncService = new SyncService(configVars["Rev.io PSA"]);
      await syncService.init(context);
      
      logger.info("Services initialized successfully");
      
      // Setup instance if needed
      let psaInstance = await syncService.getInstanceByExternalId(instance.id);
      if (!psaInstance) {
        psaInstance = await context.components.psaConnector.createIntegratedInstance({
          connectionInput: configVars["Rev.io PSA"],
          externalInstanceId: instance.id,
          externalCustomerId: customer.id,
          integrationId: 1, // QuickBooks
          isActive: true
        });
        
        await syncService.createFlows(context, psaInstance);
        logger.info("New PSA instance created", { instanceId: psaInstance.id });
      }
      
      // Sync customers
      const qboCustomers = await context.components.quickbooks.queryCustomers({
        connectionInput: configVars["QuickBooks Online"],
        maxResults: 1000
      });
      
      logger.info(`Found ${qboCustomers.length} QBO customers to sync`);
      
      const results = {
        processed: 0,
        created: 0,
        updated: 0,
        failed: 0,
        errors: []
      };
      
      for (const qboCustomer of qboCustomers) {
        try {
          await comprehensiveCustomerSync(qboCustomer, context, syncService);
          results.processed++;
          results.created++; // Simplified for example
        } catch (error) {
          results.failed++;
          results.errors.push({
            customerId: qboCustomer.Id,
            error: error.message
          });
          logger.error("Customer sync failed", { qboCustomer: qboCustomer.Id, error });
        }
      }
      
      logger.info("Sync completed", results);
      
      return {
        data: results,
        message: `Sync completed: ${results.processed} processed, ${results.failed} failed`
      };
      
    } catch (error) {
      logger.error("Flow execution failed", error);
      throw error;
    }
  }
});
```

### Customer Synchronization

```typescript
export const advancedCustomerSync = async (
  qboCustomer: QBOCustomer,
  context: ActionContext,
  syncService: SyncService
) => {
  const { logger } = context;
  
  // Start flow event tracking
  const flowId = syncService.getIntegratedFlowId(context, "Customer Sync");
  const eventId = await syncService.createFlowEvent(
    SyncFlowEventAction.INPROGRESS,
    context.executionId,
    flowId
  );
  
  try {
    // Check existing matches
    const existingMatches = await syncService.findAllExistingMatches(EntityType.CUSTOMER);
    const match = existingMatches.find(m => m.qboId === qboCustomer.Id);
    
    let psaCustomer;
    let isUpdate = false;
    
    if (match) {
      // Update existing customer
      psaCustomer = await context.components.psaConnector.updateCustomer({
        connectionInput: context.configVars["Rev.io PSA"],
        id: match.psaId,
        firstName: qboCustomer.GivenName,
        lastName: qboCustomer.FamilyName,
        companyName: qboCustomer.CompanyName,
        addressLine1: qboCustomer.BillAddr?.Line1 || "",
        addressLine2: qboCustomer.BillAddr?.Line2 || "",
        cityMunicipality: qboCustomer.BillAddr?.City || "",
        stateProvinceCode: qboCustomer.BillAddr?.CountrySubDivisionCode || "",
        postalCode: qboCustomer.BillAddr?.PostalCode || "",
        emailAddresses: qboCustomer.PrimaryEmailAddr?.Address || ""
      });
      isUpdate = true;
      
      logger.info("Customer updated", { 
        qboId: qboCustomer.Id, 
        psaId: match.psaId 
      });
    } else {
      // Create new customer
      psaCustomer = await context.components.psaConnector.createCustomer({
        connectionInput: context.configVars["Rev.io PSA"],
        identity: qboCustomer.CompanyName ? "Business" : "Residential",
        firstName: qboCustomer.GivenName,
        lastName: qboCustomer.FamilyName,
        companyName: qboCustomer.CompanyName,
        addressLine1: qboCustomer.BillAddr?.Line1 || "",
        addressLine2: qboCustomer.BillAddr?.Line2 || "",
        cityMunicipality: qboCustomer.BillAddr?.City || "",
        stateProvinceCode: qboCustomer.BillAddr?.CountrySubDivisionCode || "",
        postalCode: qboCustomer.BillAddr?.PostalCode || "",
        emailAddresses: qboCustomer.PrimaryEmailAddr?.Address || ""
      });
      
      logger.info("Customer created", { 
        qboId: qboCustomer.Id, 
        psaId: psaCustomer.id 
      });
    }
    
    // Record/update the link
    await syncService.recordCustomerLink(
      qboCustomer,
      psaCustomer.id,
      MappingState.ACCEPTED,
      MappingType.AUTO
    );
    
    // Update flow event
    await syncService.updateFlowEvent(eventId, SyncFlowEventAction.COMPLETE);
    
    return {
      success: true,
      psaCustomer,
      isUpdate
    };
    
  } catch (error) {
    logger.error("Customer sync failed", { qboCustomer: qboCustomer.Id, error });
    
    // Update flow event
    await syncService.updateFlowEvent(eventId, SyncFlowEventAction.FAILED);
    
    throw error;
  }
};
```

### Error Recovery

```typescript
export const resilientSyncOperation = async <T>(
  operation: () => Promise<T>,
  context: ActionContext,
  maxRetries: number = 3
): Promise<T> => {
  const { logger } = context;
  let lastError: any;
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      
      // Don't retry certain errors
      if (error.response?.status === 400) {
        logger.warn("Validation error - not retrying", error.response.data);
        throw error;
      }
      
      if (error.response?.status === 500 && 
          error.response.data?.toLowerCase().includes('duplicate')) {
        logger.warn("Duplicate error - not retrying", error.response.data);
        throw error;
      }
      
      // Exponential backoff
      const delay = Math.pow(2, attempt) * 1000;
      logger.warn(`Operation failed (attempt ${attempt}/${maxRetries}), retrying in ${delay}ms`, {
        error: error.message,
        status: error.response?.status
      });
      
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  
  logger.error(`Operation failed after ${maxRetries} attempts`, lastError);
  throw lastError;
};

// Usage
const customer = await resilientSyncOperation(
  () => context.components.psaConnector.createCustomer(customerData),
  context,
  3
);
```

---

This service architecture pattern provides a robust foundation for integrating Rev.io's PSA system with external platforms while maintaining flexibility for both modern and legacy API approaches.