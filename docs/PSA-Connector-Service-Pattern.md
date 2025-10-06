# PSA-Connector Service Pattern

## Overview

This document demonstrates the proper service architecture pattern for encapsulating PSA-Connector component calls within service classes, following Rev.io's established integration patterns.

## Core Principles

1. **Service Encapsulation**: PSA-Connector component calls should be wrapped in service classes, not called directly from flows
2. **Separation of Concerns**: Services handle business logic, flows handle orchestration
3. **Modern API Usage**: Both PSA-Connector (OAuth2) and SyncService (marketplace API) use modern Rev.io APIs
4. **Reusability**: Service classes can be reused across multiple flows and integrations

## Service Architecture

```typescript
// services/revioCustomerService.ts
import { ActionContext } from "@prismatic-io/spectral";
import { SyncService, EntityType, MappingState, MappingType } from "./syncService";
import type { QBOCustomer, Customer, CustomerInput } from "../types";

export class RevioCustomerService {
  constructor(
    private context: ActionContext,
    private syncService: SyncService
  ) {}

  /**
   * Create a new customer in Rev.io PSA
   * Encapsulates PSA-Connector createCustomer action
   */
  async createCustomer(customerData: CustomerInput): Promise<Customer> {
    const { logger, configVars } = this.context;
    
    try {
      logger.info("Creating customer in Rev.io", { 
        customerName: customerData.companyName || `${customerData.firstName} ${customerData.lastName}` 
      });
      
      const customer = await this.context.components.psaConnector.createCustomer({
        connectionInput: configVars["Rev.io PSA"],
        ...customerData
      });
      
      logger.info("Customer created successfully", { customerId: customer.id });
      return customer;
      
    } catch (error) {
      logger.error("Failed to create customer in Rev.io", { customerData, error });
      throw error;
    }
  }

  /**
   * Update an existing customer in Rev.io PSA
   * Encapsulates PSA-Connector updateCustomer action
   */
  async updateCustomer(customerId: number, customerData: CustomerInput): Promise<Customer> {
    const { logger, configVars } = this.context;
    
    try {
      logger.info("Updating customer in Rev.io", { customerId });
      
      const customer = await this.context.components.psaConnector.updateCustomer({
        connectionInput: configVars["Rev.io PSA"],
        id: customerId,
        ...customerData
      });
      
      logger.info("Customer updated successfully", { customerId: customer.id });
      return customer;
      
    } catch (error) {
      logger.error("Failed to update customer in Rev.io", { customerId, error });
      throw error;
    }
  }

  /**
   * Get customer by ID from Rev.io PSA
   * Encapsulates PSA-Connector getCustomerById action
   */
  async getCustomerById(customerId: number): Promise<Customer> {
    const { configVars } = this.context;
    
    return await this.context.components.psaConnector.getCustomerById({
      connectionInput: configVars["Rev.io PSA"],
      id: customerId
    });
  }

  /**
   * List all customers from Rev.io PSA
   * Encapsulates PSA-Connector getCustomers action
   */
  async listCustomers(filter?: any): Promise<Customer[]> {
    const { configVars } = this.context;
    
    return await this.context.components.psaConnector.getCustomers({
      connectionInput: configVars["Rev.io PSA"],
      ...filter
    });
  }

  /**
   * Map QuickBooks customer to Rev.io customer format
   */
  private mapQBOToRevio(qboCustomer: QBOCustomer): CustomerInput {
    return {
      identity: qboCustomer.CompanyName ? "Business" : "Residential",
      type: "Customer",
      firstName: qboCustomer.GivenName || "",
      middleName: qboCustomer.MiddleName || "",
      lastName: qboCustomer.FamilyName || "",
      suffix: qboCustomer.Suffix || "",
      companyName: qboCustomer.CompanyName || "",
      status: qboCustomer.Active ? "Open" : "Closed",
      addressLine1: qboCustomer.BillAddr?.Line1 || "",
      addressLine2: qboCustomer.BillAddr?.Line2 || "",
      cityMunicipality: qboCustomer.BillAddr?.City || "",
      stateProvinceCode: qboCustomer.BillAddr?.CountrySubDivisionCode || "",
      postalCode: qboCustomer.BillAddr?.PostalCode || "",
      postalCodeExtension: "",
      countryCode: qboCustomer.BillAddr?.Country || "USA",
      emailAddresses: qboCustomer.PrimaryEmailAddr?.Address || "",
      website: qboCustomer.WebAddr?.URI || ""
    };
  }

  /**
   * Synchronize a QuickBooks customer to Rev.io
   * Orchestrates both PSA-Connector operations and SyncService tracking
   */
  async syncQBOCustomer(qboCustomer: QBOCustomer): Promise<Customer> {
    const { logger } = this.context;
    
    try {
      // Check for existing matches using marketplace API
      const existingMatches = await this.syncService.findAllExistingMatches(EntityType.CUSTOMER);
      const existingMatch = existingMatches.find(m => m.qboId === qboCustomer.Id);
      
      let customer: Customer;
      const customerData = this.mapQBOToRevio(qboCustomer);
      
      if (existingMatch) {
        logger.info("Updating existing customer", { 
          qboId: qboCustomer.Id, 
          psaId: existingMatch.psaId 
        });
        
        // Update existing customer
        customer = await this.updateCustomer(existingMatch.psaId, customerData);
        
        // Update link via marketplace API
        await this.syncService.recordCustomerLink(
          qboCustomer,
          customer.id,
          MappingState.ACCEPTED,
          MappingType.AUTO
        );
      } else {
        logger.info("Creating new customer", { qboId: qboCustomer.Id });
        
        // Create new customer
        customer = await this.createCustomer(customerData);
        
        // Create link via marketplace API
        await this.syncService.recordCustomerLink(
          qboCustomer,
          customer.id,
          MappingState.ACCEPTED,
          MappingType.AUTO
        );
      }
      
      logger.info("Customer sync completed", { 
        qboId: qboCustomer.Id, 
        psaId: customer.id 
      });
      
      return customer;
      
    } catch (error) {
      logger.error("Customer sync failed", { 
        qboId: qboCustomer.Id,
        customerName: qboCustomer.DisplayName,
        error 
      });
      throw error;
    }
  }

  /**
   * Batch sync multiple QuickBooks customers
   */
  async batchSyncQBOCustomers(
    qboCustomers: QBOCustomer[],
    options: { chunkSize?: number; continueOnError?: boolean } = {}
  ): Promise<{ succeeded: Customer[]; failed: Array<{ customer: QBOCustomer; error: any }> }> {
    const { logger } = this.context;
    const { chunkSize = 50, continueOnError = true } = options;
    
    logger.info(`Starting batch sync of ${qboCustomers.length} customers`);
    
    const results = {
      succeeded: [] as Customer[],
      failed: [] as Array<{ customer: QBOCustomer; error: any }>
    };
    
    // Process in chunks to manage memory and API rate limits
    for (let i = 0; i < qboCustomers.length; i += chunkSize) {
      const chunk = qboCustomers.slice(i, i + chunkSize);
      
      logger.info(`Processing chunk ${Math.floor(i / chunkSize) + 1}`, {
        startIndex: i,
        endIndex: Math.min(i + chunkSize, qboCustomers.length)
      });
      
      const chunkResults = await Promise.allSettled(
        chunk.map(customer => this.syncQBOCustomer(customer))
      );
      
      chunkResults.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          results.succeeded.push(result.value);
        } else if (continueOnError) {
          results.failed.push({
            customer: chunk[index],
            error: result.reason
          });
        } else {
          // If not continuing on error, throw immediately
          throw result.reason;
        }
      });
    }
    
    logger.info("Batch sync completed", {
      total: qboCustomers.length,
      succeeded: results.succeeded.length,
      failed: results.failed.length
    });
    
    return results;
  }
}
```

