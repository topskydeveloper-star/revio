import { HttpClient } from '@prismatic-io/spectral';
import { AcronisCustomer, AcronisEndpoint, AcronisAlert, AcronisUser, AcronisProduct, AcronisPricingPlan, SyncConfiguration } from '../types';

interface RetryConfig {
  maxRetries: number;
  backoffMs: number;
  backoffMultiplier: number;
}

interface CircuitBreakerState {
  failures: number;
  lastFailureTime: number;
  state: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
}

export class AcronisService {
  private baseUrl: string;
  private tenantId: string;
  private accessToken?: string;
  private tokenExpiration?: Date;
  private readonly retryConfig: RetryConfig = {
    maxRetries: 3,
    backoffMs: 1000,
    backoffMultiplier: 2,
  };
  private readonly circuitBreaker: CircuitBreakerState = {
    failures: 0,
    lastFailureTime: 0,
    state: 'CLOSED',
  };
  private readonly circuitBreakerConfig = {
    failureThreshold: 5,
    timeoutMs: 60000, // 1 minute
    halfOpenMaxCalls: 3,
  };

  constructor(
    private httpClient: HttpClient,
    private config: SyncConfiguration
  ) {
    this.baseUrl = config.acronisInstanceUrl.replace(/\/$/, '');
    this.tenantId = config.credentials.tenantId;
  }

  private async ensureAuthentication(): Promise<void> {
    if (this.accessToken && this.tokenExpiration && this.tokenExpiration > new Date()) {
      return;
    }

    try {
      const response = await this.httpClient.post({
        url: `${this.baseUrl}/api/2/idp/token`,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        data: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: this.config.credentials.clientId,
          client_secret: this.config.credentials.clientSecret,
        }).toString(),
      });

