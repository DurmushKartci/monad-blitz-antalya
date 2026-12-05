import { DataSource } from 'typeorm';
import { AssetRepository } from '../domain/asset.repository.port';
import { ConnectionEntity } from './connection.orm-entity.ts';
import { PanelEntity } from './panel.orm-entity.ts';
export class TypeOrmAssetRepository implements AssetRepository {
    constructor(private readonly db: DataSource) {
    }
    panel(id: string) {
        return this.db.getRepository(PanelEntity).findOneBy({
            id
        });
    }
    connection(id: string) {
        return this.db.getRepository(ConnectionEntity).findOneBy({
            id
        });
    }
    panels(filter: Partial<PanelEntity> = {}) {
        return this.db.getRepository(PanelEntity).findBy(filter);
    }
    connections(filter: Partial<ConnectionEntity> = {}) {
        return this.db.getRepository(ConnectionEntity).findBy(filter);
    }
    async namePanel(id: string, name: string) {
        await this.db.getRepository(PanelEntity).update({
            id
        }, {
            name
        });
    }
    async nameConnection(id: string, name: string) {
        await this.db.getRepository(ConnectionEntity).update({
            id
        }, {
            name
        });
    }
}