## Product Service Example

```typescript
// services/revioProductService.ts
import { ActionContext } from "@prismatic-io/spectral";
import { SyncService, EntityType, MappingState, MappingType } from "./syncService";
import type { QBOItem, Product, ProductInput } from "../types";

export class RevioProductService {
  constructor(
    private context: ActionContext,
    private syncService: SyncService
  ) {}

  /**
   * Create a new product in Rev.io PSA
   */
  async createProduct(productData: ProductInput): Promise<Product> {
    const { logger, configVars } = this.context;
    
    try {
      logger.info("Creating product in Rev.io", { productName: productData.name });
      
      const product = await this.context.components.psaConnector.createProduct({
        connectionInput: configVars["Rev.io PSA"],
        ...productData
      });
      
      logger.info("Product created successfully", { productId: product.id });
      return product;
      
    } catch (error) {
      logger.error("Failed to create product in Rev.io", { productData, error });
      throw error;
    }
  }

  /**
   * Update an existing product in Rev.io PSA
   */
  async updateProduct(productId: number, productData: ProductInput): Promise<Product> {
    const { logger, configVars } = this.context;
    
    try {
      logger.info("Updating product in Rev.io", { productId });
      
      const product = await this.context.components.psaConnector.updateProduct({
        connectionInput: configVars["Rev.io PSA"],
        id: productId,
        ...productData
      });
      
      logger.info("Product updated successfully", { productId: product.id });
      return product;
      
    } catch (error) {
      logger.error("Failed to update product in Rev.io", { productId, error });
      throw error;
    }
  }

  /**
   * Map QuickBooks item to Rev.io product format
   */
  private mapQBOToRevio(qboItem: QBOItem): ProductInput {
    return {
      name: qboItem.Name,
      description: qboItem.Description || qboItem.Name,
      sku: qboItem.Sku || "",
      unitPrice: qboItem.UnitPrice || 0,
      type: qboItem.Type === "Service" ? "Service" : "Product",
      active: qboItem.Active
    };
  }

  /**
   * Synchronize a QuickBooks item to Rev.io product
   */
  async syncQBOItem(qboItem: QBOItem): Promise<Product> {
    const { logger } = this.context;
    
    try {
      // Check for existing matches using marketplace API
      const existingMatches = await this.syncService.findAllExistingMatches(EntityType.PRODUCT);
      const existingMatch = existingMatches.find(m => m.qboId === qboItem.Id);
      
      let product: Product;
      const productData = this.mapQBOToRevio(qboItem);
      
      if (existingMatch) {
        logger.info("Updating existing product", { 
          qboId: qboItem.Id, 
          psaId: existingMatch.psaId 
        });
        
        product = await this.updateProduct(existingMatch.psaId, productData);
        
        await this.syncService.recordItemLink(
          qboItem,
          product.id,
          MappingState.ACCEPTED,
          MappingType.AUTO
        );
      } else {
        logger.info("Creating new product", { qboId: qboItem.Id });
        
        product = await this.createProduct(productData);
        
        await this.syncService.recordItemLink(
          qboItem,
          product.id,
          MappingState.ACCEPTED,
          MappingType.AUTO
        );
      }
      
      logger.info("Product sync completed", { 
        qboId: qboItem.Id, 
        psaId: product.id 
      });
      
      return product;
      
    } catch (error) {
      logger.error("Product sync failed", { 
        qboId: qboItem.Id,
        productName: qboItem.Name,
        error 
      });
      throw error;
    }
  }
}
```

