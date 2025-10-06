import { HttpClient } from '@prismatic-io/spectral';
import { RevioCustomer, RevioAsset, RevioTicket, RevioProduct } from '../types';

interface RetryConfig {
  maxRetries: number;
  backoffMs: number;
  backoffMultiplier: number;
}

export class RevioService {
  private baseUrl: string;
  private credentials: {
    username: string;
    password: string;
    clientCode: string;
    apimKey?: string;
  };
  private readonly retryConfig: RetryConfig = {
    maxRetries: 3,
    backoffMs: 1000,
    backoffMultiplier: 2,
  };

  constructor(
    private httpClient: HttpClient,
    baseUrl: string,
    credentials: any
  ) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.credentials = credentials;
  }

  private getAuthHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Authorization': `Basic ${Buffer.from(`${this.credentials.username}@${this.credentials.clientCode}:${this.credentials.password}`).toString('base64')}`,
    };

    if (this.credentials.apimKey) {
      headers['Ocp-Apim-Subscription-Key'] = this.credentials.apimKey;
    }

    return headers;
  }

  private async makeRequest(
    method: 'get' | 'post' | 'put' | 'delete',
    endpoint: string,
    data?: any
  ): Promise<any> {
    return this.withRetry(async () => {
      const config = {
        url: `${this.baseUrl}${endpoint}`,
        headers: this.getAuthHeaders(),
        ...(data && { data }),
      };

      try {
        return await this.httpClient[method](config);
      } catch (error) {
        this.handleRequestError(error as any);
        throw error;
      }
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
    
    throw new Error(`Rev.io request failed after ${this.retryConfig.maxRetries + 1} attempts: ${lastError.message}`);
  }

  private isNonRetryableError(error: any): boolean {
    const status = error?.response?.status;
    return status && (status === 401 || status === 403 || status === 404 || (status >= 400 && status < 500));
  }

  private handleRequestError(error: any): void {
    const status = error.response?.status;
    const message = error.response?.data?.message || error.message;
    
    if (status === 429) {
      throw new Error(`Rev.io rate limit exceeded: ${message}`);
    }
    
    if (status >= 500) {
      throw new Error(`Rev.io server error (${status}): ${message}`);
    }

    if (status === 401) {
      throw new Error(`Rev.io authentication failed - check credentials: ${message}`);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async getCustomers(limit = 100, offset = 0): Promise<{ customers: RevioCustomer[]; totalCount: number }> {
    const response = await this.makeRequest('get', `/customers?limit=${limit}&offset=${offset}`);
    
    return {
      customers: response.data.data || response.data,
      totalCount: response.data.totalCount || response.data.length,
    };
  }

  async getCustomer(customerId: string): Promise<RevioCustomer> {
    const response = await this.makeRequest('get', `/customers/${customerId}`);
    return response.data;
  }

  async createCustomer(customer: Partial<RevioCustomer>): Promise<RevioCustomer> {
    const response = await this.makeRequest('post', '/customers', customer);
    return response.data;
  }

  async updateCustomer(customerId: string, updates: Partial<RevioCustomer>): Promise<RevioCustomer> {
    const response = await this.makeRequest('put', `/customers/${customerId}`, updates);
    return response.data;
  }

  async getAssets(customerId?: string, limit = 100, offset = 0): Promise<{ assets: RevioAsset[]; totalCount: number }> {
    let endpoint = `/assets?limit=${limit}&offset=${offset}`;
    if (customerId) {
      endpoint += `&customerId=${customerId}`;
    }

    const response = await this.makeRequest('get', endpoint);
    
    return {
      assets: response.data.data || response.data,
      totalCount: response.data.totalCount || response.data.length,
    };
  }

  async getAsset(assetId: string): Promise<RevioAsset> {
    const response = await this.makeRequest('get', `/assets/${assetId}`);
    return response.data;
  }

  async createAsset(asset: Partial<RevioAsset>): Promise<RevioAsset> {
    const response = await this.makeRequest('post', '/assets', asset);
    return response.data;
  }

  async updateAsset(assetId: string, updates: Partial<RevioAsset>): Promise<RevioAsset> {
    const response = await this.makeRequest('put', `/assets/${assetId}`, updates);
    return response.data;
  }

  async getTickets(customerId?: string, status?: string, limit = 100, offset = 0): Promise<{ tickets: RevioTicket[]; totalCount: number }> {
    let endpoint = `/tickets?limit=${limit}&offset=${offset}`;
    if (customerId) endpoint += `&customerId=${customerId}`;
    if (status) endpoint += `&status=${status}`;

    const response = await this.makeRequest('get', endpoint);
    
    return {
      tickets: response.data.data || response.data,
      totalCount: response.data.totalCount || response.data.length,
    };
  }

  async createTicket(ticket: Partial<RevioTicket>): Promise<RevioTicket> {
    const ticketData = {
      sourceSystem: 'Acronis RMM',
      ...ticket,
    };

    const response = await this.makeRequest('post', '/tickets', ticketData);
    return response.data;
  }

  async updateTicket(ticketId: string, updates: Partial<RevioTicket>): Promise<RevioTicket> {
    const response = await this.makeRequest('put', `/tickets/${ticketId}`, updates);
    return response.data;
  }

  async findTicketBySourceId(sourceId: string): Promise<RevioTicket | null> {
    try {
      const response = await this.makeRequest('get', `/tickets?sourceId=${sourceId}&sourceSystem=Acronis%20RMM`);
      const tickets = response.data.data || response.data;
      return tickets.length > 0 ? tickets[0] : null;
    } catch (error) {
      if (error.response?.status === 404) {
        return null;
      }
      throw error;
    }
  }

  async findCustomerByName(name: string): Promise<RevioCustomer | null> {
    try {
      const response = await this.makeRequest('get', `/customers?name=${encodeURIComponent(name)}`);
      const customers = response.data.data || response.data;
      return customers.find((c: RevioCustomer) => c.name.toLowerCase() === name.toLowerCase()) || null;
    } catch (error) {
      return null;
    }
  }

  async findAssetByHostname(hostname: string, customerId?: string): Promise<RevioAsset | null> {
    try {
      let endpoint = `/assets?hostname=${encodeURIComponent(hostname)}`;
      if (customerId) endpoint += `&customerId=${customerId}`;
      
      const response = await this.makeRequest('get', endpoint);
      const assets = response.data.data || response.data;
      return assets.find((a: RevioAsset) => a.hostname?.toLowerCase() === hostname.toLowerCase()) || null;
    } catch (error) {
      return null;
    }
  }

  async testConnection(): Promise<{ success: boolean; message: string }> {
    try {
      await this.makeRequest('get', '/customers?limit=1');
      return { success: true, message: 'Connection successful' };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  // User Management API Implementation (REQ-18)
  async getUsers(limit: number = 100): Promise<{ users: any[]; total: number }> {
    const response = await this.makeRequest('get', `/users?limit=${limit}`);
    
    return {
      users: response.users || response.data || [],
      total: response.total || response.count || (response.users || response.data || []).length,
    };
  }

  async findUserByEmail(email: string): Promise<any | null> {
    try {
      const response = await this.makeRequest('get', `/users?email=${encodeURIComponent(email)}`);
      const users = response.users || response.data || [];
      return users.find((u: any) => u.email.toLowerCase() === email.toLowerCase()) || null;
    } catch (error) {
      return null;
    }
  }

  async getUser(userId: string): Promise<any> {
    return await this.makeRequest('get', `/users/${userId}`);
  }

  async createUser(userData: any): Promise<any> {
    const requestData = {
      name: userData.name,
      email: userData.email,
      enabled: userData.enabled !== false,
      roles: userData.roles || [],
      language: userData.language || 'en',
      timezone: userData.timezone || 'UTC',
      password: userData.password || this.generateTemporaryPassword(),
    };

    return await this.makeRequest('post', '/users', requestData);
  }

  async updateUser(userId: string, updates: any): Promise<any> {
    const requestData: any = {};
    if (updates.name) requestData.name = updates.name;
    if (updates.email) requestData.email = updates.email;
    if (updates.enabled !== undefined) requestData.enabled = updates.enabled;
    if (updates.roles) requestData.roles = updates.roles;
    if (updates.language) requestData.language = updates.language;
    if (updates.timezone) requestData.timezone = updates.timezone;
    if (updates.password) requestData.password = updates.password;

    return await this.makeRequest('put', `/users/${userId}`, requestData);
  }

  async deleteUser(userId: string): Promise<void> {
    await this.makeRequest('delete', `/users/${userId}`);
  }

  async getUserRoles(): Promise<Array<{ id: string; name: string; permissions: string[] }>> {
    const response = await this.makeRequest('get', '/roles');
    const roles = response.roles || response.data || [];
    
    return roles.map((role: any) => ({
      id: role.id,
      name: role.name,
      permissions: role.permissions || [],
    }));
  }

  async assignUserToRole(userId: string, roleId: string): Promise<void> {
    const requestData = {
      user_id: userId,
      role_id: roleId,
    };

    await this.makeRequest('post', '/user-roles', requestData);
  }

  async removeUserFromRole(userId: string, roleId: string): Promise<void> {
    await this.makeRequest('delete', `/user-roles/${userId}/${roleId}`);
  }

  private generateTemporaryPassword(): string {
    // Generate a temporary password for new users
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*';
    let password = '';
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return password;
  }

  // Product Catalog Management Implementation (REQ-1 to REQ-6)
  async getProducts(limit = 100, offset = 0): Promise<{ products: RevioProduct[]; totalCount: number }> {
    const response = await this.makeRequest('get', `/products?limit=${limit}&offset=${offset}`);
    
    return {
      products: response.data.data || response.data,
      totalCount: response.data.totalCount || response.data.length,
    };
  }

  async getProduct(productId: string): Promise<RevioProduct> {
    const response = await this.makeRequest('get', `/products/${productId}`);
    return response.data;
  }

  async getProductByExternalId(externalId: string): Promise<RevioProduct | null> {
    try {
      const response = await this.makeRequest('get', `/products?externalId=${encodeURIComponent(externalId)}`);
      const products = response.data.data || response.data;
      return products.find((p: RevioProduct) => p.externalId === externalId) || null;
    } catch (error) {
      if (error.response?.status === 404) {
        return null;
      }
      throw error;
    }
  }

  async createProduct(product: Omit<RevioProduct, 'id'>): Promise<RevioProduct> {
    const productData = {
      ...product,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const response = await this.makeRequest('post', '/products', productData);
    return response.data;
  }

  async updateProduct(productId: string, updates: Partial<RevioProduct>): Promise<RevioProduct> {
    const updateData = {
      ...updates,
      updated_at: new Date().toISOString(),
    };

    const response = await this.makeRequest('put', `/products/${productId}`, updateData);
    return response.data;
  }

  async deleteProduct(productId: string): Promise<void> {
    await this.makeRequest('delete', `/products/${productId}`);
  }

  async getProductsByCategory(category: string, limit = 100): Promise<RevioProduct[]> {
    const response = await this.makeRequest('get', 
      `/products?category=${encodeURIComponent(category)}&limit=${limit}`);
    
    return response.data.data || response.data;
  }

  async getProductsByVendor(vendor: string, limit = 100): Promise<RevioProduct[]> {
    const response = await this.makeRequest('get', 
      `/products?vendor=${encodeURIComponent(vendor)}&limit=${limit}`);
    
    return response.data.data || response.data;
  }
}