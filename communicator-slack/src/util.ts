import { ConfigVars, util } from "@prismatic-io/spectral";

export const validateConnections = (configVars: ConfigVars) => {
  if (!configVars["Slack OAuth Connection"]) {
    throw new Error("PSA Connection or Slack OAuth Connection is not set");
  }
};

export const toNumber = (value: unknown) => {
  return util.types.toNumber(value);
};
