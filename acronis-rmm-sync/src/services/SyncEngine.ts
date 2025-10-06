import { AcronisService } from './AcronisService';
import { RevioService } from './RevioService';
import { 
  CustomerSyncMapping, 
  EndpointMapping, 
  SyncResult, 
  AcronisCustomer, 
  AcronisEndpoint,
  RevioCustomer,
  RevioAsset 
} from '../types';

export class SyncEngine {
  private readonly SLA_CUSTOMER_SYNC_MINUTES = 5; // NFR-1
  private readonly SLA_ENDPOINT_SYNC_MINUTES = 5; // NFR-1
  private readonly SLA_MAX_ENDPOINTS_PER_CUSTOMER = 10000; // NFR-4
  private readonly correlationId: string;

  constructor(
    private acronisService: AcronisService,
    private revioService: RevioService,
    private logger: any
  ) {
    // Generate correlation ID for comprehensive audit logging (NFR-5)
    this.correlationId = this.generateCorrelationId();
  }

  private generateCorrelationId(): string {
    return `sync-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  private logAuditEvent(operation: string, details: any): void {
    // Structured audit logging with correlation IDs (NFR-5)
    this.logger.info('AUDIT_EVENT', {
      correlationId: this.correlationId,
      timestamp: new Date().toISOString(),
      operation,
      ...details
    });
  }

  async syncCustomersBidirectional(): Promise<SyncResult> {
    const startTime = new Date().toISOString();
    let recordsProcessed = 0;
    let recordsUpdated = 0;
    let recordsCreated = 0;
    let recordsFailed = 0;
    const errors: string[] = [];

    try {
      this.logger.info('Starting bidirectional customer synchronization');

      // Get customers from both systems
      const acronisCustomers = await this.acronisService.getCustomers(1000);
      const revioCustomers = await this.revioService.getCustomers(1000);

      this.logger.info(`Found ${acronisCustomers.customers.length} Acronis customers and ${revioCustomers.customers.length} Rev.io customers`);

      // Sync from Acronis to Rev.io
      for (const acronisCustomer of acronisCustomers.customers) {
        recordsProcessed++;
        
        try {
          const existingRevioCustomer = await this.revioService.findCustomerByName(acronisCustomer.name);
          
          if (existingRevioCustomer) {
            // Update existing customer if needed
            const updates = this.mapAcronisToRevioCustomer(acronisCustomer);
            const needsUpdate = this.customerNeedsUpdate(existingRevioCustomer, updates);
            
            if (needsUpdate) {
              await this.revioService.updateCustomer(existingRevioCustomer.id, updates);
              recordsUpdated++;
              // Enhanced structured audit logging (NFR-5)
              this.logAuditEvent('customer_update', {
                operation: 'update',
                source: 'acronis',
                target: 'revio',
                customerId: existingRevioCustomer.id,
                customerName: acronisCustomer.name,
                changes: this.getCustomerChanges(existingRevioCustomer, updates),
                syncType: 'bidirectional'
              });
            }
          } else {
            // Create new customer
            const newCustomer = this.mapAcronisToRevioCustomer(acronisCustomer);
            const created = await this.revioService.createCustomer(newCustomer);
            recordsCreated++;
            // Enhanced structured audit logging (NFR-5)
            this.logAuditEvent('customer_create', {
              operation: 'create',
              source: 'acronis',
              target: 'revio',
              customerId: created.id,
              customerName: acronisCustomer.name,
              data: newCustomer,
              syncType: 'bidirectional'
            });
          }
        } catch (error) {
          recordsFailed++;
          const err = error as any;
          errors.push(`Failed to sync Acronis customer ${acronisCustomer.name}: ${err.message}`);
          this.logger.error(`Failed to sync customer ${acronisCustomer.name}:`, error);
        }
      }

      // Sync from Rev.io to Acronis (only for customers not already synced)
      for (const revioCustomer of revioCustomers.customers) {
        recordsProcessed++;
        
        try {
          // Skip if this customer was already processed from Acronis
          const existingAcronisCustomer = acronisCustomers.customers.find(
            ac => ac.name.toLowerCase() === revioCustomer.name.toLowerCase()
          );
          
          if (!existingAcronisCustomer) {
            // Create new customer in Acronis
            const newCustomer = this.mapRevioToAcronisCustomer(revioCustomer);
            await this.acronisService.createCustomer(newCustomer);
            recordsCreated++;
            this.logger.info(`Created Acronis customer: ${revioCustomer.name}`);
          }
        } catch (error) {
          recordsFailed++;
          const err = error as any;
          errors.push(`Failed to sync Rev.io customer ${revioCustomer.name}: ${err.message}`);
          this.logger.error(`Failed to sync customer ${revioCustomer.name}:`, error);
        }
      }

    } catch (error) {
      const err = error as any;
      errors.push(`Customer sync failed: ${err.message}`);
      this.logger.error('Customer sync failed:', error);
    }

    const endTime = new Date().toISOString();
    const duration = new Date(endTime).getTime() - new Date(startTime).getTime();

    // Performance monitoring and SLA validation
    const durationMinutes = duration / (1000 * 60);
    if (durationMinutes > this.SLA_CUSTOMER_SYNC_MINUTES) {
      this.logger.warn(`Customer sync SLA violation: ${durationMinutes.toFixed(2)} minutes (SLA: ${this.SLA_CUSTOMER_SYNC_MINUTES} minutes)`);
      errors.push(`SLA violation: Sync took ${durationMinutes.toFixed(2)} minutes, exceeds ${this.SLA_CUSTOMER_SYNC_MINUTES} minute SLA`);
    }

    this.logger.info(`Customer sync performance: ${durationMinutes.toFixed(2)} minutes for ${recordsProcessed} records`);

    return {
      success: errors.length === 0,
      recordsProcessed,
      recordsUpdated,
      recordsCreated,
      recordsFailed,
      errors,
      startTime,
      endTime,
      duration,
      slaCompliant: durationMinutes <= this.SLA_CUSTOMER_SYNC_MINUTES
    };
  }

  async syncEndpointsToRevio(customerId?: string): Promise<SyncResult> {
    const startTime = new Date().toISOString();
    let recordsProcessed = 0;
    let recordsUpdated = 0;
    let recordsCreated = 0;
    let recordsFailed = 0;
    const errors: string[] = [];

    try {
      this.logger.info(`Starting endpoint synchronization ${customerId ? `for customer ${customerId}` : 'for all customers'}`);

      // Get endpoints from Acronis
      const acronisEndpoints = await this.acronisService.getEndpoints(customerId, 1000);
      
      this.logger.info(`Found ${acronisEndpoints.endpoints.length} Acronis endpoints`);

      // Validate endpoint count against SLA
      if (acronisEndpoints.endpoints.length > this.SLA_MAX_ENDPOINTS_PER_CUSTOMER) {
        this.logger.warn(`Endpoint count ${acronisEndpoints.endpoints.length} exceeds SLA maximum of ${this.SLA_MAX_ENDPOINTS_PER_CUSTOMER} per customer`);
        errors.push(`SLA violation: ${acronisEndpoints.endpoints.length} endpoints exceed maximum ${this.SLA_MAX_ENDPOINTS_PER_CUSTOMER} per customer`);
      }

      for (const endpoint of acronisEndpoints.endpoints) {
        recordsProcessed++;
        
        try {
          // Find corresponding Rev.io customer
          const revioCustomer = await this.findRevioCustomerForEndpoint(endpoint);
          
          if (!revioCustomer) {
            errors.push(`No Rev.io customer found for Acronis endpoint ${endpoint.name}`);
            recordsFailed++;
            continue;
          }

          // Check if asset already exists in Rev.io
          const existingAsset = await this.revioService.findAssetByHostname(endpoint.hostname, revioCustomer.id);
          
          if (existingAsset) {
            // Update existing asset if needed
            const updates = this.mapEndpointToAsset(endpoint, revioCustomer.id);
            const needsUpdate = this.assetNeedsUpdate(existingAsset, updates);
            
            if (needsUpdate) {
              await this.revioService.updateAsset(existingAsset.id, updates);
              recordsUpdated++;
              this.logger.info(`Updated Rev.io asset: ${endpoint.name}`);
            }
          } else {
            // Create new asset
            const newAsset = this.mapEndpointToAsset(endpoint, revioCustomer.id);
            await this.revioService.createAsset(newAsset);
            recordsCreated++;
            this.logger.info(`Created Rev.io asset: ${endpoint.name}`);
          }
        } catch (error) {
          recordsFailed++;
          const err = error as any;
          errors.push(`Failed to sync endpoint ${endpoint.name}: ${err.message}`);
          this.logger.error(`Failed to sync endpoint ${endpoint.name}:`, error);
        }
      }

    } catch (error) {
      const err = error as any;
      errors.push(`Endpoint sync failed: ${err.message}`);
      this.logger.error('Endpoint sync failed:', error);
    }

    const endTime = new Date().toISOString();
    const duration = new Date(endTime).getTime() - new Date(startTime).getTime();

    // Performance monitoring and SLA validation
    const durationMinutes = duration / (1000 * 60);
    if (durationMinutes > this.SLA_ENDPOINT_SYNC_MINUTES) {
      this.logger.warn(`Endpoint sync SLA violation: ${durationMinutes.toFixed(2)} minutes (SLA: ${this.SLA_ENDPOINT_SYNC_MINUTES} minutes)`);
      errors.push(`SLA violation: Sync took ${durationMinutes.toFixed(2)} minutes, exceeds ${this.SLA_ENDPOINT_SYNC_MINUTES} minute SLA`);
    }

    this.logger.info(`Endpoint sync performance: ${durationMinutes.toFixed(2)} minutes for ${recordsProcessed} records`);

    return {
      success: errors.length === 0,
      recordsProcessed,
      recordsUpdated,
      recordsCreated,
      recordsFailed,
      errors,
      startTime,
      endTime,
      duration,
      slaCompliant: durationMinutes <= this.SLA_ENDPOINT_SYNC_MINUTES
    };
  }

  private async findRevioCustomerForEndpoint(endpoint: AcronisEndpoint): Promise<RevioCustomer | null> {
    try {
      // First try to get the customer from Acronis to get the name
      const acronisCustomer = await this.acronisService.getCustomer(endpoint.customerId);
      return await this.revioService.findCustomerByName(acronisCustomer.name);
    } catch (error) {
      this.logger.warn(`Could not find customer for endpoint ${endpoint.name}:`, error);
      return null;
    }
  }

  private mapAcronisToRevioCustomer(acronisCustomer: AcronisCustomer): Partial<RevioCustomer> {
    const mappedCustomer: Partial<RevioCustomer> = {
      name: acronisCustomer.name,
      email: acronisCustomer.email,
      phone: acronisCustomer.phone,
      address: acronisCustomer.address ? this.formatAddress(acronisCustomer.address) : undefined,
      status: acronisCustomer.enabled ? 'active' : 'inactive',
    };

    // Handle customer hierarchy if supported
    if (acronisCustomer.parent_id && acronisCustomer.parent_id !== this.acronisService['tenantId']) {
      // Find parent customer in Rev.io and set parent relationship
      this.setCustomerHierarchy(mappedCustomer, acronisCustomer.parent_id).catch(error => {
        this.logger.warn(`Failed to set customer hierarchy for ${acronisCustomer.name}: ${error.message}`);
      });
    }

    return mappedCustomer;
  }

  private mapRevioToAcronisCustomer(revioCustomer: RevioCustomer): Partial<AcronisCustomer> {
    return {
      name: revioCustomer.name,
      email: revioCustomer.email,
      phone: revioCustomer.phone,
      enabled: revioCustomer.status === 'active',
    };
  }

  private mapEndpointToAsset(endpoint: AcronisEndpoint, customerId: string): Partial<RevioAsset> {
    return {
      customerId: customerId,
      name: endpoint.name,
      type: 'endpoint',
      hostname: endpoint.hostname,
      ipAddress: endpoint.ipAddress,
      operatingSystem: endpoint.osVersion || endpoint.osType,
      status: this.mapEndpointStatus(endpoint.status),
      lastSeen: endpoint.lastSeen,
      notes: `Acronis RMM Endpoint - Agent Version: ${endpoint.agentVersion || 'Unknown'}`,
    };
  }

  private mapEndpointStatus(acronisStatus: string): 'active' | 'inactive' | 'maintenance' {
    switch (acronisStatus) {
      case 'online':
        return 'active';
      case 'offline':
        return 'inactive';
      case 'maintenance':
        return 'maintenance';
      default:
        return 'inactive';
    }
  }

  private formatAddress(address: any): string {
    const parts = [];
    if (address.street) parts.push(address.street);
    if (address.city) parts.push(address.city);
    if (address.state) parts.push(address.state);
    if (address.zipCode) parts.push(address.zipCode);
    if (address.country) parts.push(address.country);
    return parts.join(', ');
  }

  private customerNeedsUpdate(existing: RevioCustomer, updates: Partial<RevioCustomer>): boolean {
    return (
      existing.name !== updates.name ||
      existing.email !== updates.email ||
      existing.phone !== updates.phone ||
      existing.address !== updates.address ||
      existing.status !== updates.status
    );
  }

  private assetNeedsUpdate(existing: RevioAsset, updates: Partial<RevioAsset>): boolean {
    return (
      existing.name !== updates.name ||
      existing.hostname !== updates.hostname ||
      existing.ipAddress !== updates.ipAddress ||
      existing.operatingSystem !== updates.operatingSystem ||
      existing.status !== updates.status ||
      existing.lastSeen !== updates.lastSeen
    );
  }

  private async setCustomerHierarchy(customer: Partial<RevioCustomer>, parentAcronisId: string): Promise<void> {
    try {
      // Get parent customer from Acronis
      const parentAcronisCustomer = await this.acronisService.getCustomer(parentAcronisId);
      
      // Find corresponding Rev.io parent customer
      const parentRevioCustomer = await this.revioService.findCustomerByName(parentAcronisCustomer.name);
      
      if (parentRevioCustomer) {
        // Set parent relationship in Rev.io customer data
        customer.parentCustomerId = parentRevioCustomer.id;
        this.logger.info(`Set parent relationship: ${customer.name} -> ${parentRevioCustomer.name}`);
      }
    } catch (error) {
      const err = error as any;
      this.logger.warn(`Failed to set parent hierarchy: ${err.message}`);
    }
  }

  private getCustomerChanges(existing: RevioCustomer, updates: Partial<RevioCustomer>): Record<string, { from: any; to: any }> {
    const changes: Record<string, { from: any; to: any }> = {};
    
    if (existing.name !== updates.name) changes.name = { from: existing.name, to: updates.name };
    if (existing.email !== updates.email) changes.email = { from: existing.email, to: updates.email };
    if (existing.phone !== updates.phone) changes.phone = { from: existing.phone, to: updates.phone };
    if (existing.address !== updates.address) changes.address = { from: existing.address, to: updates.address };
    if (existing.status !== updates.status) changes.status = { from: existing.status, to: updates.status };
    
    return changes;
  }
}