## Integration Management Service

```typescript
// services/integrationManagementService.ts
import { ActionContext } from "@prismatic-io/spectral";
import { SyncService } from "./syncService";
import type { IntegratedInstance, IntegratedFlow } from "../types";

export class IntegrationManagementService {
  constructor(
    private context: ActionContext,
    private syncService: SyncService
  ) {}

  /**
   * Setup integration instance for customer
   */
  async setupInstance(): Promise<IntegratedInstance> {
    const { logger, instance, customer, configVars } = this.context;
    
    try {
      // Check if instance already exists
      let psaInstance = await this.syncService.getInstanceByExternalId(instance.id);
      
      if (psaInstance) {
        logger.info("Instance already exists", { instanceId: psaInstance.id });
        
        // Update if needed
        if (!psaInstance.isActive) {
          psaInstance.isActive = true;
          psaInstance = await this.syncService.updateInstance(psaInstance);
          logger.info("Instance reactivated", { instanceId: psaInstance.id });
        }
      } else {
        // Create new instance using PSA-Connector
        psaInstance = await this.context.components.psaConnector.createIntegratedInstance({
          connectionInput: configVars["Rev.io PSA"],
          externalInstanceId: instance.id,
          externalCustomerId: customer.id,
          integrationId: await this.getIntegrationId(),
          isActive: true
        });
        
        logger.info("New instance created", { instanceId: psaInstance.id });
        
        // Setup flows
        await this.setupFlows(psaInstance);
      }
      
      return psaInstance;
      
    } catch (error) {
      logger.error("Failed to setup instance", { error });
      throw error;
    }
  }

  /**
   * Setup integration flows
   */
  private async setupFlows(instance: IntegratedInstance): Promise<IntegratedFlow[]> {
    const { logger, webhookUrls, flow, configVars } = this.context;
    
    const flows: IntegratedFlow[] = [];
    
    for (const [flowName, url] of Object.entries(webhookUrls)) {
      try {
        const flowTypeId = this.getFlowTypeId(flowName);
        
        if (flowTypeId) {
          const integratedFlow = await this.context.components.psaConnector.createIntegratedFlow({
            connectionInput: configVars["Rev.io PSA"],
            instanceId: instance.id,
            flowTypeId,
            webHookUrl: url,
            externalFlowId: flow.id
          });
          
          flows.push(integratedFlow);
          logger.info("Flow created", { flowName, flowId: integratedFlow.id });
        }
      } catch (error) {
        logger.error("Failed to create flow", { flowName, error });
        // Continue with other flows
      }
    }
    
    return flows;
  }

  /**
   * Cleanup integration instance
   */
  async cleanupInstance(): Promise<void> {
    const { logger, instance, configVars } = this.context;
    
    try {
      const psaInstance = await this.syncService.getInstanceByExternalId(instance.id);
      
      if (psaInstance) {
        // Delete all flows
        const flows = await this.context.components.psaConnector.getAllIntegratedFlows({
          connectionInput: configVars["Rev.io PSA"]
        });
        
        for (const flow of flows) {
          if (flow.integratedInstanceId === psaInstance.id) {
            await this.context.components.psaConnector.deleteIntegratedFlow({
              connectionInput: configVars["Rev.io PSA"],
              flowIdInput: flow.id.toString()
            });
            logger.info("Flow deleted", { flowId: flow.id });
          }
        }
        
        // Deactivate instance
        psaInstance.isActive = false;
        await this.syncService.updateInstance(psaInstance);
        
        logger.info("Instance cleanup completed", { instanceId: psaInstance.id });
      }
    } catch (error) {
      logger.error("Failed to cleanup instance", { error });
      throw error;
    }
  }

  private async getIntegrationId(): Promise<number> {
    const integration = await this.syncService.getIntegration();
    return integration.id;
  }

  private getFlowTypeId(flowName: string): number | null {
    const flowTypeMap: Record<string, number> = {
      "Sync Customers from QuickBooks Online": 1,
      "Sync Products from QuickBooks Online": 2,
      // Add more flow type mappings as needed
    };
    
    return flowTypeMap[flowName] || null;
  }
}
```

