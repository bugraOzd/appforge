import { Body, Controller, Get, HttpStatus, Param, Post, Put } from '@nestjs/common';
import { ApiConflictResponse, ApiNotFoundResponse, ApiOperation } from '@nestjs/swagger';
import type { Session } from '../auth/access-token.service.js';
import { CurrentSession } from '../auth/auth.decorators.js';
import { Client, type ClientInfo } from '../common/client-info.js';
import { idSchema } from '../common/id.dto.js';
import { validated } from '../common/zod-validation.pipe.js';
import { Answer } from '../docs/answer.decorator.js';
import { RequirePermissions } from './roles.decorators.js';
import {
  type CreateRoleDto,
  createRoleSchema,
  type RoleResponse,
  roleResponseSchema,
  type SetPermissionsDto,
  setPermissionsSchema,
} from './roles.dto.js';
import { RolesService } from './roles.service.js';

@Controller('roles')
@RequirePermissions('roles:manage')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  @ApiOperation({ summary: 'List all roles with their permissions' })
  @Answer(HttpStatus.OK, 'All roles', roleResponseSchema.array())
  list(): Promise<RoleResponse[]> {
    return this.roles.list();
  }

  @Post()
  @ApiOperation({ summary: 'Create a role. Its permissions must be ones you have yourself' })
  @Answer(HttpStatus.CREATED, 'The new role', roleResponseSchema)
  @ApiConflictResponse({ description: 'The name is taken' })
  create(
    @Body(validated(createRoleSchema)) body: CreateRoleDto,
    @CurrentSession() { userId }: Session,
    @Client() client: ClientInfo,
  ): Promise<RoleResponse> {
    return this.roles.create(userId, body, client);
  }

  @Put(':id/permissions')
  @ApiOperation({ summary: 'Replace the permissions of a role' })
  @Answer(HttpStatus.OK, 'The changed role', roleResponseSchema)
  @ApiNotFoundResponse({ description: 'The role does not exist' })
  @ApiConflictResponse({ description: 'The admin role cannot be changed' })
  setPermissions(
    @Param('id', validated(idSchema)) id: string,
    @Body(validated(setPermissionsSchema)) body: SetPermissionsDto,
    @CurrentSession() { userId }: Session,
    @Client() client: ClientInfo,
  ): Promise<RoleResponse> {
    return this.roles.setPermissions(userId, id, body, client);
  }
}
