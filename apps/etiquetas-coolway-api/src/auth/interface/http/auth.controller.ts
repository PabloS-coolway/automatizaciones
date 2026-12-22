import { BadRequestException, Body, Controller, Get, HttpCode, Ip, Post } from '@nestjs/common';
import { CambiarPasswordDto, LoginRequest, LoginResponse, OlvidoInfo, OlvidoRequest, RestablecerRequest, UserDto } from '@yorga/contracts';
import { AuthService } from '../../application/auth.service';
import { LimiteIntentos, OLVIDO_POR_IP, POR_CORREO, POR_IP } from '../../application/limite-intentos';
import { RecuperarPasswordService } from '../../application/recuperar-password.service';
import { CurrentUser, Public } from './decorators';
import { JwtPayload } from '../../application/auth.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly limite: LimiteIntentos,
    private readonly recuperar: RecuperarPasswordService,
  ) {}

  /** AUTO-86 · Con límite de intentos por correo y por IP (se comprueba ANTES de mirar la contraseña). */
  @Public()
  @Post('login')
  async login(@Body() body: LoginRequest, @Ip() ip: string): Promise<LoginResponse> {
    if (!body?.email || !body?.password) throw new BadRequestException('Indica email y contraseña.');
    const correo = `correo:${String(body.email).trim().toLowerCase()}`;
    const deIp = `ip:${ip}`;
    this.limite.comprobar(correo);
    this.limite.comprobar(deIp);
    try {
      const r = await this.auth.login(body.email, body.password);
      this.limite.acierto(correo);
      return r;
    } catch (e) {
      this.limite.fallo(correo, POR_CORREO);
      this.limite.fallo(deIp, POR_IP);
      throw e;
    }
  }

  @Get('me')
  me(@CurrentUser() user: JwtPayload): Promise<UserDto> {
    return this.auth.me(user.sub);
  }

  /** El propio usuario cambia su contraseña (exige la actual). */
  @Post('cambiar-password')
  @HttpCode(204)
  async cambiarPassword(@CurrentUser() user: JwtPayload, @Body() body: CambiarPasswordDto): Promise<void> {
    if (!body?.actual || !body?.nueva) throw new BadRequestException('Indica la contraseña actual y la nueva.');
    await this.auth.changePassword(user.sub, body.actual, body.nueva);
  }

  /** AUTO-86 · Si el login puede ofrecer «¿Has olvidado tu contraseña?» por correo. */
  @Public()
  @Get('olvido/info')
  olvidoInfo(): OlvidoInfo {
    return { correo: this.recuperar.disponible() };
  }

  /** AUTO-86 · Pide el enlace por correo. Siempre 204: no revela si el correo existe. */
  @Public()
  @Post('olvido')
  @HttpCode(204)
  async olvido(@Body() body: OlvidoRequest, @Ip() ip: string): Promise<void> {
    if (!body?.email) throw new BadRequestException('Indica tu email.');
    const clave = `olvido:${ip}`;
    this.limite.comprobar(clave);
    this.limite.fallo(clave, OLVIDO_POR_IP); // cuenta cada petición, no solo las fallidas
    await this.recuperar.pedir(String(body.email));
  }

  /** AUTO-86 · Pone la contraseña nueva con el token del enlace. 400 (no 401) si no vale. */
  @Public()
  @Post('restablecer')
  @HttpCode(204)
  async restablecer(@Body() body: RestablecerRequest, @Ip() ip: string): Promise<void> {
    const clave = `restablecer:${ip}`;
    this.limite.comprobar(clave);
    try {
      await this.recuperar.restablecer(String(body?.token ?? ''), String(body?.password ?? ''));
    } catch (e) {
      this.limite.fallo(clave, POR_IP);
      throw e;
    }
  }
}