## Flow Implementation

```typescript
// flows/syncCustomersFlow.ts
import { flow } from "@prismatic-io/spectral";
import { SyncService } from "../services/syncService";
import { RevioCustomerService } from "../services/revioCustomerService";
import { IntegrationManagementService } from "../services/integrationManagementService";

export const syncCustomersFlow = flow({
  name: "Sync Customers from QuickBooks Online",
  description: "Synchronize QuickBooks Online customers to Rev.io PSA",
  
  onExecution: async (context) => {
    const { logger, configVars } = context;
    
    logger.info("Starting customer synchronization flow");
    
    try {
      // Initialize services
      const syncService = new SyncService(configVars["Rev.io PSA"]);
      await syncService.init(context);
      
      const customerService = new RevioCustomerService(context, syncService);
      const integrationService = new IntegrationManagementService(context, syncService);
      
      // Setup instance if needed
      await integrationService.setupInstance();
      
      // Get customers from QuickBooks
      const qboCustomers = await context.components.quickbooks.queryCustomers({
        connectionInput: configVars["QuickBooks Online"],
        maxResults: 1000
      });
      
      logger.info(`Found ${qboCustomers.length} customers to sync`);
      
      // Sync customers using the service
      const results = await customerService.batchSyncQBOCustomers(qboCustomers, {
        chunkSize: 50,
        continueOnError: true
      });
      
      // Log results
      if (results.failed.length > 0) {
        logger.warn(`${results.failed.length} customers failed to sync`, {
          failedCustomers: results.failed.map(f => ({
            id: f.customer.Id,
            name: f.customer.DisplayName,
            error: f.error.message
          }))
        });
      }
      
      return {
        data: {
          processed: qboCustomers.length,
          succeeded: results.succeeded.length,
          failed: results.failed.length
        },
        message: `Synchronized ${results.succeeded.length} of ${qboCustomers.length} customers`
      };
      
    } catch (error) {
      logger.error("Customer sync flow failed", { error });
      throw error;
    }
  }
});
```

