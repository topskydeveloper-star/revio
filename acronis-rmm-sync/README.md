# Acronis RMM Sync Integration

A comprehensive Prismatic integration that provides bidirectional synchronization of customer records, unidirectional endpoint synchronization, and automated ticket creation between Acronis Cyber Protect Cloud RMM and Rev.io PSA.

## Features

### Core Integration & Sync
- **Bidirectional Customer Sync**: Synchronize customer records between Rev.io PSA and Acronis RMM with real-time updates
- **Unidirectional Endpoint Sync**: Sync asset/endpoint records from Acronis RMM to Rev.io PSA automatically
- **Data Consistency**: Maintain consistent data across both platforms with conflict resolution
- **Customer Hierarchy**: Handle parent/child customer relationships when supported by Acronis

### Automated Incident Management
- **Real-time Ticket Creation**: Automatically create PSA tickets from critical RMM alerts
- **Configurable Rules**: Set which RMM event types trigger PSA ticket creation
- **Priority Mapping**: Map RMM alert severities to PSA ticket priorities
- **Duplicate Prevention**: Prevent duplicate ticket creation for recurring events
- **Status Synchronization**: Update ticket status when RMM events are resolved

### Administrative Controls
- **Configuration Interface**: Configure integration through Menu > Admin
- **Alert Rule Management**: Customize which events create tickets and their properties
- **Health Monitoring**: Monitor integration status and performance
- **Deep Linking**: Navigate directly from PSA to specific Acronis console pages

## Requirements

- Prismatic integration platform access
- Acronis Cyber Protect Cloud with API access
- Rev.io PSA with API access
- OAuth2 credentials for Acronis
- Rev.io API credentials (username/password with client code)

## Configuration

### Connections
1. **Acronis RMM Connection**
   - Instance URL (e.g., https://us-cloud.acronis.com)
   - OAuth Client ID
   - OAuth Client Secret
   - Tenant ID

2. **Rev.io PSA Connection**
   - API Base URL
   - Username
   - Password
   - Client Code
   - APIM Subscription Key (optional, for modern API)

### Synchronization Settings
- Enable/disable customer and endpoint sync
- Configure sync intervals (default: 15 minutes)
- Set conflict resolution preferences

### Alert Processing Rules
- Configure event types to process (security threats, device offline, backup failures, etc.)
- Map alert severities to ticket priorities
- Set consolidation windows for duplicate prevention
- Enable/disable automatic ticket creation per rule

## Flows

1. **Customer Sync Flow**: Bidirectional synchronization of customer records
2. **Endpoint Sync Flow**: Unidirectional sync of endpoints from RMM to PSA
3. **Alert Webhook Flow**: Process incoming RMM alerts and create tickets
4. **Connection Test Flow**: Test connectivity to both systems

## Performance

- Supports 10,000+ endpoints per customer
- Customer sync completes within 5 minutes
- Alert processing within 2 minutes
- 99.5% uptime target during business hours

## Security

- OAuth2 authentication for Acronis
- Encrypted credential storage
- HMAC webhook signature validation
- Secure API communications (TLS 1.3)

## Installation

1. Build the integration:
   ```bash
   npm run build
   ```

2. Import to Prismatic:
   ```bash
   npm run import
   ```

3. Configure connections and settings through the Prismatic UI

## Development

```bash
# Install dependencies
npm install

# Build integration
npm run build

# Run tests
npm test

# Lint code
npm run lint

# Type checking
npm run typecheck
```

## Support

For technical support and troubleshooting, refer to the integration logs and health monitoring dashboard. Common issues and solutions are documented in the troubleshooting section of the technical documentation.