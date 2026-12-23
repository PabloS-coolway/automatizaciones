import { Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { MailSender } from '../application/recuperar.port';

/** AUTO-86 · Correo por SMTP (SMTP_URL y MAIL_FROM, el mismo buzón que usan Tareas y ventas). */
@Injectable()
export class SmtpMailSender implements MailSender {
  private readonly log = new Logger('Correo');
  private readonly transporte: Transporter | null;
  private readonly remitente: string | null;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    const url = env.SMTP_URL?.trim();
    this.remitente = env.MAIL_FROM?.trim() || null;
    this.transporte = url && this.remitente ? createTransport(url) : null;
  }

  configurado(): boolean {
    return this.transporte !== null;
  }

  async enviar(m: { para: string; asunto: string; texto: string; html: string }): Promise<void> {
    if (!this.transporte || !this.remitente) throw new Error('El correo no está configurado.');
    await this.transporte.sendMail({ from: this.remitente, to: m.para, subject: m.asunto, text: m.texto, html: m.html });
    this.log.log(`Enviado «${m.asunto}»`);
  }
}
