# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with TypeScript code in this repository.

## Repository Overview

This is a multi-integration repository containing Prismatic iPaaS integrations for Rev.io PSA system. The codebase primarily focuses on data synchronization integrations with various third-party systems including QuickBooks Online, Pax8, Google Calendar, Microsoft Outlook, Slack, and Microsoft Teams.

## Core Development Philosophy

### KISS (Keep It Simple, Stupid)

Simplicity should be a key goal in design. Choose straightforward solutions over complex ones whenever possible. Simple solutions are easier to understand, maintain, and debug.

### YAGNI (You Aren't Gonna Need It)

Avoid building functionality on speculation. Implement features only when they are needed, not when you anticipate they might be useful in the future.

### Design Principles

- **Dependency Inversion:** High-level modules should not depend on low-level modules. Both should depend on abstractions.

- **Open/Closed Principle:** Software entities should be open for extension but closed for modification.

- **Single Responsibility:** Each function, class, and module should have one clear purpose.

## Common Development Commands

All integrations follow a consistent npm script structure:

```bash
# Create a new integration
prism integrations:init <name>

# Build integration for deployment
npm run build

# Import integration to Prismatic platform
npm run import           # Builds and imports
# OR
npm run build && prism integrations:import

# Testing
npm test                 # Run Jest unit tests
npm run test:integration # Integration tests (where available)
npm run test:mock       # Mock integration tests (where available)

# Code quality
npm run lint            # ESLint with auto-fix
npm run format          # Prettier formatting
npm run typecheck       # TypeScript type checking (where configured)
```

## Prismatic CLI (prism) Commands

### Integration Management

```bash
# Create and initialize new integration
prism integrations:init <name>                    # Create new code-native integration
prism integrations:create                         # Create integration via prompts
prism integrations:import [--open]                # Import/deploy integration to platform
prism integrations:import --replace -i <id>       # Replace existing integration

# Integration operations
prism integrations:list                           # List all integrations
prism integrations:versions                       # List integration versions
prism integrations:open                           # Open integration in Designer
prism integrations:publish                        # Publish integration version
prism integrations:marketplace                    # Make version available in marketplace
prism integrations:fork                           # Fork an existing integration
prism integrations:delete                         # Delete integration
prism integrations:export                         # Export to YAML
prism integrations:convert                        # Convert YAML to code-native

# Integration flows
prism integrations:flows:list                     # List flows in integration
prism integrations:set-debug                      # Toggle debug mode

# Other useful commands
prism integrations:available                      # Mark version as available/unavailable
prism integrations:update                         # Update name or description
```

### Component Development (for custom components)

```bash
prism components:init                             # Initialize new component
prism components:publish                          # Publish component to platform
prism components:list                             # List available components
prism components:delete                           # Delete component
prism components:signature                        # Generate component signature

# Component exploration
prism components:actions:list                     # List component actions
prism components:triggers:list                    # List component triggers
prism components:data-sources:list                # List component data sources
```

### Development Workflow

```bash
# Typical development workflow
prism integrations:init my-new-integration        # Create new integration
cd my-new-integration
npm install                                       # Install dependencies
npm run build                                     # Build integration
prism integrations:import --open                  # Deploy and open in Designer
```

## Architecture Overview

### Integration Structure

Each integration follows the standard Prismatic structure:

```
integration-name/
├── src/
│   ├── index.ts           # Main integration definition
│   ├── flows/             # Integration flows (business logic)
│   ├── configPages.ts     # Configuration UI definitions
│   ├── componentRegistry.ts # Component and connection registry
│   ├── services/          # Service layer (API clients)
│   ├── utils/            # Utility functions
│   └── types.ts          # TypeScript type definitions
├── assets/icon.png       # Integration icon
├── package.json
├── webpack.config.js
└── tsconfig.json
```

### Key Architectural Patterns

#### Service Layer Pattern

All integrations use a consistent service layer approach:

```typescript
// Service classes handle API communication
export class QBOService {
  constructor(private httpClient: HttpClient) {}

  async getCustomers(params: QueryParams) {
    // QuickBooks API calls
  }
}

export class RevioService {
  // Rev.io API calls with authentication
}
```

#### Flow-Based Architecture

Business logic is organized into flows:

```typescript
// Each flow handles a specific business process
export const createCustomerFlow = flow({
  name: "createCustomer",
  description: "Create customer in QuickBooks Online",
  perform: async (context, params) => {
    // Flow implementation
  },
});
```

#### Configuration Management

Integrations use structured configuration pages:

```typescript
export const configPages = {
  connectionAuth: connectionAuthPage,
  customerSync: customerSyncPage,
  // ... other pages
};
```

## Cursor Rules Integration

The repository includes comprehensive Cursor rules in `.cursor/rules/` that define:

### Core Development Principles:

- **500-line file limit** - Enforce modularity by keeping files under 500 lines
- **Security first** - Never hardcode secrets, use Prismatic connections
- **Prismatic SDK usage** - Use `@prismatic-io/spectral` correctly, prefer `createHttpClient` over axios
- **Documentation** - TSDoc comments for public interfaces

### Component Structure Standards:

- Standard directory structure for actions, triggers, dataSources
- Modular organization with proper index files
- Shared inputs and reusable components

### File Organization Rules:

- Actions in `src/actions/`
- Triggers in `src/triggers/`
- Shared API client in `src/client.ts`
- Utilities in `src/util/`
- Component definition in `src/index.ts`

## Integration-Specific Notes

### QuickBooks Integrations

- Use `@component-manifests/quickbooks` for QuickBooks API operations
- Follow OAuth2 patterns for QuickBooks authentication
- Implement proper error handling for QuickBooks API rate limits
- This integration syncs data bi-directionally
- If prompted to generate a new QBO or quickbooks integration reference `.prompts/integration/new-integration.md` file for additional context
- Look for any md files within the .prompts folder for additional context to the integration project.

### Rev.io PSA Integration Patterns

- Rev.io REST API authentication uses username/password with client codes (legacy)

  - Base URL - https://restapi.rev.io/v1
  - Username: [revio-login]@[client-code]
  - Password: [your-revio-password]
  - APIM Key
    - If using the REST API with APIM a key is required
    - Base URL - https://api.revioapi.com/v1
    - header - Ocp-Apim-Subscription-Key (required)

- PSA-Connector provides modern API access patterns (modern)
- Dual-API support allows migration from legacy to modern approaches

### Communication Integrations (Slack/Teams)

- Use instance-level and user-level configurations
- Implement proper channel/team selection flows
- Handle authentication via OAuth2 for both platforms

### Calendar Sync Integrations (Google/Outlook)

- Implement sliding window patterns for event synchronization
- Handle bi-directional sync with conflict resolution
- Use proper OAuth2 scopes for calendar access
- Implement notification/webhook handling for real-time updates

## Testing Patterns

- Jest for unit testing with `ts-jest` preset
- Mock external API calls using proper mocking strategies
- Integration tests where applicable using test harnesses
- Use `test-flow-data/` directories for test fixtures

## Deployment Notes

- All integrations build to `dist/` using webpack
- Use `copy-webpack-plugin` to copy assets
- Target `commonjs2` module format for Prismatic compatibility
- Icon files should be in `assets/` and copied to dist root

## Security Considerations

- Never commit API keys, tokens, or credentials
- Use Prismatic connections for authentication
- Sanitize logged data to avoid exposing sensitive information
- Follow OAuth2 patterns correctly for third-party integrations
- Validate input data and implement proper error boundaries