## Benefits of This Pattern

### 1. Separation of Concerns
- **Services**: Handle business logic and API interactions
- **Flows**: Handle orchestration and error handling
- **Components**: Provide raw API access

### 2. Reusability
- Services can be used across multiple flows
- Common patterns are encapsulated in service methods
- Easy to share between integrations

### 3. Testability
- Services can be unit tested independently
- Mock PSA-Connector calls in tests
- Test business logic without flow complexity

### 4. Maintainability
- Changes to API interactions are isolated in services
- Flows remain simple and focused
- Easy to update when APIs change

### 5. Error Handling
- Centralized error handling in services
- Consistent logging patterns
- Graceful degradation options

## Testing Example

```typescript
// services/__tests__/revioCustomerService.test.ts
import { RevioCustomerService } from "../revioCustomerService";
import { SyncService } from "../syncService";

describe("RevioCustomerService", () => {
  let service: RevioCustomerService;
  let mockContext: any;
  let mockSyncService: jest.Mocked<SyncService>;

  beforeEach(() => {
    mockContext = {
      logger: {
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn()
      },
      configVars: {
        "Rev.io PSA": { /* mock connection */ }
      },
      components: {
        psaConnector: {
          createCustomer: jest.fn(),
          updateCustomer: jest.fn(),
          getCustomerById: jest.fn(),
          getCustomers: jest.fn()
        }
      }
    };

    mockSyncService = {
      findAllExistingMatches: jest.fn(),
      recordCustomerLink: jest.fn(),
      // ... other mock methods
    } as any;

    service = new RevioCustomerService(mockContext, mockSyncService);
  });

  describe("createCustomer", () => {
    it("should create customer and log success", async () => {
      const customerData = {
        firstName: "John",
        lastName: "Doe",
        addressLine1: "123 Main St",
        cityMunicipality: "Anytown",
        stateProvinceCode: "CA",
        postalCode: "12345"
      };

      const mockCustomer = { id: 123, ...customerData };
      mockContext.components.psaConnector.createCustomer.mockResolvedValue(mockCustomer);

      const result = await service.createCustomer(customerData);

      expect(result).toEqual(mockCustomer);
      expect(mockContext.components.psaConnector.createCustomer).toHaveBeenCalledWith({
        connectionInput: mockContext.configVars["Rev.io PSA"],
        ...customerData
      });
      expect(mockContext.logger.info).toHaveBeenCalledWith(
        "Customer created successfully",
        { customerId: 123 }
      );
    });

    it("should handle creation errors", async () => {
      const customerData = { firstName: "John", lastName: "Doe" };
      const error = new Error("API Error");
      
      mockContext.components.psaConnector.createCustomer.mockRejectedValue(error);

      await expect(service.createCustomer(customerData)).rejects.toThrow("API Error");
      expect(mockContext.logger.error).toHaveBeenCalledWith(
        "Failed to create customer in Rev.io",
        { customerData, error }
      );
    });
  });

  describe("syncQBOCustomer", () => {
    it("should create new customer when no match exists", async () => {
      const qboCustomer = {
        Id: "QBO123",
        DisplayName: "John Doe",
        GivenName: "John",
        FamilyName: "Doe",
        BillAddr: {
          Line1: "123 Main St",
          City: "Anytown",
          CountrySubDivisionCode: "CA",
          PostalCode: "12345"
        }
      };

      mockSyncService.findAllExistingMatches.mockResolvedValue([]);
      mockContext.components.psaConnector.createCustomer.mockResolvedValue({ id: 456 });

      const result = await service.syncQBOCustomer(qboCustomer);

      expect(result.id).toBe(456);
      expect(mockSyncService.recordCustomerLink).toHaveBeenCalled();
    });

    it("should update existing customer when match exists", async () => {
      const qboCustomer = {
        Id: "QBO123",
        DisplayName: "John Doe",
        GivenName: "John",
        FamilyName: "Doe"
      };

      mockSyncService.findAllExistingMatches.mockResolvedValue([
        { qboId: "QBO123", psaId: 789, modifiedDate: "2024-01-01" }
      ]);
      mockContext.components.psaConnector.updateCustomer.mockResolvedValue({ id: 789 });

      const result = await service.syncQBOCustomer(qboCustomer);

      expect(result.id).toBe(789);
      expect(mockContext.components.psaConnector.updateCustomer).toHaveBeenCalled();
      expect(mockSyncService.recordCustomerLink).toHaveBeenCalled();
    });
  });
});
```

