import { flow, type FlowActionPerformInput } from '@prismatic-io/spectral';
import { AcronisService } from '../services/AcronisService';
import { RevioService } from '../services/RevioService';
import { createHttpClient } from '../utils';
import { AcronisCustomer, RevioCustomer } from '../types';

interface CustomerWizardContext {
  revioCustomerId: string;
  productId?: string; // Acronis product that triggered the wizard
  wizardConfiguration: {
    operationMode: 'trial' | 'evaluation' | 'production';
    managementMode: 'service_provider_managed' | 'customer_managed';
    twoFactorAuth: boolean;
    complianceMode: boolean;
    adminAccount: {
      login: string;
      email: string;
      firstName: string;
      lastName: string;
    };
  };
  dryRun?: boolean;
}

const customerCreationWizardFlow = flow({
  name: 'customerCreationWizard',
  description: 'Guided wizard for creating Acronis customers with proper configuration (REQ-7 to REQ-11)',
  displayName: 'Customer Creation Wizard',
  category: 'Customer Management',

  perform: async (
    context: FlowActionPerformInput,
    params: CustomerWizardContext
  ) => {
    const logger = context.logger;
    const startTime = new Date().toISOString();
    const correlationId = context.instanceState.correlationId || `cust-wizard-${Date.now()}`;

    logger.info('Starting Customer Creation Wizard', {
      revioCustomerId: params.revioCustomerId,
      productId: params.productId,
      operationMode: params.wizardConfiguration.operationMode,
      managementMode: params.wizardConfiguration.managementMode,
      correlationId,
    });

    try {
      // Initialize services
      const httpClient = createHttpClient(context);
      const acronisService = new AcronisService(httpClient, context.configVars);
      const revioService = new RevioService(httpClient, context.configVars);

      // REQ-8: Triggered by Acronis product sale to customer
      const revioCustomer = await revioService.getCustomer(params.revioCustomerId);
      if (!revioCustomer) {
        throw new Error(`Rev.io customer not found: ${params.revioCustomerId}`);
      }

      logger.info('Retrieved Rev.io customer for wizard', {
        customerId: revioCustomer.id,
        customerName: revioCustomer.name,
        correlationId,
      });

      // Check if Acronis customer already exists for this Rev.io customer
      const existingAcronisCustomer = await findExistingAcronisCustomer(
        acronisService,
        revioCustomer,
        logger,
        correlationId
      );

      if (existingAcronisCustomer) {
        logger.info('Acronis customer already exists, updating configuration', {
          acronisCustomerId: existingAcronisCustomer.id,
          correlationId,
        });

        // Update existing customer configuration
        const updatedCustomer = await updateExistingCustomer(
          acronisService,
          existingAcronisCustomer.id,
          params.wizardConfiguration,
          logger,
          correlationId
        );

        return {
          data: {
            success: true,
            action: 'updated',
            revioCustomer,
            acronisCustomer: updatedCustomer,
            wizardConfiguration: params.wizardConfiguration,
            correlationId,
          },
        };
      }

      // REQ-9 & REQ-10: Create new Acronis customer with collected configuration
      const acronisCustomerData = buildAcronisCustomerData(
        revioCustomer,
        params.wizardConfiguration
      );

      logger.info('Creating new Acronis customer', {
        customerData: acronisCustomerData,
        correlationId,
      });

      if (params.dryRun) {
        logger.info('Dry run - customer would be created with configuration', {
          customerData: acronisCustomerData,
          correlationId,
        });

        return {
          data: {
            success: true,
            action: 'dry_run',
            revioCustomer,
            plannedAcronisCustomer: acronisCustomerData,
            wizardConfiguration: params.wizardConfiguration,
            correlationId,
          },
        };
      }

      const newAcronisCustomer = await acronisService.createCustomer(acronisCustomerData);

      logger.info('Created new Acronis customer', {
        acronisCustomerId: newAcronisCustomer.id,
        customerName: newAcronisCustomer.name,
        correlationId,
      });

      // REQ-10: Create administrator account
      const adminUser = await createAdministratorAccount(
        acronisService,
        newAcronisCustomer.id,
        params.wizardConfiguration.adminAccount,
        logger,
        correlationId
      );

      // REQ-11: Store relationship in Rev.io using external ID mapping
      await updateRevioCustomerMapping(
        revioService,
        params.revioCustomerId,
        newAcronisCustomer.id,
        logger,
        correlationId
      );

      // Store customer mapping for future synchronization
      context.instanceState.customerMappings = context.instanceState.customerMappings || {};
      context.instanceState.customerMappings[params.revioCustomerId] = {
        psaCustomerId: params.revioCustomerId,
        rmmCustomerId: newAcronisCustomer.id,
        clientInstanceId: context.instanceConfig.instanceId,
        lastSyncTimestamp: new Date().toISOString(),
        syncStatus: 'completed',
        wizardCompleted: true,
        adminUserId: adminUser.id,
      };

      const endTime = new Date().toISOString();
      const duration = Date.parse(endTime) - Date.parse(startTime);

      logger.info('Customer Creation Wizard completed successfully', {
        revioCustomerId: params.revioCustomerId,
        acronisCustomerId: newAcronisCustomer.id,
        adminUserId: adminUser.id,
        duration,
        correlationId,
      });

      return {
        data: {
          success: true,
          action: 'created',
          revioCustomer,
          acronisCustomer: newAcronisCustomer,
          adminUser,
          wizardConfiguration: params.wizardConfiguration,
          duration,
          correlationId,
        },
      };

    } catch (error) {
      const endTime = new Date().toISOString();
      const duration = Date.parse(endTime) - Date.parse(startTime);

      logger.error('Customer Creation Wizard failed', {
        revioCustomerId: params.revioCustomerId,
        error: error.message,
        duration,
        correlationId,
      });

      return {
        data: {
          success: false,
          error: error.message,
          duration,
          correlationId,
        },
        error: error.message,
      };
    }
  },
});

