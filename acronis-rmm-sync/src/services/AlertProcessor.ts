import { AcronisService } from './AcronisService';
import { RevioService } from './RevioService';
import { 
  AcronisAlert, 
  RevioTicket, 
  AlertProcessingRule, 
  SyncConfiguration 
} from '../types';

export class AlertProcessor {
  private duplicateWindow = 60 * 60 * 1000; // 1 hour in milliseconds
  private readonly SLA_ALERT_PROCESSING_MINUTES = 2; // NFR-2

  constructor(
    private acronisService: AcronisService,
    private revioService: RevioService,
    private config: SyncConfiguration,
    private logger: any
  ) {}

  async processAlert(alert: AcronisAlert): Promise<{ ticket?: RevioTicket; skipped?: boolean; reason?: string; processingTimeMinutes?: number; slaCompliant?: boolean }> {
    const startTime = new Date();
    try {
      this.logger.info(`Processing alert ${alert.id} of type ${alert.type} with severity ${alert.severity}`);

      // Find applicable processing rule
      const rule = this.findProcessingRule(alert);
      if (!rule) {
        return { skipped: true, reason: 'No processing rule found for this alert type' };
      }

      if (!rule.enabled || !rule.autoCreateTicket) {
        return { skipped: true, reason: 'Alert processing disabled for this rule' };
      }

      // Check for duplicate tickets
      const existingTicket = await this.findExistingTicket(alert);
      if (existingTicket) {
        if (this.isWithinConsolidationWindow(existingTicket, rule.consolidationWindowMinutes)) {
          this.logger.info(`Skipping duplicate alert ${alert.id}, existing ticket: ${existingTicket.id}`);
          return { skipped: true, reason: 'Duplicate alert within consolidation window' };
        }
      }

      // Get endpoint information
      const endpoint = await this.acronisService.getEndpoint(alert.endpointId);
      
      // Find Rev.io customer and asset
      const customer = await this.findRevioCustomer(alert.customerId);
      if (!customer) {
        return { skipped: true, reason: 'Rev.io customer not found' };
      }

      const asset = await this.revioService.findAssetByHostname(endpoint.hostname, customer.id);

      // Create ticket
      const ticket = await this.createTicketFromAlert(alert, endpoint, customer, asset, rule);
      
      const endTime = new Date();
      const processingTimeMinutes = (endTime.getTime() - startTime.getTime()) / (1000 * 60);
      const slaCompliant = processingTimeMinutes <= this.SLA_ALERT_PROCESSING_MINUTES;
      
      if (!slaCompliant) {
        this.logger.warn(`Alert processing SLA violation: ${processingTimeMinutes.toFixed(2)} minutes (SLA: ${this.SLA_ALERT_PROCESSING_MINUTES} minutes)`);
      }
      
      this.logger.info(`Created ticket ${ticket.id} from alert ${alert.id} in ${processingTimeMinutes.toFixed(2)} minutes`);
      return { ticket, processingTimeMinutes, slaCompliant };

    } catch (error) {
      const endTime = new Date();
      const processingTimeMinutes = (endTime.getTime() - startTime.getTime()) / (1000 * 60);
      this.logger.error(`Failed to process alert ${alert.id} after ${processingTimeMinutes.toFixed(2)} minutes:`, error);
      throw error;
    }
  }

  async processWebhookAlert(webhookData: any): Promise<{ ticket?: RevioTicket; skipped?: boolean; reason?: string }> {
    try {
      // Transform webhook data to AcronisAlert format
      const alert = this.transformWebhookToAlert(webhookData);
      return await this.processAlert(alert);
    } catch (error) {
      this.logger.error('Failed to process webhook alert:', error);
      throw error;
    }
  }

  private findProcessingRule(alert: AcronisAlert): AlertProcessingRule | undefined {
    return this.config.alertRules.find(rule => 
      rule.eventType === alert.type && 
      rule.severityLevel === alert.severity
    );
  }

  private async findExistingTicket(alert: AcronisAlert): Promise<RevioTicket | null> {
    return await this.revioService.findTicketBySourceId(alert.id);
  }

  private isWithinConsolidationWindow(ticket: RevioTicket, windowMinutes: number): boolean {
    const ticketCreatedTime = new Date(ticket.created_at);
    const windowMs = windowMinutes * 60 * 1000;
    const cutoffTime = new Date(Date.now() - windowMs);
    
    return ticketCreatedTime > cutoffTime;
  }

  private async findRevioCustomer(acronisCustomerId: string) {
    try {
      const acronisCustomer = await this.acronisService.getCustomer(acronisCustomerId);
      return await this.revioService.findCustomerByName(acronisCustomer.name);
    } catch (error) {
      this.logger.warn(`Could not find Rev.io customer for Acronis customer ${acronisCustomerId}`);
      return null;
    }
  }

