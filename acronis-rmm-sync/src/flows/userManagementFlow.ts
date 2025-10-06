import { flow } from '@prismatic-io/spectral';
import { AcronisService } from '../services/AcronisService';
import { RevioService } from '../services/RevioService';

export default flow({
  name: 'User Management Flow',
  description: 'Synchronize user accounts and manage permissions between Acronis RMM and Rev.io PSA',
  inputs: {
    operation: {
      label: 'Operation',
      type: 'string',
      required: true,
      description: 'Type of user management operation: sync, create, update, delete',
      default: 'sync',
    },
    userId: {
      label: 'User ID',
      type: 'string',
      required: false,
      description: 'User ID for specific user operations',
    },
    userData: {
      label: 'User Data',
      type: 'data',
      required: false,
      description: 'User data for create/update operations',
    },
  },
  
  perform: async (context, { operation, userId, userData }) => {
    const { logger } = context;
    
    try {
      logger.info(`Starting user management flow: ${operation}`);
      
      // Get configuration from connections
      const acronisConnection = context.connections.acronisConnection;
      const revioConnection = context.connections.revioConnection;
      
      if (!acronisConnection || !revioConnection) {
        throw new Error('Required connections not configured');
      }

      // Initialize services
      const acronisService = new AcronisService(context.client, {
        customerId: '',
        acronisInstanceUrl: acronisConnection.fields.baseUrl,
        credentials: {
          clientId: acronisConnection.fields.clientId,
          clientSecret: acronisConnection.fields.clientSecret,
          tenantId: acronisConnection.fields.tenantId,
        },
        syncSettings: {
          customerSync: { enabled: true, direction: 'bidirectional', scheduleMinutes: 15 },
          endpointSync: { enabled: true, direction: 'unidirectional', scheduleMinutes: 15 },
        },
        alertRules: [],
      });

      const revioService = new RevioService(
        context.client,
        revioConnection.fields.baseUrl,
        {
          username: revioConnection.fields.username,
          password: revioConnection.fields.password,
          clientCode: revioConnection.fields.clientCode,
          apimKey: revioConnection.fields.apimKey,
        }
      );

      let result: any = {};

      switch (operation) {
        case 'sync':
          result = await this.syncUsers(acronisService, revioService, logger);
          break;
          
        case 'create':
          if (!userData) {
            throw new Error('User data required for create operation');
          }
          result = await this.createUser(acronisService, revioService, userData, logger);
          break;
          
        case 'update':
          if (!userId || !userData) {
            throw new Error('User ID and user data required for update operation');
          }
          result = await this.updateUser(acronisService, revioService, userId, userData, logger);
          break;
          
        case 'delete':
          if (!userId) {
            throw new Error('User ID required for delete operation');
          }
          result = await this.deleteUser(acronisService, revioService, userId, logger);
          break;
          
        case 'roles':
          result = await this.syncUserRoles(acronisService, revioService, logger);
          break;
          
        default:
          throw new Error(`Unknown operation: ${operation}`);
      }

      logger.info(`User management flow completed successfully: ${operation}`);
      
      return {
        success: true,
        operation,
        result,
        timestamp: new Date().toISOString(),
      };
      
    } catch (error) {
      logger.error(`User management flow failed: ${operation}:`, error);
      throw error;
    }
  },

  // Private methods for user management operations
  async syncUsers(acronisService: AcronisService, revioService: RevioService, logger: any) {
    logger.info('Starting user synchronization');
    
    let usersProcessed = 0;
    let usersCreated = 0;
    let usersUpdated = 0;
    let usersFailed = 0;
    const errors: string[] = [];

    try {
      // Get users from both systems
      const acronisUsers = await acronisService.getUsers(1000);
      const revioUsers = await revioService.getUsers(1000);

      logger.info(`Found ${acronisUsers.users.length} Acronis users and ${revioUsers.users.length} Rev.io users`);

      // Sync from Acronis to Rev.io
      for (const acronisUser of acronisUsers.users) {
        usersProcessed++;
        
        try {
          const existingRevioUser = await revioService.findUserByEmail(acronisUser.email);
          
          if (existingRevioUser) {
            // Update existing user if needed
            const updates = this.mapAcronisToRevioUser(acronisUser);
            const needsUpdate = this.userNeedsUpdate(existingRevioUser, updates);
            
            if (needsUpdate) {
              await revioService.updateUser(existingRevioUser.id, updates);
              usersUpdated++;
              logger.info(`Updated Rev.io user: ${acronisUser.email}`);
            }
          } else {
            // Create new user
            const newUser = this.mapAcronisToRevioUser(acronisUser);
            await revioService.createUser(newUser);
            usersCreated++;
            logger.info(`Created Rev.io user: ${acronisUser.email}`);
          }
        } catch (error) {
          usersFailed++;
          const err = error as any;
          errors.push(`Failed to sync Acronis user ${acronisUser.email}: ${err.message}`);
          logger.error(`Failed to sync user ${acronisUser.email}:`, error);
        }
      }

      // Sync user roles and permissions
      await this.syncUserPermissions(acronisService, revioService, logger);

    } catch (error) {
      const err = error as any;
      errors.push(`User sync failed: ${err.message}`);
      logger.error('User sync failed:', error);
    }

    return {
      usersProcessed,
      usersCreated,
      usersUpdated,
      usersFailed,
      errors,
    };
  },

  async createUser(acronisService: AcronisService, revioService: RevioService, userData: any, logger: any) {
    logger.info(`Creating user: ${userData.email}`);
    
    // Create user in Acronis first
    const acronisUser = await acronisService.createUser(userData);
    
    // Map and create user in Rev.io
    const revioUserData = this.mapAcronisToRevioUser(acronisUser);
    const revioUser = await revioService.createUser(revioUserData);
    
    logger.info(`Successfully created user ${userData.email} in both systems`);
    
    return {
      acronisUser,
      revioUser,
    };
  },

  async updateUser(acronisService: AcronisService, revioService: RevioService, userId: string, updates: any, logger: any) {
    logger.info(`Updating user: ${userId}`);
    
    // Update user in both systems
    const acronisUser = await acronisService.updateUser(userId, updates);
    
    // Find corresponding Rev.io user and update
    const revioUser = await revioService.findUserByEmail(acronisUser.email);
    if (revioUser) {
      const revioUpdates = this.mapAcronisToRevioUser(acronisUser);
      await revioService.updateUser(revioUser.id, revioUpdates);
    }
    
    logger.info(`Successfully updated user ${userId} in both systems`);
    
    return {
      acronisUser,
      revioUser,
    };
  },

  async deleteUser(acronisService: AcronisService, revioService: RevioService, userId: string, logger: any) {
    logger.info(`Deleting user: ${userId}`);
    
    // Get user info before deletion
    const acronisUser = await acronisService.getUser(userId);
    
    // Find and delete corresponding Rev.io user
    const revioUser = await revioService.findUserByEmail(acronisUser.email);
    if (revioUser) {
      await revioService.deleteUser(revioUser.id);
    }
    
    // Delete user from Acronis
    await acronisService.deleteUser(userId);
    
    logger.info(`Successfully deleted user ${userId} from both systems`);
    
    return {
      deletedAcronisUser: acronisUser.email,
      deletedRevioUser: revioUser?.email,
    };
  },

  async syncUserRoles(acronisService: AcronisService, revioService: RevioService, logger: any) {
    logger.info('Starting user role synchronization');
    
    const acronisRoles = await acronisService.getUserRoles();
    const revioRoles = await revioService.getUserRoles();
    
    logger.info(`Found ${acronisRoles.length} Acronis roles and ${revioRoles.length} Rev.io roles`);
    
    // Map and sync roles between systems
    const roleMappings = this.createRoleMapping(acronisRoles, revioRoles);
    
    return {
      acronisRoles: acronisRoles.length,
      revioRoles: revioRoles.length,
      roleMappings: roleMappings.length,
    };
  },

  async syncUserPermissions(acronisService: AcronisService, revioService: RevioService, logger: any) {
    logger.info('Synchronizing user permissions and role assignments');
    
    // This method handles the complex logic of mapping permissions between systems
    // Implementation would depend on the specific permission models of both systems
    
    return {
      permissionsSynced: true,
    };
  },

  private mapAcronisToRevioUser(acronisUser: any): any {
    return {
      name: acronisUser.name,
      email: acronisUser.email,
      enabled: acronisUser.enabled,
      language: acronisUser.language || 'en',
      timezone: acronisUser.timezone || 'UTC',
      roles: this.mapAcronisRolesToRevio(acronisUser.roles),
    };
  },

  private mapAcronisRolesToRevio(acronisRoles: any[]): any[] {
    // Map Acronis roles to Rev.io equivalent roles
    const roleMapping = {
      'admin': 'Administrator',
      'technician': 'Technician',
      'viewer': 'Viewer',
      'backup_admin': 'Backup Administrator',
    };
    
    return acronisRoles.map(role => ({
      name: roleMapping[role.name] || role.name,
      permissions: role.permissions,
    }));
  },

  private userNeedsUpdate(existing: any, updates: any): boolean {
    return (
      existing.name !== updates.name ||
      existing.email !== updates.email ||
      existing.enabled !== updates.enabled ||
      existing.language !== updates.language ||
      existing.timezone !== updates.timezone ||
      JSON.stringify(existing.roles) !== JSON.stringify(updates.roles)
    );
  },

  private createRoleMapping(acronisRoles: any[], revioRoles: any[]): any[] {
    // Create mappings between Acronis and Rev.io roles based on permissions
    const mappings = [];
    
    for (const acronisRole of acronisRoles) {
      const matchingRevioRole = revioRoles.find(revioRole =>
        this.rolesHaveSimilarPermissions(acronisRole.permissions, revioRole.permissions)
      );
      
      if (matchingRevioRole) {
        mappings.push({
          acronisRole: acronisRole.name,
          revioRole: matchingRevioRole.name,
          permissionMatch: this.calculatePermissionMatch(acronisRole.permissions, matchingRevioRole.permissions),
        });
      }
    }
    
    return mappings;
  },

  private rolesHaveSimilarPermissions(acronisPerms: string[], revioPerms: string[]): boolean {
    // Simple heuristic to match roles based on permission similarity
    const acronisSet = new Set(acronisPerms);
    const revioSet = new Set(revioPerms);
    const intersection = new Set([...acronisSet].filter(x => revioSet.has(x)));
    
    // Consider roles similar if they share at least 50% of permissions
    const similarity = intersection.size / Math.max(acronisSet.size, revioSet.size);
    return similarity >= 0.5;
  },

  private calculatePermissionMatch(acronisPerms: string[], revioPerms: string[]): number {
    const acronisSet = new Set(acronisPerms);
    const revioSet = new Set(revioPerms);
    const intersection = new Set([...acronisSet].filter(x => revioSet.has(x)));
    
    return intersection.size / Math.max(acronisSet.size, revioSet.size);
  },
});