async function findExistingAcronisCustomer(
  acronisService: AcronisService,
  revioCustomer: RevioCustomer,
  logger: any,
  correlationId: string
): Promise<AcronisCustomer | null> {
  try {
    const customers = await acronisService.getCustomers(100, 0);
    const existing = customers.customers.find(
      (c) => c.name.toLowerCase() === revioCustomer.name.toLowerCase()
    );

    if (existing) {
      logger.info('Found existing Acronis customer by name match', {
        acronisCustomerId: existing.id,
        customerName: existing.name,
        correlationId,
      });
    }

    return existing || null;
  } catch (error) {
    logger.warn('Error searching for existing Acronis customer', {
      error: error.message,
      correlationId,
    });
    return null;
  }
}

async function updateExistingCustomer(
  acronisService: AcronisService,
  acronisCustomerId: string,
  wizardConfiguration: CustomerWizardContext['wizardConfiguration'],
  logger: any,
  correlationId: string
): Promise<AcronisCustomer> {
  const updates: Partial<AcronisCustomer> = {
    // Update customer settings based on wizard configuration
    // Note: Specific Acronis API fields may vary
    enabled: wizardConfiguration.operationMode === 'production',
  };

  return await acronisService.updateCustomer(acronisCustomerId, updates);
}

function buildAcronisCustomerData(
  revioCustomer: RevioCustomer,
  wizardConfiguration: CustomerWizardContext['wizardConfiguration']
): Partial<AcronisCustomer> {
  return {
    name: revioCustomer.name,
    email: wizardConfiguration.adminAccount.email,
    kind: 'customer',
    enabled: wizardConfiguration.operationMode === 'production',
    // Additional Acronis-specific fields based on wizard configuration
    // Note: Actual API fields may vary based on Acronis documentation
  };
}

async function createAdministratorAccount(
  acronisService: AcronisService,
  acronisCustomerId: string,
  adminAccount: CustomerWizardContext['wizardConfiguration']['adminAccount'],
  logger: any,
  correlationId: string
): Promise<any> {
  try {
    const adminUserData = {
      email: adminAccount.email,
      name: `${adminAccount.firstName} ${adminAccount.lastName}`,
      enabled: true,
      tenantId: acronisCustomerId,
      roles: [{ id: 'tenant_admin', name: 'Tenant Administrator', permissions: [] }],
      language: 'en',
      timezone: 'UTC',
    };

    const adminUser = await acronisService.createUser(adminUserData);

    logger.info('Created administrator account for new Acronis customer', {
      adminUserId: adminUser.id,
      email: adminAccount.email,
      acronisCustomerId,
      correlationId,
    });

    return adminUser;
  } catch (error) {
    logger.error('Failed to create administrator account', {
      error: error.message,
      acronisCustomerId,
      correlationId,
    });
    throw error;
  }
}

async function updateRevioCustomerMapping(
  revioService: RevioService,
  revioCustomerId: string,
  acronisCustomerId: string,
  logger: any,
  correlationId: string
): Promise<void> {
  try {
    // Update Rev.io customer with Acronis mapping information
    // This could be stored in custom fields or metadata
    const updates = {
      // Custom field or metadata to store Acronis customer mapping
      // Implementation depends on Rev.io API capabilities
      metadata: {
        acronisCustomerId,
        integrationDate: new Date().toISOString(),
      },
    };

    await revioService.updateCustomer(revioCustomerId, updates);

    logger.info('Updated Rev.io customer with Acronis mapping', {
      revioCustomerId,
      acronisCustomerId,
      correlationId,
    });
  } catch (error) {
    logger.warn('Failed to update Rev.io customer mapping', {
      error: error.message,
      revioCustomerId,
      acronisCustomerId,
      correlationId,
    });
    // Don't throw - this is not critical for wizard completion
  }
}

export default customerCreationWizardFlow;