  private async createTicketFromAlert(
    alert: AcronisAlert,
    endpoint: any,
    customer: any,
    asset: any,
    rule: AlertProcessingRule
  ): Promise<RevioTicket> {
    const title = this.generateTicketTitle(alert, endpoint);
    const description = this.generateTicketDescription(alert, endpoint);
    
    const ticketData: Partial<RevioTicket> = {
      customerId: customer.id,
      assetId: asset?.id,
      title,
      description,
      priority: rule.ticketPriority,
      category: rule.ticketCategory,
      status: 'new',
      sourceSystem: 'Acronis RMM',
      sourceId: alert.id,
    };

    return await this.revioService.createTicket(ticketData);
  }

  private generateTicketTitle(alert: AcronisAlert, endpoint: any): string {
    const typeMap: Record<string, string> = {
      security_threat: 'Security Threat Detected',
      device_offline: 'Device Offline',
      backup_failed: 'Backup Failed',
      patch_failed: 'Patch Installation Failed',
      disk_full: 'Disk Space Critical',
    };

    const alertType = typeMap[alert.type] || 'RMM Alert';
    return `${alertType} - ${endpoint.hostname || endpoint.name}`;
  }

  private generateTicketDescription(alert: AcronisAlert, endpoint: any): string {
    let description = `Alert from Acronis RMM:\n\n`;
    description += `**Alert Details:**\n`;
    description += `- Title: ${alert.title}\n`;
    description += `- Description: ${alert.description}\n`;
    description += `- Severity: ${alert.severity.toUpperCase()}\n`;
    description += `- Status: ${alert.status}\n`;
    description += `- Created: ${new Date(alert.created_at).toLocaleString()}\n\n`;
    
    description += `**Endpoint Information:**\n`;
    description += `- Name: ${endpoint.name}\n`;
    description += `- Hostname: ${endpoint.hostname}\n`;
    if (endpoint.ipAddress) description += `- IP Address: ${endpoint.ipAddress}\n`;
    if (endpoint.osType) description += `- Operating System: ${endpoint.osType}\n`;
    description += `- Status: ${endpoint.status}\n`;
    description += `- Last Seen: ${new Date(endpoint.lastSeen).toLocaleString()}\n\n`;

    if (alert.details && Object.keys(alert.details).length > 0) {
      description += `**Additional Details:**\n`;
      for (const [key, value] of Object.entries(alert.details)) {
        description += `- ${key}: ${value}\n`;
      }
      description += '\n';
    }

    // Add deep link to Acronis console
    const deepLink = this.acronisService.generateDeepLink(alert.id);
    description += `**RMM Console:** [View Alert in Acronis](${deepLink})\n`;
    
    const endpointLink = this.acronisService.generateEndpointDeepLink(alert.endpointId);
    description += `**Endpoint Details:** [View Device in Acronis](${endpointLink})`;

    return description;
  }

  private transformWebhookToAlert(webhookData: any): AcronisAlert {
    return {
      id: webhookData.alertId || webhookData.id,
      endpointId: webhookData.deviceId || webhookData.endpointId,
      customerId: webhookData.tenantId || webhookData.customerId,
      type: this.mapWebhookEventType(webhookData.eventType),
      severity: webhookData.severity || 'medium',
      title: webhookData.title || webhookData.summary,
      description: webhookData.description || webhookData.message,
      details: webhookData.details || {},
      status: webhookData.status || 'new',
      created_at: webhookData.timestamp || new Date().toISOString(),
      updated_at: webhookData.timestamp || new Date().toISOString(),
    };
  }

  private mapWebhookEventType(eventType: string): AcronisAlert['type'] {
    const typeMap: Record<string, AcronisAlert['type']> = {
      'device.offline': 'device_offline',
      'security.threat_detected': 'security_threat',
      'backup.failed': 'backup_failed',
      'patch.failed': 'patch_failed',
      'disk.full': 'disk_full',
    };

    return typeMap[eventType] || 'other';
  }

  async updateTicketFromAlert(alert: AcronisAlert): Promise<void> {
    const ticket = await this.revioService.findTicketBySourceId(alert.id);
    if (!ticket) {
      this.logger.warn(`No ticket found for alert ${alert.id}`);
      return;
    }

    const statusMap: Record<string, string> = {
      'resolved': 'resolved',
      'closed': 'closed',
      'acknowledged': 'open',
    };

    const updates: Partial<RevioTicket> = {};
    
    if (alert.status in statusMap) {
      updates.status = statusMap[alert.status] as any;
    }

    if (alert.resolved_at && !ticket.resolved_at) {
      updates.resolved_at = alert.resolved_at;
    }

    if (Object.keys(updates).length > 0) {
      await this.revioService.updateTicket(ticket.id, updates);
      this.logger.info(`Updated ticket ${ticket.id} status from alert ${alert.id}`);
    }
  }
}