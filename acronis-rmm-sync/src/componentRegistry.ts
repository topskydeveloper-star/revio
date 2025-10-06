import { ComponentRegistry } from '@prismatic-io/spectral';
import { acronisConnection, revioConnection } from './connections';

export const componentRegistry: ComponentRegistry = {
  connections: [acronisConnection, revioConnection],
};