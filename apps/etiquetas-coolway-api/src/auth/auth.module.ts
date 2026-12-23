import { Module, Provider } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PrismaService } from '../infrastructure/db/prisma.service';
import { AuthService } from './application/auth.service';
import { PASSWORD_HASHER, USER_REPOSITORY } from './application/ports';
import { ROLE_REPOSITORY } from './application/role.port';
import { RolesService } from './application/roles.service';
import { BcryptHasher } from './infrastructure/bcrypt-hasher';
import { PrismaUserRepository } from './infrastructure/prisma-user.repository';
import { PrismaRoleRepository } from './infrastructure/prisma-role.repository';
import { ACTIVITY_RECORDER } from '../actividad/application/activity-recorder.port';
import { PrismaActivityRecorder } from '../actividad/infrastructure/prisma-activity-recorder';
import { AuthController } from './interface/http/auth.controller';
import { UsersController } from './interface/http/users.controller';
import { RolesController } from './interface/http/roles.controller';
import { JwtAuthGuard } from './interface/http/jwt-auth.guard';
import { FeatureGuard } from './interface/http/feature.guard';
import { jwtOptions } from './auth.config';
import { LimiteIntentos } from './application/limite-intentos';
import { RecuperarPasswordService } from './application/recuperar-password.service';
import { MAIL_SENDER, PASSWORD_RESET_REPOSITORY } from './application/recuperar.port';
import { SmtpMailSender } from './infrastructure/smtp-mail-sender';
import { PrismaPasswordResetRepository } from './infrastructure/prisma-password-reset.repository';

/** Proveedores del hexágono de auth (compartibles por HTTP y CLI). */
export const authProviders: Provider[] = [
  PrismaService,
  AuthService,
  RolesService,
  { provide: USER_REPOSITORY, useClass: PrismaUserRepository },
  { provide: ROLE_REPOSITORY, useClass: PrismaRoleRepository },
  { provide: PASSWORD_HASHER, useClass: BcryptHasher },
  PrismaActivityRecorder,
  { provide: ACTIVITY_RECORDER, useExisting: PrismaActivityRecorder },
];

/** Módulo de autenticación: login/me + guards globales (JWT + feature). */
@Module({
  imports: [JwtModule.register(jwtOptions())],
  controllers: [AuthController, UsersController, RolesController],
  providers: [
    ...authProviders,
    // AUTO-86 · Límite de intentos (en memoria, una instancia) y «he olvidado mi contraseña».
    { provide: LimiteIntentos, useValue: new LimiteIntentos() },
    { provide: MAIL_SENDER, useFactory: () => new SmtpMailSender() },
    { provide: PASSWORD_RESET_REPOSITORY, useClass: PrismaPasswordResetRepository },
    {
      provide: RecuperarPasswordService,
      useFactory: (...deps: ConstructorParameters<typeof RecuperarPasswordService>) =>
        new RecuperarPasswordService(deps[0], deps[1], deps[2], deps[3], process.env.APP_URL?.trim() || null),
      inject: [USER_REPOSITORY, PASSWORD_RESET_REPOSITORY, PASSWORD_HASHER, MAIL_SENDER],
    },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, // 1º: exige token
    { provide: APP_GUARD, useClass: FeatureGuard }, // 2º: comprueba la feature del rol (REQ-006)
  ],
  exports: [AuthService, USER_REPOSITORY, ROLE_REPOSITORY, PASSWORD_HASHER, JwtModule],
})
export class AuthModule {}
