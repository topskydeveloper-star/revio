import { IntegrationUtils } from '../../utils';

describe('IntegrationUtils', () => {
  describe('validateWebhookSignature', () => {
    it('should validate correct webhook signature', () => {
      const payload = '{"test": "data"}';
      const secret = 'webhook-secret';
      const signature = 'sha256=d4f8d4c3c2e2b3f7a9b8c1e4a5d6c7f8e9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7';

      // Create actual HMAC signature
      const crypto = require('crypto');
      const actualSignature = crypto.createHmac('sha256', secret).update(payload).digest('hex');
      const fullSignature = `sha256=${actualSignature}`;

      const isValid = IntegrationUtils.validateWebhookSignature(payload, fullSignature, secret);
      expect(isValid).toBe(true);
    });

    it('should reject invalid webhook signature', () => {
      const payload = '{"test": "data"}';
      const secret = 'webhook-secret';
      const invalidSignature = 'sha256=invalid-signature';

      const isValid = IntegrationUtils.validateWebhookSignature(payload, invalidSignature, secret);
      expect(isValid).toBe(false);
    });

    it('should handle malformed signatures gracefully', () => {
      const payload = '{"test": "data"}';
      const secret = 'webhook-secret';
      const malformedSignature = 'not-a-valid-signature';

      const isValid = IntegrationUtils.validateWebhookSignature(payload, malformedSignature, secret);
      expect(isValid).toBe(false);
    });
  });

  describe('validateSyncConfiguration', () => {
    it('should validate complete configuration', () => {
      const config = {
        acronisConnection: {
          fields: {
            baseUrl: 'https://test.acronis.com',
            clientId: 'test-client-id',
            clientSecret: 'test-secret',
            tenantId: 'test-tenant',
          },
        },
        revioConnection: {
          fields: {
            baseUrl: 'https://test.revio.com',
            username: 'testuser',
            password: 'testpass',
            clientCode: 'testclient',
          },
        },
        customerSyncInterval: '15',
        alertProcessingRules: JSON.stringify([
          {
            id: '1',
            eventType: 'security_threat',
            enabled: true,
          },
        ]),
      };

      const result = IntegrationUtils.validateSyncConfiguration(config);
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should detect missing required fields', () => {
      const config = {
        acronisConnection: {
          fields: {
            baseUrl: 'https://test.acronis.com',
            // Missing clientId, clientSecret, tenantId
          },
        },
        revioConnection: {
          fields: {
            baseUrl: 'https://test.revio.com',
            // Missing username, password, clientCode
          },
        },
        customerSyncInterval: '15',
      };

      const result = IntegrationUtils.validateSyncConfiguration(config);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Acronis client ID is required');
      expect(result.errors).toContain('Acronis client secret is required');
      expect(result.errors).toContain('Acronis tenant ID is required');
      expect(result.errors).toContain('Rev.io username is required');
      expect(result.errors).toContain('Rev.io password is required');
      expect(result.errors).toContain('Rev.io client code is required');
    });

    it('should validate sync interval bounds', () => {
      const invalidConfig = {
        acronisConnection: { fields: { baseUrl: 'test', clientId: 'test', clientSecret: 'test', tenantId: 'test' } },
        revioConnection: { fields: { baseUrl: 'test', username: 'test', password: 'test', clientCode: 'test' } },
        customerSyncInterval: '0', // Invalid: too low
      };

      const result = IntegrationUtils.validateSyncConfiguration(invalidConfig);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Sync interval must be at least 1 minute');

      invalidConfig.customerSyncInterval = '1500'; // Invalid: too high
      const result2 = IntegrationUtils.validateSyncConfiguration(invalidConfig);
      expect(result2.isValid).toBe(false);
      expect(result2.errors).toContain('Sync interval cannot exceed 24 hours (1440 minutes)');
    });

    it('should validate JSON format for alert rules', () => {
      const config = {
        acronisConnection: { fields: { baseUrl: 'test', clientId: 'test', clientSecret: 'test', tenantId: 'test' } },
        revioConnection: { fields: { baseUrl: 'test', username: 'test', password: 'test', clientCode: 'test' } },
        customerSyncInterval: '15',
        alertProcessingRules: 'invalid-json',
      };

      const result = IntegrationUtils.validateSyncConfiguration(config);
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Alert processing rules contain invalid JSON');
    });
  });

  describe('Performance tracking', () => {
    it('should create and complete performance metrics', () => {
      const tracker = IntegrationUtils.createPerformanceTracker('customer-sync');
      expect(tracker.operationType).toBe('customer-sync');
      expect(tracker.startTime).toBeInstanceOf(Date);

      const completed = IntegrationUtils.completePerformanceTracking(tracker, 100);
      expect(completed.endTime).toBeInstanceOf(Date);
      expect(completed.duration).toBeGreaterThan(0);
      expect(completed.recordCount).toBe(100);
      expect(completed.throughput).toBeGreaterThan(0);
    });
  });

  describe('Error formatting', () => {
    it('should format error with context', () => {
      const error = new Error('Test error');
      const context = { customerId: '123', operation: 'sync' };

      const formatted = IntegrationUtils.formatError(error, context);
      expect(formatted).toBe('Test error (Context: customerId=123, operation=sync)');
    });
  });

  describe('Data sanitization', () => {
    it('should sanitize sensitive fields for logging', () => {
      const sensitiveData = {
        username: 'testuser',
        password: 'secret-password',
        clientSecret: 'secret-key',
        apiKey: 'api-secret',
        normalField: 'normal-value',
        nested: {
          token: 'secret-token',
          data: 'normal-data',
        },
      };

      const sanitized = IntegrationUtils.sanitizeForLogging(sensitiveData);

      expect(sanitized.username).toBe('testuser');
      expect(sanitized.password).toBe('***REDACTED***');
      expect(sanitized.clientSecret).toBe('***REDACTED***');
      expect(sanitized.apiKey).toBe('***REDACTED***');
      expect(sanitized.normalField).toBe('normal-value');
      expect(sanitized.nested.token).toBe('***REDACTED***');
      expect(sanitized.nested.data).toBe('normal-data');
    });

    it('should handle arrays and null values', () => {
      const data = {
        passwords: ['pass1', 'pass2'],
        nullValue: null,
        arrayOfObjects: [
          { password: 'secret', name: 'test' },
          { password: 'secret2', name: 'test2' },
        ],
      };

      const sanitized = IntegrationUtils.sanitizeForLogging(data);

      expect(sanitized.passwords).toEqual(['pass1', 'pass2']);
      expect(sanitized.nullValue).toBeNull();
      expect(sanitized.arrayOfObjects[0].password).toBe('***REDACTED***');
      expect(sanitized.arrayOfObjects[0].name).toBe('test');
    });
  });

  describe('SLA compliance', () => {
    it('should calculate SLA compliance correctly', () => {
      const startTime = new Date('2023-01-01T10:00:00Z');
      const endTime = new Date('2023-01-01T10:03:00Z'); // 3 minutes later
      const slaMinutes = 5;

      const result = IntegrationUtils.calculateSLACompliance(startTime, endTime, slaMinutes);

      expect(result.compliant).toBe(true);
      expect(result.actualMinutes).toBe(3);
      expect(result.slaMinutes).toBe(5);
    });

    it('should detect SLA violations', () => {
      const startTime = new Date('2023-01-01T10:00:00Z');
      const endTime = new Date('2023-01-01T10:06:00Z'); // 6 minutes later
      const slaMinutes = 5;

      const result = IntegrationUtils.calculateSLACompliance(startTime, endTime, slaMinutes);

      expect(result.compliant).toBe(false);
      expect(result.actualMinutes).toBe(6);
      expect(result.slaMinutes).toBe(5);
    });
  });

  describe('Array batching', () => {
    it('should batch array into correct chunks', () => {
      const array = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      const batches = IntegrationUtils.batchArray(array, 3);

      expect(batches).toEqual([
        [1, 2, 3],
        [4, 5, 6],
        [7, 8, 9],
        [10],
      ]);
    });

    it('should handle empty arrays', () => {
      const batches = IntegrationUtils.batchArray([], 5);
      expect(batches).toEqual([]);
    });
  });

  describe('URL validation', () => {
    it('should validate correct URLs', () => {
      expect(IntegrationUtils.isValidUrl('https://example.com')).toBe(true);
      expect(IntegrationUtils.isValidUrl('http://localhost:3000')).toBe(true);
      expect(IntegrationUtils.isValidUrl('https://api.example.com/v1')).toBe(true);
    });

    it('should reject invalid URLs', () => {
      expect(IntegrationUtils.isValidUrl('not-a-url')).toBe(false);
      expect(IntegrationUtils.isValidUrl('ftp://example.com')).toBe(true); // FTP is valid URL
      expect(IntegrationUtils.isValidUrl('')).toBe(false);
    });
  });

  describe('Hostname normalization', () => {
    it('should normalize hostnames consistently', () => {
      expect(IntegrationUtils.normalizeHostname('TEST-HOST')).toBe('test-host');
      expect(IntegrationUtils.normalizeHostname('  server01  ')).toBe('server01');
      expect(IntegrationUtils.normalizeHostname('My-Server.LOCAL')).toBe('my-server.local');
    });
  });

  describe('Webhook URL generation', () => {
    it('should generate correct webhook URLs', () => {
      const baseUrl = 'https://hooks.prismatic.io';
      const customerId = 'customer-123';

      const webhookUrl = IntegrationUtils.generateWebhookUrl(baseUrl, customerId);
      expect(webhookUrl).toBe('https://hooks.prismatic.io/webhooks/acronis/customer-123');
    });

    it('should handle trailing slashes in base URL', () => {
      const baseUrl = 'https://hooks.prismatic.io/';
      const customerId = 'customer-456';

      const webhookUrl = IntegrationUtils.generateWebhookUrl(baseUrl, customerId);
      expect(webhookUrl).toBe('https://hooks.prismatic.io/webhooks/acronis/customer-456');
    });
  });
});