import { unlink } from 'node:fs/promises';
import {
  Body,
  Controller,
  Get,
  Inject,
  Post,
  UploadedFiles,
  UseInterceptors,
  BadRequestException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { GenerateLabelsHttpResponse, LabelVariant, MarketDto } from '@yorga/contracts';
import { GENERATE_LABELS_USE_CASE } from '../../application/tokens';
import { GenerateLabelsUseCase } from '../../application/use-cases/generate-labels.use-case';
import { LabelExcelSerializer } from '../../infrastructure/excel/label-excel-serializer';
import { PdftotextNotInstalledError } from '../../infrastructure/pdf/pdf-text-extractor';
import { UnknownAssortmentError } from '../../domain/services/assortment-catalog';
import { MarcaDesconocidaError } from '../../domain/services/marca';
import { Public } from '../../auth/interface/http/decorators';
import { DestinationsService } from '../../destinos/application/destinations.service';
import { InvalidDestinationError } from '../../destinos/domain/destination';

type Uploaded = { master?: Express.Multer.File[]; orders?: Express.Multer.File[] };
interface GenerateBody {
  market?: string;
  variant?: LabelVariant;
  importadoPor?: string;
  masterSource?: 'db' | 'file'; // por defecto 'file' (Excel subido)
}

@Controller()
export class LabelsController {
  constructor(
    @Inject(GENERATE_LABELS_USE_CASE) private readonly useCase: GenerateLabelsUseCase,
    private readonly serializer: LabelExcelSerializer,
    private readonly destinations: DestinationsService,
  ) {}

  @Public()
  @Get('health')
  health() {
    return { status: 'ok' };
  }

  /**
   * REQ-004 · El desplegable de destinos. Antes salía de una constante del código; ahora de la BD,
   * y sólo los ACTIVOS: si Silvia desactiva un destino, deja de ofrecerse sin tocar código.
   */
  @Get('markets')
  async markets(): Promise<{ markets: MarketDto[] }> {
    const activos = await this.destinations.listActive();
    return { markets: activos.map(({ code, name, variant, importadoPor }) => ({ code, name, variant, importadoPor })) };
  }

  @Post('labels/generate')
  @UseInterceptors(FileFieldsInterceptor([{ name: 'master', maxCount: 1 }, { name: 'orders', maxCount: 50 }]))
  async generate(@UploadedFiles() files: Uploaded, @Body() body: GenerateBody): Promise<GenerateLabelsHttpResponse> {
    const masterFile = files.master?.[0];
    const orders = files.orders ?? [];
    const fromDb = body.masterSource === 'db';
    if (orders.length === 0) throw new BadRequestException('Sube al menos un PDF de pedido (campo "orders").');
    if (!fromDb && !masterFile) throw new BadRequestException('Falta el Excel maestro (o usa masterSource=db).');

    // Un destino que no existe (o está desactivado) es un dato malo del cliente, no un fallo nuestro:
    // se responde 400 con el mensaje del dominio, que dice cuáles valen.
    const preset = body.market
      ? await this.destinations.resolve(body.market).catch((e) => {
          if (e instanceof InvalidDestinationError) throw new BadRequestException(e.message);
          throw e;
        })
      : undefined;
    const variant = body.variant ?? preset?.variant ?? 'UPC_EAN';
    const importadoPor = body.importadoPor ?? preset?.importadoPor;

    try {
      const results = await this.useCase.generate({
        orderSources: orders.map((o) => o.path),
        master: fromDb ? { kind: 'db' } : { kind: 'file', path: masterFile!.path },
        variant,
        importadoPor,
      });

      const out: GenerateLabelsHttpResponse = { variant, importadoPor, files: [] };
      for (const r of results) {
        const buffer = await this.serializer.serialize(r);
        out.files.push({
          orderNumber: r.orderNumber,
          fileName: this.serializer.fileName(r),
          fileBase64: buffer.toString('base64'),
          rows: r.rows,
          reconciliation: r.reconciliation,
          missing: r.missing,
        });
      }
      return out;
    } catch (err) {
      // Falta una dependencia del entorno: se avisa con su nombre, no como error genérico.
      if (err instanceof PdftotextNotInstalledError) throw new ServiceUnavailableException(err.message);
      // El pedido trae un surtido que no está en el catálogo: es un dato que falta, no un fallo del
      // sistema. Se dice cuál, para poder añadirlo (nunca se adivina su composición: descuadraría).
      // AUTO-45 · El PDF no dice una marca conocida: no se busca en el maestro de otra marca.
      if (err instanceof MarcaDesconocidaError) throw new UnprocessableEntityException(err.message);
      if (err instanceof UnknownAssortmentError) {
        throw new UnprocessableEntityException(
          `El pedido usa el surtido "${err.code}", que no está en el catálogo de surtidos. ` +
            `No se puede saber cuántos pares lleva cada caja, así que no se generan etiquetas ` +
            `(inventarlo descuadraría el pedido). Hay que añadirlo al catálogo.`,
        );
      }
      throw err;
    } finally {
      // limpiar temporales subidos
      const uploaded = [masterFile, ...orders].filter((f): f is Express.Multer.File => !!f);
      await Promise.all(uploaded.map((f) => unlink(f.path).catch(() => undefined)));
    }
  }
}
