import { Injectable } from '@nestjs/common';
import { PrismaClient } from 'generated/prisma';
import { PrismaPg } from '@prisma/adapter-pg';
import { ConfigService } from '@nestjs/config';
import { trashFilterExtension } from './trash-filter.extension';

@Injectable()
export class PrismaService extends PrismaClient {
    constructor(private readonly configService: ConfigService) {
        const adapter = new PrismaPg({
            connectionString: configService.get('DATABASE_URL') as string,
        });
        super({ adapter });
        // Trashed records stay out of every read (shared/trash). Interactive transactions inherit the extension.
        return this.$extends(trashFilterExtension) as unknown as PrismaService;
    }
}
