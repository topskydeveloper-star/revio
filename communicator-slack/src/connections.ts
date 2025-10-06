import {
  connectionConfigVar,
  organizationActivatedConnection,
} from "@prismatic-io/spectral";
import {
  SLACK_CLIENT_ID,
  SLACK_CLIENT_SECRET,
  SLACK_SIGNING_SECRET,
} from "./config/slackConfig";

export const psaDevConnection = organizationActivatedConnection({
  stableKey: "ca725926-4389-444b-8211-e815a2b2254a",
});

export const psaProdConnection = organizationActivatedConnection({
  stableKey: "e6fbf226-99e8-4645-a549-686605f8b9aa",
});

export const slackOAuthConnection = connectionConfigVar({
  stableKey: "slack-oauth-connection",
  dataType: "connection",
  connection: {
    component: "slack",
    key: "oauth2",
    values: {
      authorizeUrl: {
        value:
          "https://slack.com/oauth/v2/authorize?user_scope=chat:write,channels:read,groups:read,im:read,mpim:read",
        permissionAndVisibilityType: "organization",
        visibleToOrgDeployer: false,
        shown: false,
      },
      tokenUrl: {
        value: "https://slack.com/api/oauth.v2.access",
        permissionAndVisibilityType: "organization",
        visibleToOrgDeployer: false,
        shown: false,
      },
      revokeUrl: {
        value: "https://slack.com/api/auth.revoke",
        permissionAndVisibilityType: "organization",
        visibleToOrgDeployer: false,
        shown: false,
      },
      clientId: {
        value: SLACK_CLIENT_ID,
        permissionAndVisibilityType: "organization",
        visibleToOrgDeployer: false,
        shown: false,
      },
      clientSecret: {
        value: SLACK_CLIENT_SECRET,
        permissionAndVisibilityType: "organization",
        visibleToOrgDeployer: false,
        shown: false,
      },
      signingSecret: {
        value: SLACK_SIGNING_SECRET,
        permissionAndVisibilityType: "organization",
        visibleToOrgDeployer: false,
        shown: false,
      },
      scopes: {
        value: "",
        permissionAndVisibilityType: "organization",
        visibleToOrgDeployer: false,
        shown: false,
      },
      isUser: {
        value: true,
        permissionAndVisibilityType: "organization",
        visibleToOrgDeployer: false,
        shown: false,
      },
    },
  },
});
