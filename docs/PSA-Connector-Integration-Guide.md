# PSA-Connector Integration Guide

## Overview

The PSA-Connector is a comprehensive component manifest that provides seamless integration with Rev.io's PSA (Professional Services Automation) system. It offers a modern OAuth2-based authentication approach and extensive CRUD operations for managing customers, products, calendar items, and integration flows.

## Table of Contents

- [PSA-Connector Integration Guide](#psa-connector-integration-guide)
  - [Overview](#overview)
  - [Table of Contents](#table-of-contents)
  - [Architecture Overview](#architecture-overview)
  - [Authentication \& Connections](#authentication--connections)
    - [PSA Web Connection](#psa-web-connection)
    - [Environment Configuration](#environment-configuration)
  - [Core Capabilities](#core-capabilities)
    - [Customer Management](#customer-management)
    - [Product Management](#product-management)
    - [Calendar Integration](#calendar-integration)
    - [Integration Flow Management](#integration-flow-management)
    - [Configuration Management](#configuration-management)
  - [Service Architecture Integration](#service-architecture-integration)
    - [SyncService Pattern](#syncservice-pattern)
    - [Using PSA-Connector with SyncService](#using-psa-connector-with-syncservice)
    - [Error Handling Best Practices](#error-handling-best-practices)
  - [Integration Patterns](#integration-patterns)
    - [Component Registry Setup](#component-registry-setup)
    - [Flow Implementation](#flow-implementation)
    - [Connection Configuration](#connection-configuration)
  - [Common Use Cases](#common-use-cases)
    - [Customer Synchronization](#customer-synchronization)
    - [Product Synchronization](#product-synchronization)
    - [Integration Instance Management](#integration-instance-management)
  - [Best Practices](#best-practices)
    - [Security](#security)
    - [Error Handling](#error-handling)
    - [Performance](#performance)
    - [Logging](#logging)
  - [Troubleshooting](#troubleshooting)
    - [Common Issues](#common-issues)
    - [Debugging Tips](#debugging-tips)
  - [API Reference](#api-reference)
    - [Actions](#actions)
    - [Connections](#connections)
    - [Data Sources](#data-sources)

## Architecture Overview

The PSA-Connector follows Prismatic's component manifest pattern and integrates with Rev.io's modern API architecture:

- **Component Key**: `psaConnector`
- **Authentication**: OAuth2 with JWT tokens
- **API Architecture**: RESTful endpoints with modern authentication
- **Integration Type**: Component manifest for reuse across integrations

```typescript
// Component structure
export default {
  key: "psaConnector",
  public: false,
  signature: "db059bc1f0dddeea9a99c50a51810f5417ee059d",
  actions,
  dataSources,
  connections,
  triggers,
} as const;
```

## Authentication & Connections

### PSA Web Connection

The PSA-Connector uses OAuth2 authentication with the following configuration:

```typescript
export interface PsaWebConnectionValues {
  tokenUrl?: string;        // Default: https://prismatic-auth.dev.psarev.io/api/v1/authn-service/token/login/oauth
  scopes?: string;          // Default: *
  clientId?: string;        // OAuth2 Client ID
  clientSecret?: string;    // OAuth2 Client Secret
  baseUrl?: string;         // Default: https://api.dev.psarev.io/api/v1
  marketPlaceBaseUrl?: string; // Default: https://prismatic-marketplace.dev.psarev.io/api/v1
}
```

### Environment Configuration

The connector supports both development and production environments:

- **Development**: `api.dev.psarev.io`
- **Production**: `api.psarev.io` (configured via Production Mode setting)

## Core Capabilities

### Customer Management

Complete CRUD operations for Rev.io customers:

**Actions Available:**
- `createCustomer` - Create new customers with full address and contact details
- `updateCustomer` - Update existing customer information
- `getCustomerById` - Retrieve customer by PSA ID
- `getCustomers` - List customers with filtering options

**Customer Types & Statuses:**
- `getAllCustomerTypes` / `createCustomerType` / `updateCustomerType` / `deleteCustomerType`
- `getAllCustomerStatuses` / `createCustomerStatus` / `updateCustomerStatus` / `deleteCustomerStatus`
- `getAllCustomerAddressTypes` / `createCustomerAddressType` / `updateCustomerAddressType` / `deleteCustomerAddressType`
- `getAllCustomerPhoneTypes` / `createCustomerPhoneType` / `updateCustomerPhoneType` / `deleteCustomerPhoneType`
- `getAllCustomerIdentityTypes` / `createCustomerIdentityType` / `updateCustomerIdentityType` / `deleteCustomerIdentityType`

### Product Management

Product lifecycle management:

**Actions Available:**
- `createProduct` - Create new products/services
- `updateProduct` - Update product information
- `getProductById` - Retrieve product by PSA ID

### Calendar Integration

Calendar item management for scheduling:

**Actions Available:**
- `createCalendarItem` - Create calendar entries
- `updateCalendarItem` - Update calendar items
- `deleteCalendarItem` - Remove calendar items
- `getCalendarItemById` - Retrieve specific calendar item
- `getCalendarItems` - List calendar items with filtering
- `getUserCalendarItems` - Get user-specific calendar items

**Calendar Configuration:**
- `getAllCalendarItemTypes` / `getAllActiveCalendarItemTypes`
- `getAllCalendarItemActions` / `getAllActiveCalendarItemActions`
- `getAllCalendarItemPriorities` / `getAllActiveCalendarItemPriorities`

**Ticket Integration:**
- `createTicketCalendarItem` - Link calendar items to tickets
- `deleteTicketCalendarItem` - Remove ticket-calendar links
- `getAllTicketCalendarItems` / `getAllTicketCalendarItemsSorted`

### Integration Flow Management

Manage integration instances and flows:

**Instance Management:**
- `createIntegratedInstance` - Create new integration instances
- `updateIntegratedInstance` - Update instance configuration
- `deleteIntegratedInstance` - Remove instances
- `getIntegratedInstanceById` - Retrieve by PSA ID
- `getIntegratedInstanceByExternalId` - Retrieve by external system ID
- `getAllIntegratedInstances` - List all instances

**Flow Management:**
- `createIntegratedFlow` - Create integration flows
- `updateIntegratedFlow` - Update flow configuration
- `deleteIntegratedFlow` - Remove flows
- `getIntegratedFlowById` - Retrieve specific flow
- `getAllIntegratedFlows` - List all flows

### Configuration Management

**Contact Management:**
- `createContact` - Create contact records
- `updateContact` - Update contact information
- `getContactById` - Retrieve contact by ID
- `getContacts` - List contacts with filtering

**Authentication:**
- `getAuth` - Retrieve authentication information

## Service Architecture Integration

### SyncService Pattern

The PSA-Connector integrates seamlessly with Rev.io's established SyncService pattern, which provides a comprehensive data synchronization framework:

```typescript
export class SyncService {
  private client!: Awaited<ReturnType<typeof createSyncApiClient>>;
  private systemIds: { qbo?: number; psa?: number } = {};
  private typeIds: Record<string, number> = {};
  
  constructor(private connection: Connection) {}
  
  async init(context: ActionContext): Promise<void> {
    // Initialize API client and metadata
  }
}
```

### Using PSA-Connector with SyncService

The PSA-Connector complements the SyncService by providing direct API access while SyncService handles synchronization logic:

```typescript
// In a flow using both patterns
export const syncCustomerFlow = flow({
  name: "Sync Customer Data",
  onExecution: async (context) => {
    // 1. Use SyncService for sync operations
    const syncService = new SyncService(context.configVars["Rev.io PSA"]);
    await syncService.init(context);
    
    // 2. Use PSA-Connector for direct API operations
    const customer = await context.components.psaConnector.createCustomer({
      connectionInput: context.configVars["Rev.io PSA"],
      firstName: "John",
      lastName: "Doe",
      addressLine1: "123 Main St",
      cityMunicipality: "Anytown",
      stateProvinceCode: "CA",
      postalCode: "12345"
    });
    
    // 3. Record the sync operation
    await syncService.recordCustomerLink(qboCustomer, customer.id, MappingState.ACCEPTED, MappingType.AUTO);
  }
});
```

### Error Handling Best Practices

The SyncService includes comprehensive error handling that you should follow when using PSA-Connector:

```typescript
try {
  await context.components.psaConnector.createCustomer(customerData);
} catch (error) {
  // Handle validation errors (400)
  if (error.response?.status === 400) {
    logger.warn("Customer validation failed, skipping", error.response.data);
    incrementFailedCount();
    return;
  }
  
  // Handle duplicate errors (500 disguised as validation)
  if (error.response?.status === 500) {
    const errorMessage = error.response.data;
    if (errorMessage.toLowerCase().includes('already exists')) {
      logger.warn("Duplicate customer, skipping", { customerData, error: errorMessage });
      incrementFailedCount();
      return;
    }
  }
  
  // Rethrow genuine errors
  throw error;
}
```

## Integration Patterns

### Component Registry Setup

Add PSA-Connector to your integration's component registry:

```typescript
// componentRegistry.ts
import { componentManifests } from "@prismatic-io/spectral";
import PSA from "../../PSA-Connector-manifest/src/index";

export const componentRegistry = componentManifests({
  // Other components...
  PSA,
});
```

### Flow Implementation

Use PSA-Connector actions in your flows:

```typescript
// flows/customer/createCustomerFlow.ts
import { flow } from "@prismatic-io/spectral";

export const createCustomerFlow = flow({
  name: "Create Customer in Rev.io",
  description: "Create a new customer in the Rev.io PSA system",
  onExecution: async (context) => {
    const { configVars, inputs, logger } = context;
    
    try {
      const customer = await context.components.psaConnector.createCustomer({
        connectionInput: configVars["Rev.io PSA"],
        identity: inputs.identity || "Residential",
        type: inputs.type || "Customer",
        firstName: inputs.firstName,
        lastName: inputs.lastName,
        companyName: inputs.companyName,
        addressLine1: inputs.addressLine1,
        addressLine2: inputs.addressLine2,
        cityMunicipality: inputs.cityMunicipality,
        stateProvinceCode: inputs.stateProvinceCode,
        postalCode: inputs.postalCode,
        emailAddresses: inputs.emailAddresses,
        status: inputs.status || "Open"
      });
      
      logger.info("Customer created successfully", { customerId: customer.id });
      
      return {
        data: customer,
        message: "Customer created successfully"
      };
    } catch (error) {
      logger.error("Failed to create customer", error);
      throw error;
    }
  }
});
```

### Connection Configuration

Configure the PSA connection in your config pages:

```typescript
// configPages.ts
import { configPage } from "@prismatic-io/spectral";

export const psaConnectionPage = configPage({
  name: "Rev.io PSA Configuration",
  description: "Configure connection to Rev.io PSA system",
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
    }
  ]
});
```

## Common Use Cases

### Customer Synchronization

Sync customers between QuickBooks Online and Rev.io PSA:

```typescript
export const syncQBOCustomerToPSA = async (
  qboCustomer: QBOCustomer,
  context: ActionContext
) => {
  const psaCustomer = await context.components.psaConnector.createCustomer({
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
  
  return psaCustomer;
};
```

### Product Synchronization

Sync products/items between systems:

```typescript
export const syncQBOItemToPSA = async (
  qboItem: QBOItem,
  context: ActionContext
) => {
  const psaProduct = await context.components.psaConnector.createProduct({
    connectionInput: context.configVars["Rev.io PSA"],
    name: qboItem.Name,
    description: qboItem.Description || qboItem.Name,
    sku: qboItem.Sku,
    unitPrice: qboItem.UnitPrice || 0
  });
  
  return psaProduct;
};
```

### Integration Instance Management

Manage integration instances for multi-tenant deployments:

```typescript
export const setupIntegrationInstance = async (context: ActionContext) => {
  // Create instance
  const instance = await context.components.psaConnector.createIntegratedInstance({
    connectionInput: context.configVars["Rev.io PSA"],
    externalInstanceId: context.instance.id,
    externalCustomerId: context.customer.id,
    integrationId: 1, // QuickBooks integration ID
    isActive: true
  });
  
  // Create flows
  const customerSyncFlow = await context.components.psaConnector.createIntegratedFlow({
    connectionInput: context.configVars["Rev.io PSA"],
    instanceId: instance.id,
    flowTypeId: 1, // Customer sync flow type
    webHookUrl: context.webhookUrls["Customer Sync"],
    externalFlowId: context.flow.id
  });
  
  return { instance, flows: [customerSyncFlow] };
};
```

## Best Practices

### Security

1. **Connection Management**: Use Prismatic connections for secure credential storage
2. **Environment Separation**: Configure separate endpoints for dev/prod
3. **Token Management**: Leverage OAuth2 token refresh mechanisms
4. **Sensitive Data**: Never log sensitive customer information

### Error Handling

1. **Graceful Degradation**: Handle API errors without breaking the flow
2. **Retry Logic**: Implement exponential backoff for transient errors
3. **Validation**: Pre-validate data before API calls
4. **Logging**: Log errors with context but avoid sensitive data

### Performance

1. **Batch Operations**: Group related operations when possible
2. **Connection Pooling**: Reuse connections within flows
3. **Caching**: Cache frequently accessed metadata
4. **Pagination**: Handle large result sets properly

### Logging

1. **Structured Logging**: Use consistent log formats
2. **Context**: Include relevant IDs and timestamps
3. **Levels**: Use appropriate log levels (error, warn, info, debug)
4. **PII Protection**: Never log sensitive personal information

## Troubleshooting

### Common Issues

1. **Authentication Failures**
   - Verify OAuth2 credentials
   - Check token expiration
   - Confirm environment URLs

2. **Validation Errors**
   - Review required fields
   - Check data format requirements
   - Validate address and contact information

3. **Duplicate Records**
   - Implement existence checks
   - Handle 500 errors that indicate duplicates
   - Use proper error recovery

### Debugging Tips

1. **Enable Debug Logging**: Set appropriate log levels
2. **Test Connections**: Use the `getAuth` action to verify connectivity
3. **API Documentation**: Reference Rev.io's API documentation for field requirements
4. **Network Issues**: Check firewall and proxy configurations

## API Reference

### Actions

#### Customer Operations
- `createCustomer(values: CreateCustomerValues): Promise<Customer>`
- `updateCustomer(values: UpdateCustomerValues): Promise<Customer>`
- `getCustomerById(values: GetCustomerByIdValues): Promise<Customer>`
- `getCustomers(values: GetCustomersValues): Promise<Customer[]>`

#### Product Operations
- `createProduct(values: CreateProductValues): Promise<Product>`
- `updateProduct(values: UpdateProductValues): Promise<Product>`
- `getProductById(values: GetProductByIdValues): Promise<Product>`

#### Calendar Operations
- `createCalendarItem(values: CreateCalendarItemValues): Promise<CalendarItem>`
- `updateCalendarItem(values: UpdateCalendarItemValues): Promise<CalendarItem>`
- `deleteCalendarItem(values: DeleteCalendarItemValues): Promise<void>`
- `getCalendarItems(values: GetCalendarItemsValues): Promise<CalendarItem[]>`

#### Integration Management
- `createIntegratedInstance(values: CreateIntegratedInstanceValues): Promise<IntegratedInstance>`
- `createIntegratedFlow(values: CreateIntegratedFlowValues): Promise<IntegratedFlow>`
- `getAllIntegratedFlows(values: GetAllIntegratedFlowsValues): Promise<IntegratedFlow[]>`
- `deleteIntegratedFlow(values: DeleteIntegratedFlowValues): Promise<void>`

### Connections

#### PSA Web Connection
```typescript
interface PsaWebConnectionValues {
  tokenUrl?: string;
  scopes?: string;
  clientId?: string;
  clientSecret?: string;
  baseUrl?: string;
  marketPlaceBaseUrl?: string;
}
```

### Data Sources

The PSA-Connector includes data sources for:
- Customer lookups
- Product catalogs
- Calendar item types
- Integration flow types

---

*This documentation covers the essential aspects of integrating with the PSA-Connector. For specific API details and the latest updates, refer to the component manifest source code and Rev.io's API documentation.*