      this.accessToken = response.data.access_token;
      const expiresIn = response.data.expires_in || 3600;
      this.tokenExpiration = new Date(Date.now() + (expiresIn - 60) * 1000); // Refresh 1 minute early
    } catch (error) {
      const err = error as any;
      throw new Error(`Failed to authenticate with Acronis: ${err.message}`);
    }
  }

  private async makeAuthenticatedRequest(
    method: 'get' | 'post' | 'put' | 'delete',
    endpoint: string,
    data?: any
  ): Promise<any> {
    return this.withCircuitBreaker(async () => {
      return this.withRetry(async () => {
        await this.ensureAuthentication();

        const config = {
          url: `${this.baseUrl}${endpoint}`,
          headers: {
            'Authorization': `Bearer ${this.accessToken}`,
            'Content-Type': 'application/json',
          },
          ...(data && { data }),
        };

        try {
          const response = await this.httpClient[method](config);
          this.onRequestSuccess();
          return response;
        } catch (error) {
          this.onRequestFailure(error as any);
          throw error;
        }
      });
    });
  }

  private async withRetry<T>(operation: () => Promise<T>): Promise<T> {
    let lastError: Error = new Error('Unknown error');
    
    for (let attempt = 0; attempt <= this.retryConfig.maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error as Error;
        
        if (attempt === this.retryConfig.maxRetries) {
          break;
        }

        // Don't retry on authentication errors or client errors (4xx)
        if (this.isNonRetryableError(error)) {
          break;
        }

        const delay = this.retryConfig.backoffMs * Math.pow(this.retryConfig.backoffMultiplier, attempt);
        await this.sleep(delay);
      }
    }
    
    throw new Error(`Request failed after ${this.retryConfig.maxRetries + 1} attempts: ${lastError.message}`);
  }

  private async withCircuitBreaker<T>(operation: () => Promise<T>): Promise<T> {
    if (this.circuitBreaker.state === 'OPEN') {
      const timeSinceFailure = Date.now() - this.circuitBreaker.lastFailureTime;
      if (timeSinceFailure < this.circuitBreakerConfig.timeoutMs) {
        throw new Error('Circuit breaker is OPEN - service temporarily unavailable');
      } else {
        this.circuitBreaker.state = 'HALF_OPEN';
      }
    }

    try {
      const result = await operation();
      
      if (this.circuitBreaker.state === 'HALF_OPEN') {
        this.circuitBreaker.state = 'CLOSED';
        this.circuitBreaker.failures = 0;
      }
      
      return result;
    } catch (error) {
      this.circuitBreaker.failures++;
      this.circuitBreaker.lastFailureTime = Date.now();
      
      if (this.circuitBreaker.failures >= this.circuitBreakerConfig.failureThreshold) {
        this.circuitBreaker.state = 'OPEN';
      }
      
      throw error;
    }
  }

  private isNonRetryableError(error: any): boolean {
    const status = error.response?.status;
    return status && (status === 401 || status === 403 || status === 404 || (status >= 400 && status < 500));
  }

  private onRequestSuccess(): void {
    // Reset circuit breaker on successful requests
    if (this.circuitBreaker.failures > 0) {
      this.circuitBreaker.failures = Math.max(0, this.circuitBreaker.failures - 1);
    }
  }

  private onRequestFailure(error: any): void {
    // Additional error logging can be added here
    const status = error.response?.status;
    const message = error.response?.data?.message || error.message;
    
    if (status === 429) {
      throw new Error(`Rate limit exceeded: ${message}`);
    }
    
    if (status >= 500) {
      throw new Error(`Acronis server error (${status}): ${message}`);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async getCustomers(limit = 100, offset = 0): Promise<{ customers: AcronisCustomer[]; totalCount: number }> {
    const response = await this.makeAuthenticatedRequest('get', 
      `/api/2/tenants?parent_id=${this.tenantId}&limit=${limit}&offset=${offset}`);

    return {
      customers: response.data.items || [],
      totalCount: response.data.paging?.total_items || 0,
    };
  }

  async getCustomer(customerId: string): Promise<AcronisCustomer> {
    const response = await this.makeAuthenticatedRequest('get', `/api/2/tenants/${customerId}`);
    return response.data;
  }

  async createCustomer(customer: Partial<AcronisCustomer>): Promise<AcronisCustomer> {
    const customerData = {
      name: customer.name,
      parent_id: this.tenantId,
      kind: 'customer',
      enabled: true,
      ...customer,
    };

    const response = await this.makeAuthenticatedRequest('post', '/api/2/tenants', customerData);
    return response.data;
  }

  async updateCustomer(customerId: string, updates: Partial<AcronisCustomer>): Promise<AcronisCustomer> {
    const response = await this.makeAuthenticatedRequest('put', `/api/2/tenants/${customerId}`, updates);
    return response.data;
  }

  async getEndpoints(customerId?: string, limit = 100, offset = 0): Promise<{ endpoints: AcronisEndpoint[]; totalCount: number }> {
    let endpoint = `/api/2/devices?limit=${limit}&offset=${offset}`;
    if (customerId) {
      endpoint += `&tenant_id=${customerId}`;
    }

    const response = await this.makeAuthenticatedRequest('get', endpoint);

    return {
      endpoints: response.data.items || [],
      totalCount: response.data.paging?.total_items || 0,
    };
  }

  async getEndpoint(endpointId: string): Promise<AcronisEndpoint> {
    const response = await this.makeAuthenticatedRequest('get', `/api/2/devices/${endpointId}`);
    return response.data;
  }

  async getAlerts(
    customerId?: string,
    severity?: string,
    status?: string,
    limit = 100,
    offset = 0
  ): Promise<{ alerts: AcronisAlert[]; totalCount: number }> {
    let endpoint = `/api/2/alerts?limit=${limit}&offset=${offset}`;
    
    if (customerId) endpoint += `&tenant_id=${customerId}`;
    if (severity) endpoint += `&severity=${severity}`;
    if (status) endpoint += `&status=${status}`;

    const response = await this.makeAuthenticatedRequest('get', endpoint);

    return {
      alerts: response.data.items || [],
      totalCount: response.data.paging?.total_items || 0,
    };
  }

  async getAlert(alertId: string): Promise<AcronisAlert> {
    const response = await this.makeAuthenticatedRequest('get', `/api/2/alerts/${alertId}`);
    return response.data;
  }

  async acknowledgeAlert(alertId: string): Promise<void> {
    await this.makeAuthenticatedRequest('put', `/api/2/alerts/${alertId}`, {
      status: 'acknowledged'
    });
  }

  async resolveAlert(alertId: string): Promise<void> {
    await this.makeAuthenticatedRequest('put', `/api/2/alerts/${alertId}`, {
      status: 'resolved'
    });
  }

  async testConnection(): Promise<{ success: boolean; message: string }> {
    try {
      await this.ensureAuthentication();
      await this.makeAuthenticatedRequest('get', `/api/2/tenants/${this.tenantId}`);
      return { success: true, message: 'Connection successful' };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  generateDeepLink(alertId: string): string {
    return `${this.baseUrl}/#/incidents/${alertId}`;
  }

  generateEndpointDeepLink(endpointId: string): string {
    return `${this.baseUrl}/#/devices/${endpointId}`;
  }

  // User Management API Implementation (REQ-18)
  async getUsers(limit: number = 100): Promise<{ users: AcronisUser[]; total: number }> {
    await this.ensureAuthentication();
    
    const response = await this.makeAuthenticatedRequest('get', `/api/2/users?limit=${limit}`);
    
    return {
      users: response.items.map(this.transformAcronisUser),
      total: response.paging?.total || response.items.length,
    };
  }

  async getUser(userId: string): Promise<AcronisUser> {
    await this.ensureAuthentication();
    
    const response = await this.makeAuthenticatedRequest('get', `/api/2/users/${userId}`);
    return this.transformAcronisUser(response);
  }

  async createUser(userData: Partial<AcronisUser>): Promise<AcronisUser> {
    await this.ensureAuthentication();
    
    const requestData = {
      email: userData.email,
      name: userData.name,
      enabled: userData.enabled !== false,
      tenant_id: this.tenantId,
      roles: userData.roles || [],
      language: userData.language || 'en',
      timezone: userData.timezone || 'UTC',
    };

    const response = await this.makeAuthenticatedRequest('post', '/api/2/users', requestData);
    return this.transformAcronisUser(response);
  }

  async updateUser(userId: string, updates: Partial<AcronisUser>): Promise<AcronisUser> {
    await this.ensureAuthentication();
    
    const requestData: any = {};
    if (updates.name) requestData.name = updates.name;
    if (updates.email) requestData.email = updates.email;
    if (updates.enabled !== undefined) requestData.enabled = updates.enabled;
    if (updates.roles) requestData.roles = updates.roles;
    if (updates.language) requestData.language = updates.language;
    if (updates.timezone) requestData.timezone = updates.timezone;

    const response = await this.makeAuthenticatedRequest('put', `/api/2/users/${userId}`, requestData);
    return this.transformAcronisUser(response);
  }

  async deleteUser(userId: string): Promise<void> {
    await this.ensureAuthentication();
    await this.makeAuthenticatedRequest('delete', `/api/2/users/${userId}`);
  }

  async getUserRoles(): Promise<Array<{ id: string; name: string; permissions: string[] }>> {
    await this.ensureAuthentication();
    
    const response = await this.makeAuthenticatedRequest('get', '/api/2/roles');
    return response.items.map((role: any) => ({
      id: role.id,
      name: role.name,
      permissions: role.permissions || [],
    }));
  }

  async assignUserToRole(userId: string, roleId: string): Promise<void> {
    await this.ensureAuthentication();
    
    const requestData = {
      user_id: userId,
      role_id: roleId,
    };

    await this.makeAuthenticatedRequest('post', '/api/2/user-roles', requestData);
  }

  async removeUserFromRole(userId: string, roleId: string): Promise<void> {
    await this.ensureAuthentication();
    await this.makeAuthenticatedRequest('delete', `/api/2/user-roles?user_id=${userId}&role_id=${roleId}`);
  }

  private transformAcronisUser(apiUser: any): AcronisUser {
    return {
      id: apiUser.id,
      email: apiUser.email,
      name: apiUser.name,
      enabled: apiUser.enabled,
      tenantId: apiUser.tenant_id || this.tenantId,
      roles: apiUser.roles || [],
      language: apiUser.language,
      timezone: apiUser.timezone,
      created_at: apiUser.created_at,
      updated_at: apiUser.updated_at,
    };
  }

  // Product Catalog Management Implementation (REQ-1 to REQ-6)
  async getProducts(tenantId?: string, limit: number = 100, offset: number = 0): Promise<{ products: AcronisProduct[]; totalCount: number }> {
    await this.ensureAuthentication();
    
    let endpoint = `/api/2/tenants/${tenantId || this.tenantId}/offerings?limit=${limit}&offset=${offset}`;
    
    const response = await this.makeAuthenticatedRequest('get', endpoint);
    
    return {
      products: response.data.items?.map(this.transformAcronisProduct) || [],
      totalCount: response.data.paging?.total_items || 0,
    };
  }

  async getProduct(productId: string, tenantId?: string): Promise<AcronisProduct> {
    await this.ensureAuthentication();
    
    const response = await this.makeAuthenticatedRequest('get', `/api/2/tenants/${tenantId || this.tenantId}/offerings/${productId}`);
    return this.transformAcronisProduct(response.data);
  }

  async getProductPricingPlans(productId: string, tenantId?: string): Promise<AcronisPricingPlan[]> {
    await this.ensureAuthentication();
    
    const response = await this.makeAuthenticatedRequest('get', 
      `/api/2/tenants/${tenantId || this.tenantId}/offerings/${productId}/pricing-plans`);
    
    return response.data.items?.map(this.transformPricingPlan) || [];
  }

  async getEnabledProducts(tenantId: string): Promise<AcronisProduct[]> {
    await this.ensureAuthentication();
    
    const response = await this.makeAuthenticatedRequest('get', 
      `/api/2/tenants/${tenantId}/applications?enabled=true`);
    
    return response.data.items?.map(this.transformAcronisProduct) || [];
  }

  async enableProductForTenant(tenantId: string, productId: string): Promise<void> {
    await this.ensureAuthentication();
    
    const requestData = {
      application_id: productId,
      enabled: true,
    };

    await this.makeAuthenticatedRequest('put', `/api/2/tenants/${tenantId}/applications/${productId}`, requestData);
  }

  async disableProductForTenant(tenantId: string, productId: string): Promise<void> {
    await this.ensureAuthentication();
    
    const requestData = {
      application_id: productId,
      enabled: false,
    };

    await this.makeAuthenticatedRequest('put', `/api/2/tenants/${tenantId}/applications/${productId}`, requestData);
  }

  async getProductUsage(tenantId: string, productId: string, startDate: Date, endDate: Date): Promise<any> {
    await this.ensureAuthentication();
    
    const params = new URLSearchParams({
      tenant_id: tenantId,
      application_id: productId,
      start_date: startDate.toISOString(),
      end_date: endDate.toISOString(),
    });

    const response = await this.makeAuthenticatedRequest('get', `/api/2/reports/usage?${params.toString()}`);
    return response.data;
  }

  async getServicePlans(tenantId?: string): Promise<any[]> {
    await this.ensureAuthentication();
    
    const response = await this.makeAuthenticatedRequest('get', 
      `/api/2/tenants/${tenantId || this.tenantId}/service-plans`);
    
    return response.data.items || [];
  }

  private transformAcronisProduct(apiProduct: any): AcronisProduct {
    return {
      id: apiProduct.id,
      name: apiProduct.name,
      displayName: apiProduct.display_name || apiProduct.name,
      category: this.mapProductCategory(apiProduct.category || apiProduct.type),
      description: apiProduct.description,
      billingUnit: this.mapBillingUnit(apiProduct.billing_model?.unit),
      enabled: apiProduct.enabled,
      version: apiProduct.version,
      capabilities: apiProduct.capabilities || [],
      pricing: {
        model: apiProduct.billing_model?.type || 'usage',
        currency: apiProduct.billing_model?.currency || 'USD',
        unit: this.mapBillingUnit(apiProduct.billing_model?.unit),
        unitPrice: apiProduct.billing_model?.unit_price || 0,
      },
      tenantPermissions: apiProduct.tenant_permissions || [],
      metadata: {
        vendor: 'Acronis',
        productType: apiProduct.type,
        category: apiProduct.category,
        tags: apiProduct.tags || [],
      },
    };
  }

  private transformPricingPlan(apiPlan: any): AcronisPricingPlan {
    return {
      id: apiPlan.id,
      name: apiPlan.name,
      productId: apiPlan.application_id,
      billingType: apiPlan.billing_type,
      currency: apiPlan.currency,
      pricing: {
        setup: apiPlan.setup_fee || 0,
        monthly: apiPlan.monthly_fee || 0,
        unitPrice: apiPlan.unit_price || 0,
        minimumUnits: apiPlan.minimum_units || 0,
        includedUnits: apiPlan.included_units || 0,
      },
      billingCycle: apiPlan.billing_cycle,
      enabled: apiPlan.enabled,
    };
  }

  private mapProductCategory(category: string): 'cyber_protection' | 'file_sync_share' | 'backup' | 'other' {
    switch (category?.toLowerCase()) {
      case 'cyber_protection':
      case 'security':
      case 'endpoint_protection':
        return 'cyber_protection';
      case 'file_sync':
      case 'file_share':
      case 'sync_and_share':
        return 'file_sync_share';
      case 'backup':
      case 'disaster_recovery':
        return 'backup';
      default:
        return 'other';
    }
  }

  private mapBillingUnit(unit: string): 'endpoints' | 'gigabytes' | 'users' | 'usage' {
    switch (unit?.toLowerCase()) {
      case 'endpoints':
      case 'devices':
      case 'workstations':
        return 'endpoints';
      case 'gb':
      case 'gigabytes':
      case 'storage':
        return 'gigabytes';
      case 'users':
      case 'seats':
      case 'licenses':
        return 'users';
      default:
        return 'usage';
    }
  }
}