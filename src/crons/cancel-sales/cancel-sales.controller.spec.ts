import { ExecutionContext, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DeepMockProxy, mockDeep } from 'vitest-mock-extended';

import { RolesGuard } from '../../shared/guards/role.guard';
import { Roles } from '../../shared/types/roles.type';
import { CancelSalesController } from './cancel-sales.controller';
import { CancelSalesService } from './cancel-sales.service';

describe('CancelSalesController', () => {
    let controller: CancelSalesController;
    let service: DeepMockProxy<CancelSalesService>;

    beforeEach(() => {
        service = mockDeep<CancelSalesService>();
        controller = new CancelSalesController(service);
        vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    });

    describe('forceCancelSales', () => {
        it('runs the cancel service once', async () => {
            await controller.forceCancelSales();

            expect(service.cancelSales).toHaveBeenCalledTimes(1);
        });

        describe('when the service fails', () => {
            beforeEach(() => {
                service.cancelSales.mockRejectedValue(new Error('boom'));
            });

            it('propagates the error', async () => {
                await expect(controller.forceCancelSales()).rejects.toThrow('boom');
            });
        });
    });

    describe('access guard', () => {
        const guard = new RolesGuard(new Reflector());

        function contextFor(role: Roles): ExecutionContext {
            return {
                switchToHttp: () => ({ getRequest: () => ({ user: { role } }) }),
                getHandler: () => CancelSalesController.prototype.forceCancelSales,
                getClass: () => CancelSalesController,
            } as unknown as ExecutionContext;
        }

        describe('when the caller is an admin', () => {
            it('allows the request', () => {
                expect(guard.canActivate(contextFor(Roles.ADMIN))).toBe(true);
            });
        });

        describe('when the caller is not an admin', () => {
            it('denies the request', () => {
                expect(guard.canActivate(contextFor(Roles.USER))).toBe(false);
            });
        });
    });
});