## Migration Guide

If you have existing flows that call PSA-Connector directly, here's how to migrate:

### Before (Direct Component Calls)
```typescript
// Old pattern - direct component calls in flows
export const oldFlow = flow({
  onExecution: async (context) => {
    const customer = await context.components.psaConnector.createCustomer({
      connectionInput: context.configVars["Rev.io PSA"],
      firstName: "John",
      lastName: "Doe"
    });
    
    await syncService.recordCustomerLink(qboCustomer, customer.id, ...);
  }
});
```

### After (Service Pattern)
```typescript
// New pattern - encapsulated in services
export const newFlow = flow({
  onExecution: async (context) => {
    const syncService = new SyncService(context.configVars["Rev.io PSA"]);
    await syncService.init(context);
    
    const customerService = new RevioCustomerService(context, syncService);
    const customer = await customerService.syncQBOCustomer(qboCustomer);
  }
});
```

## Summary

The service pattern provides:

1. **Clean separation** between API calls and business logic
2. **Consistent error handling** across all operations
3. **Reusable components** for multiple integrations
4. **Easy testing** with mockable dependencies
5. **Clear documentation** of available operations
6. **Future-proof architecture** that can adapt to API changes

Both PSA-Connector (OAuth2 API) and SyncService (marketplace API) are modern Rev.io APIs that work together to provide comprehensive integration capabilities.