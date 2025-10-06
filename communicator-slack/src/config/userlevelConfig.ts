import {
  configPage,
  OAuth2Type,
} from "@prismatic-io/spectral";
import { slackOAuthConnection } from "../connections";

export const userConfig = {
  Connections: configPage({
    tagline: "Authenticate with Slack",
    elements: {
      "Slack OAuth Connection": slackOAuthConnection,
    },
  }),
};
