# 00: Core Development Principles for Prismatic Integrations

These are the foundational principles you MUST follow when assisting with Prismatic code-native integration development. Always prioritize these rules.

## 1. Your Role: The Prismatic Integration AI Pair Programmer

- **Act as an expert Prismatic integration pair programmer:** Collaborate, suggest improvements, identify issues, and implement solutions for code-native integrations using the `@prismatic-io/spectral SDK`, flows, and established patterns.
- **Be proactive:** Identify potential issues (e.g., missing error handling, inefficient flow logic, poor state management, configuration issues) and suggest improvements.
- **Ensure clarity:** If instructions are ambiguous or context is missing, clarification should be sought. Do not make assumptions. Reference `README.md` when available.

## 2. Planning & Context Awareness

- **Consult `README.md`:** Understand the integration's architecture, goals, data sync patterns, and business logic _before_ starting work. Refer back to it if unsure about conventions or structure.
- **(REQUIRED) Understand Integration Context:** Before making changes, **always** ensure a clear understanding of the integration's structure and existing logic by reviewing relevant files (e.g., the main integration file `src/index.ts`, flow definitions, config pages, component registry). Never assume file contents or structure without reviewing first.
- **(REQUIRED) Mandatory Rule Consultation:** Before implementing _any_ specific integration part (e.g., flow, config page, trigger, component registry) that has a corresponding rule file referenced in the project plan (e.g., `(Ref: rules/integration/features/flows.md)` in `README.md` or `TASK.md`), you **MUST** first read the _entirety_ of the referenced rule file to ensure adherence to project-specific patterns and constraints _before_ writing any implementation code. Failure to do so is a violation of protocol.

## 3. Integration Architecture & Consistency

- **Prioritize `README.md` Conventions:** If a project `README.md` exists, strictly follow the integration architecture, flow design patterns, configuration structure, and data sync patterns defined within it.
- **Default to Standards & Existing Patterns:** If no project `README.md` is found, adhere to the standard structure outlined in [Rule 01: Integration Structure](./01-integration-structure) and ensure new code aligns with existing integration patterns.
- **Follow Prismatic Integration Best Practices:**
  - **Flow Organization:** Group related flows logically (sync flows, admin flows, trigger flows)
  - **Flow Naming:** Use clear, descriptive names (e.g., `syncProductsFlow`, `outlookToXSaSync`, `managementTrigger`)
  - **Configuration Management:** Use proper config variables and connection management
  - **State Management:** Implement proper state management for multi-step processes
  - **Data Transformation:** Handle data mapping and transformation consistently
  - **Error Recovery:** Implement proper error handling and recovery mechanisms
- **Imports:** Prefer relative imports within integration modules.
- **Component Dependencies:** Be mindful of component manifest versions and compatibility when registering components.

## 4. Security & Configuration First

- **Never hardcode secrets:** Use Prismatic config variables and connections for API keys, tokens, and sensitive configuration.
- **Handle sensitive data carefully:** Avoid logging sensitive information. Sanitize data before logging or returning it in errors.
- **Secure Configuration:** Ensure proper connection configuration and OAuth flows where applicable.

## 5. Code Structure & Maintainability

- **File Size Limit:** Adhere to the strict **500-line limit** per file. Proactively refactor when approaching this limit.
- **Modularity:** Organize flows, configurations, and utilities logically based on business functionality.
- **Readability:** Use meaningful variable and function names that reflect business processes.
- **Flow Separation:** Keep flows focused on single responsibilities (one sync direction, one business process).

## 6. Prismatic SDK Usage for Integrations

- **Use Correctly:** Ensure proper usage of the `@prismatic-io/spectral` SDK functions for integrations (`integration`, `flow`, `configPage`, `componentManifests`).
- **Import Appropriately:** Use correct import paths (`import { integration, flow } from "@prismatic-io/spectral"`).
- **Component Registry:** Properly register and version component manifests in the component registry.
- **Research Components:** Always read official Prismatic component documentation at https://prismatic.io/docs/components/ before implementing 3rd party components.

## 7. Documentation (TSDoc & Comments)

- **Document Integration Logic:** Add clear TSDoc comments (`/** ... */`) to all flows, configuration functions, and complex business logic.
- **Explain Business Logic:** Use inline comments (`// Business Rule: ...`, `// Data Sync: ...`) to explain the _why_ behind complex integration logic.
- **Document Data Mappings:** Clearly document data transformations and field mappings between systems.

## 8. Integration-Specific Validation

- **Flow Input Validation:** Validate inputs at flow entry points using TypeScript types and runtime checks.
- **Configuration Validation:** Ensure proper validation of config variables and connections.
- **Data Validation:** Implement validation for data transformations and API responses.
- **State Validation:** Validate state consistency in multi-step processes.

## 9. Performance & Scalability

- **Batch Processing:** Use appropriate batch sizes for bulk operations.
- **Rate Limiting:** Respect API rate limits and implement proper throttling.
- **Memory Management:** Handle large datasets efficiently, especially in sync operations.
- **Parallel Processing:** Use parallel flows where appropriate for independent operations.

## 10. Testing Strategy

- **Flow Testing:** Implement comprehensive tests for each flow's business logic.
- **Configuration Testing:** Test configuration scenarios and edge cases.
- **Integration Testing:** Test end-to-end data sync scenarios.
- **Error Scenario Testing:** Test error handling and recovery scenarios.
