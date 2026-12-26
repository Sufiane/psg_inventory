import { CancelSalesService } from './cancel-sales.service';
import { Controller, Logger, Post, UseGuards } from '@nestjs/common';
import { Roles } from '../../shared/decorators/roles.decorator';
import { Roles as Role } from '../../shared/types/roles.type';
import { RolesGuard } from '../../shared/guards/role.guard';

@Controller('/cron/cancel-sales')
@UseGuards(RolesGuard)
@Roles(Role.ADMIN)
export class CancelSalesController {
    private readonly logger = new Logger(CancelSalesController.name);

    constructor(private readonly service: CancelSalesService) {}

    @Post()
    async forceCancelSales(): Promise<void> {
        this.logger.log('Force cancelling sales...');

        await this.service.cancelSales();
    }
}
