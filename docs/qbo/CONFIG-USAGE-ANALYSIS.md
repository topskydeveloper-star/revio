# QBO Rev.io Integration Configuration Usage Analysis

## Summary

This document analyzes the configuration variables defined in `configPages.ts` and identifies which ones are actively used in the integration code. Note that many unused configurations have been commented out in the config file.

**Update**: The configuration file has been cleaned up, with most unused configurations now commented out. This analysis reflects both the remaining active configs and the usage patterns discovered.

## ✅ ACTIVELY USED CONFIGURATIONS

### Connections (All Used)
- **QuickBooks Online** - Used throughout all flows for QBO API access
- **Rev.io PSA** - Used for PSA API operations and sync service
- **Rev.io REST API** - Used for webhook operations in instance removal

### Rev.io API Configuration
- **Rev.io API Base URL** - Used in customer flows (create, update, activate, inactivate) and scheduled sync

### Core Sync Settings  
- **Production Mode** - Used in PSA service initialization and sync service via getBooleanConfig/getStringConfig
- **Sync Customers** - Checked in syncCustomerFlow to enable/disable customer sync
- **Sync Products** - Checked in syncProductFlow to enable/disable product sync
- **Batch Size** - Used in sync flows to control pagination (syncCustomerFlow, syncProductFlow)
- **Debug Mode** - Used in syncCustomerFlow and syncProductFlow via getBooleanConfig

### Invoice Configuration (Active)
- **Use Charge Description** - Used in invoiceLineUtils and createInvoiceFlow via getStringConfig
- **Secondary Description Option** - Used in invoiceLineUtils for alternative description format
- **Assign Class to Lines** - Used in invoiceLineUtils to assign QuickBooks classes
- **Tax Authority Breakout** - Used in invoiceLineUtils to control tax line handling
- **Product Type Fallback** - Used in invoiceLineUtils when product mapping not found

### Item Mapping (Active)
- **Unmatched One-time Item** - Fallback QBO item for unmapped one-time charges (invoiceLineUtils)
- **Unmatched Recurring Item** - Fallback QBO item for unmapped recurring charges (invoiceLineUtils)
- **Tax Item** - Used when tax authority breakout is disabled (invoiceLineUtils)
- **Default Class** - Used with "Assign Class to Lines" to set the class value (invoiceLineUtils)

### Invoice Status Filtering (Used in Legacy Flows)
- **Sync Open Status** - Used in createInvoiceFlow via getStringConfig
- **Sync Pending Status** - Used in createInvoiceFlow via getStringConfig
- **Sync Closed Status** - Used in createInvoiceFlow via getStringConfig
- **Sync Zero Amount Invoices** - Used in createInvoiceFlow via getStringConfig
- **Suppress Zero Charges** - Used in createInvoiceFlow via getStringConfig

### Invoice Processing Options (Used in Legacy Flows)
- **Auto Apply Credits** - Used in createInvoiceFlow via getStringConfig
- **Auto Apply Payments** - Used in createInvoiceFlow via getStringConfig
- **Invoice Prefix** - Used in createInvoiceFlow and deleteInvoiceFlow via getBooleanConfig
- **Prefix Value** - Used in multiple payment/invoice flows via getStringConfig

### Key Linking System (Used in Legacy Flows)
- **QBO Key Link System ID** - Used in payment and invoice flows via getStringConfig
- **QBO Key Link Payment Entity ID** - Used in payment flows via getStringConfig
- **QBO Key Link QBO Total Amt ID** - Used in deleteInvoiceFlow via getStringConfig

### Legacy Integration Settings (Found in Use)
- **QBO Connection** - Referenced in multiple flows (should be "QuickBooks Online")
- **QBO Sync** - Used to check if sync should occur ("Yes"/"No")
- **Enable QBO to Rev.io Sync** - Used in syncPaymentsFromQBOFlow via getBooleanConfig
- **QBO Sync Lookback Days** - Used in syncPaymentsFromQBOFlow via getStringConfig
- **QBO Sync Max Results** - Used in syncPaymentsFromQBOFlow via getStringConfig
- **Rev.io API Username** - Used in invoice flows via getStringConfig  
- **Rev.io API Password** - Used in invoice flows via getStringConfig

