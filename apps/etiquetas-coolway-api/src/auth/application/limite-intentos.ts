import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

/** Una ventana de fallos: cuántos van desde `desde` y, si se pasó del tope, hasta cuándo está bloqueado. */
interface Ventana {
  fallos: number;
  desde: number;
  bloqueadoHasta: number;
}

export interface ReglaLimite {
  /** Fallos permitidos dentro de la ventana; el siguiente bloquea. */
  maxFallos: number;
  ventanaMs: number;
  bloqueoMs: number;
}

const QUINCE_MIN = 15 * 60_000;
/** Por correo: 5 fallos en 15 min bloquean 15 min (protege una cuenta concreta). */
export const POR_CORREO: ReglaLimite = { maxFallos: 5, ventanaMs: QUINCE_MIN, bloqueoMs: QUINCE_MIN };
/** Por IP: 30 fallos en 15 min (quien prueba muchas cuentas desde el mismo sitio). */
export const POR_IP: ReglaLimite = { maxFallos: 30, ventanaMs: QUINCE_MIN, bloqueoMs: QUINCE_MIN };
/** Peticiones de «he olvidado mi contraseña» por IP: 5 cada 15 min (no inundar buzones). */
export const OLVIDO_POR_IP: ReglaLimite = { maxFallos: 5, ventanaMs: QUINCE_MIN, bloqueoMs: QUINCE_MIN };

/**
 * AUTO-86 · Límite de intentos en memoria. La API corre en UNA instancia (.do/app.yaml), así que basta; si algún día
 * hubiera varias, cada una contaría por su lado (el límite real sería N veces mayor, no se abriría del todo).
 */
@Injectable()
export class LimiteIntentos {
  private readonly ventanas = new Map<string, Ventana>();

  constructor(private readonly ahora: () => number = Date.now) {}

  /** Lanza 429 si la clave está bloqueada ahora, con los minutos que faltan. */
  comprobar(clave: string): void {
    const v = this.ventanas.get(clave);
    const t = this.ahora();
    if (v && v.bloqueadoHasta > t) {
      const min = Math.max(1, Math.ceil((v.bloqueadoHasta - t) / 60_000));
      throw new HttpException(
        `Demasiados intentos. Prueba de nuevo dentro de ${min} minuto${min === 1 ? '' : 's'}.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** Apunta un fallo; al pasar del tope, bloquea. */
  fallo(clave: string, regla: ReglaLimite): void {
    const t = this.ahora();
    let v = this.ventanas.get(clave);
    if (!v || t - v.desde > regla.ventanaMs) v = { fallos: 0, desde: t, bloqueadoHasta: 0 };
    v.fallos++;
    if (v.fallos >= regla.maxFallos) v.bloqueadoHasta = t + regla.bloqueoMs;
    this.ventanas.set(clave, v);
    this.limpiar(t);
  }

  /** Un acierto borra los fallos de esa clave. */
  acierto(clave: string): void {
    this.ventanas.delete(clave);
  }

  /** Quita las ventanas viejas para que el mapa no crezca sin fin. */
  private limpiar(t: number): void {
    if (this.ventanas.size < 1000) return;
    for (const [k, v] of this.ventanas) if (v.bloqueadoHasta < t && t - v.desde > QUINCE_MIN) this.ventanas.delete(k);
  }
}
