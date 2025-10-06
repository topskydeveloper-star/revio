import { AcronisService } from '../../services/AcronisService';
import { SyncConfiguration } from '../../types';

// Mock HttpClient
const mockHttpClient = {
  get: jest.fn(),
  post: jest.fn(),
  put: jest.fn(),
  delete: jest.fn(),
};

const mockConfig: SyncConfiguration = {
  customerId: 'test-customer',
  acronisInstanceUrl: 'https://test.acronis.com',
  credentials: {
    clientId: 'test-client-id',
    clientSecret: 'test-client-secret',
    tenantId: 'test-tenant-id',
  },
  syncSettings: {
    customerSync: { enabled: true, direction: 'bidirectional', scheduleMinutes: 15 },
    endpointSync: { enabled: true, direction: 'unidirectional', scheduleMinutes: 15 },
  },
  alertRules: [],
};

describe('AcronisService', () => {
  let acronisService: AcronisService;

  beforeEach(() => {
    jest.clearAllMocks();
    acronisService = new AcronisService(mockHttpClient as any, mockConfig);
  });

  describe('Authentication', () => {
    it('should authenticate successfully', async () => {
      mockHttpClient.post.mockResolvedValueOnce({
        data: {
          access_token: 'test-token',
          expires_in: 3600,
        },
      });

      mockHttpClient.get.mockResolvedValueOnce({
        data: { id: 'test-tenant-id', name: 'Test Tenant' },
      });

      const result = await acronisService.testConnection();

      expect(result.success).toBe(true);
      expect(mockHttpClient.post).toHaveBeenCalledWith({
        url: 'https://test.acronis.com/api/2/idp/token',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        data: expect.any(String),
      });
    });

    it('should handle authentication failure', async () => {
      mockHttpClient.post.mockRejectedValueOnce(new Error('Invalid credentials'));

      const result = await acronisService.testConnection();

      expect(result.success).toBe(false);
      expect(result.message).toContain('Invalid credentials');
    });
  });

  describe('Customer Operations', () => {
    beforeEach(() => {
      // Mock successful authentication
      mockHttpClient.post.mockResolvedValueOnce({
        data: {
          access_token: 'test-token',
          expires_in: 3600,
        },
      });
    });

    it('should get customers successfully', async () => {
      const mockCustomers = [
        { id: '1', name: 'Customer 1', enabled: true },
        { id: '2', name: 'Customer 2', enabled: true },
      ];

      mockHttpClient.get.mockResolvedValueOnce({
        data: {
          items: mockCustomers,
          paging: { total_items: 2 },
        },
      });

      const result = await acronisService.getCustomers();

      expect(result.customers).toEqual(mockCustomers);
      expect(result.totalCount).toBe(2);
      expect(mockHttpClient.get).toHaveBeenCalledWith({
        url: 'https://test.acronis.com/api/2/tenants?parent_id=test-tenant-id&limit=100&offset=0',
        headers: expect.objectContaining({
          'Authorization': 'Bearer test-token',
        }),
      });
    });

    it('should create customer successfully', async () => {
      const newCustomer = { name: 'New Customer' };
      const createdCustomer = { id: '3', name: 'New Customer', enabled: true };

      mockHttpClient.post.mockResolvedValueOnce({
        data: createdCustomer,
      });

      const result = await acronisService.createCustomer(newCustomer);

      expect(result).toEqual(createdCustomer);
      expect(mockHttpClient.post).toHaveBeenCalledWith({
        url: 'https://test.acronis.com/api/2/tenants',
        headers: expect.objectContaining({
          'Authorization': 'Bearer test-token',
        }),
        data: expect.objectContaining({
          name: 'New Customer',
          parent_id: 'test-tenant-id',
          kind: 'customer',
          enabled: true,
        }),
      });
    });
  });

  describe('Error Handling and Retries', () => {
    beforeEach(() => {
      // Mock successful authentication
      mockHttpClient.post.mockResolvedValueOnce({
        data: {
          access_token: 'test-token',
          expires_in: 3600,
        },
      });
    });

    it('should retry on temporary failures', async () => {
      // First two calls fail, third succeeds
      mockHttpClient.get
        .mockRejectedValueOnce(new Error('Network error'))
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({
          data: {
            items: [],
            paging: { total_items: 0 },
          },
        });

      const result = await acronisService.getCustomers();

      expect(result.customers).toEqual([]);
      expect(mockHttpClient.get).toHaveBeenCalledTimes(3);
    });

    it('should not retry on authentication errors', async () => {
      mockHttpClient.get.mockRejectedValueOnce({
        response: { status: 401, data: { message: 'Unauthorized' } },
      });

      await expect(acronisService.getCustomers()).rejects.toThrow();

      expect(mockHttpClient.get).toHaveBeenCalledTimes(1);
    });

    it('should handle rate limiting', async () => {
      mockHttpClient.get.mockRejectedValueOnce({
        response: { status: 429, data: { message: 'Rate limit exceeded' } },
      });

      await expect(acronisService.getCustomers()).rejects.toThrow('Rate limit exceeded');
    });
  });

  describe('Circuit Breaker', () => {
    beforeEach(() => {
      // Mock successful authentication
      mockHttpClient.post.mockResolvedValueOnce({
        data: {
          access_token: 'test-token',
          expires_in: 3600,
        },
      });
    });

    it('should open circuit breaker after multiple failures', async () => {
      // Mock multiple failures
      for (let i = 0; i < 6; i++) {
        mockHttpClient.get.mockRejectedValueOnce(new Error('Server error'));
      }

      // First 5 failures should go through
      for (let i = 0; i < 5; i++) {
        try {
          await acronisService.getCustomers();
        } catch (error) {
          // Expected to fail
        }
      }

      // 6th call should be blocked by circuit breaker
      await expect(acronisService.getCustomers()).rejects.toThrow('Circuit breaker is OPEN');
    });
  });

  describe('Deep Link Generation', () => {
    it('should generate correct alert deep link', () => {
      const alertId = 'test-alert-123';
      const deepLink = acronisService.generateDeepLink(alertId);

      expect(deepLink).toBe('https://test.acronis.com/#/incidents/test-alert-123');
    });

    it('should generate correct endpoint deep link', () => {
      const endpointId = 'test-endpoint-456';
      const deepLink = acronisService.generateEndpointDeepLink(endpointId);

      expect(deepLink).toBe('https://test.acronis.com/#/devices/test-endpoint-456');
    });
  });
});