import { componentManifests } from "@prismatic-io/spectral";
import slack from "@component-manifests/slack";
import PSA from "../../PSA-Connector-manifest/src/index";
import managementTriggers from "@component-manifests/management-triggers";

export const componentRegistry = componentManifests({
  slack,
  PSA,
  managementTriggers
});
