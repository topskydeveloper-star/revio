import { integration } from "@prismatic-io/spectral";
import flows from "./flows";
import { configPages, userLevelConfigPages } from "./configPages";
import { componentRegistry } from "./componentRegistry";

export { configPages, userLevelConfigPages } from "./configPages";
export { componentRegistry } from "./componentRegistry";

export default integration({
  name: "Slack for PSA Workflow",
  category: "Workflow Communicator",
  description: "Integration for Slack Communication via PSA Workflow",
  iconPath: "icon.png",
  flows,
  configPages,
  userLevelConfigPages,
  componentRegistry,
  endpointType: "shared_instance",
  triggerPreprocessFlowConfig: {
    flowNameField: "headers.rev-prismatic-flow",
    externalCustomerIdField: "headers.rev-prismatic-customer",
    externalCustomerUserIdField: "headers.rev-prismatic-user",
  },
});
