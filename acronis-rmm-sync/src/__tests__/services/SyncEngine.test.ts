import { SyncEngine } from '../../services/SyncEngine';
import { AcronisService } from '../../services/AcronisService';
import { RevioService } from '../../services/RevioService';
import { AcronisCustomer, RevioCustomer } from '../../types';

// Mock the services
jest.mock('../../services/AcronisService');
jest.mock('../../services/RevioService');

const mockLogger = {
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

describe('SyncEngine', () => {
  let syncEngine: SyncEngine;
  let mockAcronisService: jest.Mocked<AcronisService>;
  let mockRevioService: jest.Mocked<RevioService>;

  beforeEach(() => {
    jest.clearAllMocks();

    mockAcronisService = {
      getCustomers: jest.fn(),
      getCustomer: jest.fn(),
      createCustomer: jest.fn(),
      updateCustomer: jest.fn(),
      getEndpoints: jest.fn(),
      testConnection: jest.fn(),
    } as any;

    mockRevioService = {
      getCustomers: jest.fn(),
      findCustomerByName: jest.fn(),
      createCustomer: jest.fn(),
      updateCustomer: jest.fn(),
      getAssets: jest.fn(),
      findAssetByHostname: jest.fn(),
      createAsset: jest.fn(),
      updateAsset: jest.fn(),
      testConnection: jest.fn(),
    } as any;

    syncEngine = new SyncEngine(mockAcronisService, mockRevioService, mockLogger);
  });

  describe('Customer Synchronization', () => {
    it('should sync customers bidirectionally successfully', async () => {
      const acronisCustomers: AcronisCustomer[] = [
        {
          id: 'acr-1',
          name: 'Test Customer 1',
          email: 'test1@example.com',
          tenantId: 'tenant-1',
          kind: 'customer',
          version: 1,
          enabled: true,
          created_at: '2023-01-01',
          updated_at: '2023-01-01',
        },
      ];

      const revioCustomers: RevioCustomer[] = [
        {
          id: 'rev-2',
          name: 'Test Customer 2',
          email: 'test2@example.com',
          status: 'active',
          created_at: '2023-01-01',
          updated_at: '2023-01-01',
        },
      ];

      mockAcronisService.getCustomers.mockResolvedValue({
        customers: acronisCustomers,
        totalCount: 1,
      });

      mockRevioService.getCustomers.mockResolvedValue({
        customers: revioCustomers,
        totalCount: 1,
      });

      mockRevioService.findCustomerByName.mockResolvedValue(null);
      mockRevioService.createCustomer.mockResolvedValue({
        id: 'new-rev-1',
        name: 'Test Customer 1',
        email: 'test1@example.com',
        status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      mockAcronisService.createCustomer.mockResolvedValue({
        id: 'new-acr-2',
        name: 'Test Customer 2',
        email: 'test2@example.com',
        tenantId: 'tenant-1',
        kind: 'customer',
        version: 1,
        enabled: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      const result = await syncEngine.syncCustomersBidirectional();

      expect(result.success).toBe(true);
      expect(result.recordsProcessed).toBe(2);
      expect(result.recordsCreated).toBe(2);
      expect(result.recordsUpdated).toBe(0);
      expect(result.recordsFailed).toBe(0);
      expect(result.slaCompliant).toBe(true);

      expect(mockRevioService.createCustomer).toHaveBeenCalledWith({
        name: 'Test Customer 1',
        email: 'test1@example.com',
        phone: undefined,
        address: undefined,
        status: 'active',
      });

      expect(mockAcronisService.createCustomer).toHaveBeenCalledWith({
        name: 'Test Customer 2',
        email: 'test2@example.com',
        phone: undefined,
        enabled: true,
      });
    });

    it('should update existing customers when needed', async () => {
      const acronisCustomer: AcronisCustomer = {
        id: 'acr-1',
        name: 'Updated Customer',
        email: 'updated@example.com',
        tenantId: 'tenant-1',
        kind: 'customer',
        version: 1,
        enabled: true,
        created_at: '2023-01-01',
        updated_at: '2023-01-02',
      };

      const existingRevioCustomer: RevioCustomer = {
        id: 'rev-1',
        name: 'Updated Customer',
        email: 'old@example.com', // Different email
        status: 'active',
        created_at: '2023-01-01',
        updated_at: '2023-01-01',
      };

      mockAcronisService.getCustomers.mockResolvedValue({
        customers: [acronisCustomer],
        totalCount: 1,
      });

      mockRevioService.getCustomers.mockResolvedValue({
        customers: [],
        totalCount: 0,
      });

      mockRevioService.findCustomerByName.mockResolvedValue(existingRevioCustomer);
      mockRevioService.updateCustomer.mockResolvedValue({
        ...existingRevioCustomer,
        email: 'updated@example.com',
        updated_at: new Date().toISOString(),
      });

      const result = await syncEngine.syncCustomersBidirectional();

      expect(result.success).toBe(true);
      expect(result.recordsUpdated).toBe(1);
      expect(mockRevioService.updateCustomer).toHaveBeenCalledWith(
        'rev-1',
        expect.objectContaining({ email: 'updated@example.com' })
      );
    });

    it('should handle sync failures gracefully', async () => {
      mockAcronisService.getCustomers.mockResolvedValue({
        customers: [
          {
            id: 'acr-1',
            name: 'Failing Customer',
            tenantId: 'tenant-1',
            kind: 'customer',
            version: 1,
            enabled: true,
            created_at: '2023-01-01',
            updated_at: '2023-01-01',
          },
        ],
        totalCount: 1,
      });

      mockRevioService.getCustomers.mockResolvedValue({
        customers: [],
        totalCount: 0,
      });

      mockRevioService.findCustomerByName.mockResolvedValue(null);
      mockRevioService.createCustomer.mockRejectedValue(new Error('Creation failed'));

      const result = await syncEngine.syncCustomersBidirectional();

      expect(result.success).toBe(false);
      expect(result.recordsFailed).toBe(1);
      expect(result.errors).toContain('Failed to sync Acronis customer Failing Customer: Creation failed');
    });

    it('should detect SLA violations', async () => {
      mockAcronisService.getCustomers.mockResolvedValue({
        customers: [],
        totalCount: 0,
      });

      mockRevioService.getCustomers.mockResolvedValue({
        customers: [],
        totalCount: 0,
      });

      // Mock a slow operation by adding delay
      mockAcronisService.getCustomers.mockImplementation(() => {
        return new Promise((resolve) => {
          setTimeout(() => {
            resolve({ customers: [], totalCount: 0 });
          }, 6 * 60 * 1000); // 6 minutes delay
        });
      });

      const result = await syncEngine.syncCustomersBidirectional();

      expect(result.slaCompliant).toBe(false);
      expect(result.errors).toContainEqual(expect.stringContaining('SLA violation'));
    });
  });

  describe('Endpoint Synchronization', () => {
    it('should sync endpoints from Acronis to Rev.io', async () => {
      const mockEndpoint = {
        id: 'endpoint-1',
        name: 'Test Endpoint',
        customerId: 'customer-1',
        hostname: 'test-host',
        ipAddress: '192.168.1.100',
        osType: 'windows' as const,
        status: 'online' as const,
        lastSeen: '2023-01-01T12:00:00Z',
        agentVersion: '1.0.0',
        created_at: '2023-01-01',
        updated_at: '2023-01-01',
      };

      const mockCustomer: AcronisCustomer = {
        id: 'customer-1',
        name: 'Test Customer',
        tenantId: 'tenant-1',
        kind: 'customer',
        version: 1,
        enabled: true,
        created_at: '2023-01-01',
        updated_at: '2023-01-01',
      };

      const mockRevioCustomer: RevioCustomer = {
        id: 'rev-customer-1',
        name: 'Test Customer',
        status: 'active',
        created_at: '2023-01-01',
        updated_at: '2023-01-01',
      };

      mockAcronisService.getEndpoints.mockResolvedValue({
        endpoints: [mockEndpoint],
        totalCount: 1,
      });

      mockAcronisService.getCustomer.mockResolvedValue(mockCustomer);
      mockRevioService.findCustomerByName.mockResolvedValue(mockRevioCustomer);
      mockRevioService.findAssetByHostname.mockResolvedValue(null);
      mockRevioService.createAsset.mockResolvedValue({
        id: 'asset-1',
        customerId: 'rev-customer-1',
        name: 'Test Endpoint',
        type: 'endpoint',
        hostname: 'test-host',
        status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      const result = await syncEngine.syncEndpointsToRevio();

      expect(result.success).toBe(true);
      expect(result.recordsCreated).toBe(1);
      expect(mockRevioService.createAsset).toHaveBeenCalledWith({
        customerId: 'rev-customer-1',
        name: 'Test Endpoint',
        type: 'endpoint',
        hostname: 'test-host',
        ipAddress: '192.168.1.100',
        operatingSystem: 'windows',
        status: 'active',
        lastSeen: '2023-01-01T12:00:00Z',
        notes: 'Acronis RMM Endpoint - Agent Version: 1.0.0',
      });
    });

    it('should enforce endpoint count SLA limits', async () => {
      const endpoints = Array.from({ length: 15000 }, (_, i) => ({
        id: `endpoint-${i}`,
        name: `Endpoint ${i}`,
        customerId: 'customer-1',
        hostname: `host-${i}`,
        osType: 'windows' as const,
        status: 'online' as const,
        lastSeen: '2023-01-01T12:00:00Z',
        created_at: '2023-01-01',
        updated_at: '2023-01-01',
      }));

      mockAcronisService.getEndpoints.mockResolvedValue({
        endpoints,
        totalCount: 15000,
      });

      const result = await syncEngine.syncEndpointsToRevio();

      expect(result.errors).toContainEqual(expect.stringContaining('SLA violation: 15000 endpoints exceed maximum 10000 per customer'));
    });
  });
});