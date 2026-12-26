import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { RateLimit } from '../../shared/decorators/rate-limit.decorator';
import { Public } from '../../shared/decorators/public.decorator';
import { IUsersService } from './interfaces/users.service.interface';
import { LocalAuthGuard } from '../../shared/guards/local.guard';
import { IAuthService, TokenPair } from '../../auth/interfaces/auth.service.interface';
import { AuthenticatedUser } from '../../shared/types/authenticated-user.type';

@Controller('users')
export class UsersController {
    constructor(
        private readonly usersService: IUsersService,
        private readonly authService: IAuthService,
    ) {}

    @Public()
    @RateLimit({ scope: 'users-create', limit: 5, windowSec: 3600 })
    @Post('/')
    async createUser(@Body() payload: CreateUserDto): Promise<void> {
        await this.usersService.create(payload);
    }

    @Public()
    @RateLimit({ scope: 'users-login', limit: 10, windowSec: 900 })
    @UseGuards(LocalAuthGuard)
    @Post('login')
    login(@Req() { user }: Request & { user: AuthenticatedUser }): Promise<TokenPair> {
        return this.authService.login(user);
    }
}
