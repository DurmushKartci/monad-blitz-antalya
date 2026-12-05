import { fail } from '../../../shared/kernel/errors';
import { AssetRepository } from '../domain/asset.repository.port';
export class AssetReader {
    constructor(private readonly repo: AssetRepository) {
    }
    panels(filter: Parameters<AssetRepository['panels']>[0] = {}) {
        return this.repo.panels(filter);
    }
    connections(filter: Parameters<AssetRepository['connections']>[0] = {}) {
        return this.repo.connections(filter);
    }
    async panel(id: string, user: {
        id: string;
    }) {
        const panel = await this.repo.panel(id);
        if (!panel)
            fail('PANEL_NOT_FOUND', 'Panel bulunamadı.', 404);
        if (panel.userId !== user.id)
            fail('FORBIDDEN', 'Bu panel size ait değil.', 403);
        return panel;
    }
    async connection(id: string, user: {
        id: string;
    }) {
        const connection = await this.repo.connection(id);
        if (!connection)
            fail('CONNECTION_NOT_FOUND', 'Bağlantı noktası bulunamadı.', 404);
        if (connection.userId !== user.id)
            fail('FORBIDDEN', 'Bu bağlantı noktası size ait değil.', 403);
        return connection;
    }
}
