import { Body, Controller, Get, HttpStatus, Param, Patch, Put, Query } from '@nestjs/common';
import { ApiConflictResponse, ApiNotFoundResponse, ApiOperation } from '@nestjs/swagger';
import type { Session } from '../auth/access-token.service.js';
import { CurrentSession } from '../auth/auth.decorators.js';
import { Client, type ClientInfo } from '../common/client-info.js';
import { idSchema } from '../common/id.dto.js';
import { type Page, type PageQuery, pageQuerySchema, pageSchema } from '../common/page.dto.js';
import { validated } from '../common/zod-validation.pipe.js';
import { Answer } from '../docs/answer.decorator.js';
import { RequirePermissions } from '../roles/roles.decorators.js';
import { UserAdminService } from './user-admin.service.js';
import {
  type SetRolesDto,
  setRolesSchema,
  type UpdateUserDto,
  updateUserSchema,
  type UserDetailsResponse,
  userDetailsResponseSchema,
} from './users.dto.js';

const UserId = () => Param('id', validated(idSchema));

@Controller('users')
export class UsersController {
  constructor(private readonly users: UserAdminService) {}

  @RequirePermissions('users:read')
  @Get()
  @ApiOperation({ summary: 'List all users, newest first' })
  @Answer(HttpStatus.OK, 'One page of users', pageSchema(userDetailsResponseSchema))
  list(@Query(validated(pageQuerySchema)) query: PageQuery): Promise<Page<UserDetailsResponse>> {
    return this.users.list(query);
  }

  @RequirePermissions('users:write')
  @Patch(':id')
  @ApiOperation({
    summary: 'Rename, activate or deactivate a user. Deactivating ends all sessions',
  })
  @Answer(HttpStatus.OK, 'The changed user', userDetailsResponseSchema)
  @ApiNotFoundResponse({ description: 'The user does not exist' })
  @ApiConflictResponse({ description: 'This is the last admin' })
  update(
    @UserId() id: string,
    @Body(validated(updateUserSchema)) body: UpdateUserDto,
    @CurrentSession() { userId }: Session,
    @Client() client: ClientInfo,
  ): Promise<UserDetailsResponse> {
    return this.users.update(userId, id, body, client);
  }

  @RequirePermissions('roles:manage')
  @Put(':id/roles')
  @ApiOperation({ summary: 'Replace the assigned roles of a user' })
  @Answer(HttpStatus.OK, 'The changed user', userDetailsResponseSchema)
  @ApiNotFoundResponse({ description: 'The user does not exist' })
  @ApiConflictResponse({ description: 'The email is not verified, or this is the last admin' })
  setRoles(
    @UserId() id: string,
    @Body(validated(setRolesSchema)) body: SetRolesDto,
    @CurrentSession() { userId }: Session,
    @Client() client: ClientInfo,
  ): Promise<UserDetailsResponse> {
    return this.users.setRoles(userId, id, body, client);
  }
}
