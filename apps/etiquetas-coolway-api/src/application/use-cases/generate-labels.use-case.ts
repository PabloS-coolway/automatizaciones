import { LabelRow, MissingCode } from '../../domain/model/label';
import { LabelVariant } from '../../domain/model/types';
import { buildLabels } from '../../domain/services/label-builder';
import { Marca } from '@yorga/contracts';
import { MasterIndex } from '../../domain/services/master-index';
import { MarcaDesconocidaError } from '../../domain/services/marca';
import { reconcile, Reconciliation } from '../../domain/services/reconciliation';
import { MasterProvider, MasterSource } from '../ports/master-provider.port';
import { OrderReaderPort } from '../ports/order-reader.port';

export interface GenerateLabelsInput {
  /** Uno o varios PDFs de pedido (modo batch). */
  orderSources: string[];
  /** Origen del maestro: BD (Postgres) o un Excel subido. */
  master: MasterSource;
  variant: LabelVariant;
  importadoPor?: string;
}

/** Resultado de etiquetas de UN pedido. */
export interface OrderLabels {
  orderNumber: string;
  /** AUTO-45 · Marca del pedido (cabecera del PDF), si se reconoce. */
  marca?: Marca;
  variant: LabelVariant;
  importadoPor?: string;
  rows: LabelRow[];
  missing: MissingCode[];
  reconciliation: Reconciliation;
}

/**
 * Caso de uso (núcleo, sin framework): lee el maestro UNA vez y procesa N pedidos
 * con la misma variante/importado por (bloques por cliente, como pide Silvia).
 * No serializa ni escribe: devuelve datos; la interfaz (CLI/HTTP) decide el output.
 */
export class GenerateLabelsUseCase {
  constructor(
    private readonly orderReader: OrderReaderPort,
    private readonly masterProvider: MasterProvider,
  ) {}

  async generate(input: GenerateLabelsInput): Promise<OrderLabels[]> {
    // Se leen primero TODOS los pedidos: si uno no dice su marca, no se genera ninguno a medias.
    const orders = [];
    for (const source of input.orderSources) orders.push(await this.orderReader.read(source));

    // AUTO-45 · Con el maestro de la BD, cada pedido busca solo en el maestro de SU marca (un índice por
    // marca, cargado una vez por ejecución). Un Excel subido se usa entero: es el que ha elegido el usuario.
    const indices = new Map<Marca | 'excel', Promise<MasterIndex>>();
    const indicePara = (marca?: Marca): Promise<MasterIndex> => {
      const k = input.master.kind === 'db' ? marca! : 'excel';
      if (!indices.has(k)) {
        indices.set(k, this.masterProvider.load(input.master, input.master.kind === 'db' ? marca : undefined).then((rows) => new MasterIndex(rows)));
      }
      return indices.get(k)!;
    };
    if (input.master.kind === 'db') {
      const sinMarca = orders.find((o) => !o.marca);
      if (sinMarca) throw new MarcaDesconocidaError(sinMarca.orderNumber, sinMarca.marcaLeida);
    }

    const results: OrderLabels[] = [];
    for (const order of orders) {
      const master = await indicePara(order.marca);
      const { rows, missing } = buildLabels(order, master, input.variant, input.importadoPor);
      results.push({
        orderNumber: order.orderNumber,
        marca: order.marca,
        variant: input.variant,
        importadoPor: input.importadoPor,
        rows,
        missing,
        reconciliation: reconcile(order, rows, missing),
      });
    }
    return results;
  }
}
