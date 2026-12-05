import { Connection } from './connection.ts';
import { Panel } from './panel.ts';
export const ASSET_REPOSITORY = Symbol('AssetRepository');
export interface AssetRepository {
    panel(id: string): Promise<Panel | null>;
    connection(id: string): Promise<Connection | null>;
    panels(filter?: Partial<Panel>): Promise<Panel[]>;
    connections(filter?: Partial<Connection>): Promise<Connection[]>;
    namePanel(id: string, name: string): Promise<void>;
    nameConnection(id: string, name: string): Promise<void>;
}