### Notification Settings (Partially Used)
- **Slack Channel** - Used in notificationUtils (defaults to 'integration_monitor_test')
- **Spread Sheet ID** - Used in notificationUtils for Google Sheets logging
- **Integration Name** - Used in notificationUtils (defaults to 'QBO Payment')
- **Client Code** - Used in notificationUtils (defaults to 'Unknown')

## ✅ CURRENTLY ACTIVE CONFIGURATIONS (In configPages.ts)

After cleanup, the following configuration pages remain active in configPages.ts:

1. **Connections** - All 3 connections are used
2. **Rev.io API Configuration** - Rev.io API Base URL is used
3. **Invoice Configuration** - Only actively used invoice settings remain:
   - Use Charge Description ✓
   - Assign Class to Lines ✓  
   - Secondary Description Option ✓
   - Tax Authority Breakout ✓
   - Product Type Fallback ✓
4. **Item Mapping** - All remaining items are used:
   - Unmatched One-time Item ✓
   - Unmatched Recurring Item ✓
   - Tax Item ✓
   - Default Class ✓
5. **Sync Settings** - Core sync toggles:
   - Sync Customers ✓
   - Sync Invoices (present but may not be fully utilized)
   - Sync Payments (present but may not be fully utilized)  
   - Sync Products ✓
   - Batch Size ✓
6. **Advanced Settings** - Essential settings:
   - Debug Mode ✓
   - Production Mode ✓

## 📋 COMMENTED OUT CONFIGURATIONS

The following configuration sections have been commented out (likely unused):
- QuickBooks Configuration (field indexes, customer types)
- Most Invoice Configuration options (status filters, auto-apply settings, prefixes)
- Payment Configuration (entire section)
- Payment Type Mapping (entire section) 
- Most Sync Settings (advanced sync options)
- Key Linking (entire section)
- Queue Processing (entire section)
- Most Advanced Settings (webhooks, retry logic, conflict resolution)
- Notification Settings (entire section)

## ⚠️ CONFIGURATIONS USED BY LEGACY FLOWS

Some configurations are referenced in legacy invoice/payment flows but not defined in the current configPages.ts:
- **QBO Connection** - Should be "QuickBooks Online" 
- **QBO Sync** - Used to enable/disable sync
- **Rev.io API Username/Password** - Used in invoice flows
- **Enable QBO to Rev.io Sync** - Used in payment sync flows
- **Various Key Link settings** - Used in payment/invoice flows
- **Invoice status filters** - Used in createInvoiceFlow

These suggest either:
1. Legacy flows that reference old config names
2. Configs that were removed but flows still reference them
3. Configuration managed outside the main config pages

## 🔧 ISSUES FOUND

1. **Legacy Config References**: 
   - Invoice and payment flows reference configs not in current configPages.ts
   - `QBO Connection` vs `QuickBooks Online` naming inconsistency
   - Missing configs like `Rev.io API Username`, `Rev.io API Password`

2. **Configuration Cleanup Success**:
   - Most unused configurations have been commented out ✅
   - Current active configs are mostly utilized ✅
   - Configuration wizard is now much cleaner ✅

3. **Legacy Flow Integration**:
   - Some flows (createInvoice, deleteInvoice, payment flows) use getStringConfig with configs not in main pages
   - These may use defaults or legacy configuration sources

## 📊 UPDATED STATISTICS

After configuration cleanup:
- **Active Configurations**: ~20 (most are used)
- **Commented Out Configurations**: ~75 (cleaned up)
- **Usage Rate of Active Configs**: ~85% (much better!)

## 💡 RECOMMENDATIONS

1. **✅ COMPLETED**: Most unused configs have been commented out
2. **Review Legacy Flows**: Determine if invoice/payment flows need their missing configs added back or should use different config keys
3. **Fix Config Key Consistency**: Update `QBO Connection` references to use `QuickBooks Online`
4. **Document Legacy Dependencies**: Some flows may depend on configs not in the main config pages

## 🚀 NEXT STEPS

1. ✅ **Configuration cleanup completed** - Most unused configs commented out
2. **Review legacy flow requirements** - Determine if missing configs should be restored or flows updated
3. **Test configuration wizard** - Ensure all remaining configs work as expected
4. **Update flow references** - Fix any remaining incorrect config key references